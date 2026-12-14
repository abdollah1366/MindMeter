"""MoCA local speech-to-text service (Phase 3).

Provider-independent Whisper-compatible endpoint used by the MindMeter
Node side (`src/lib/moca/stt.server.ts` → `LocalWhisperProvider`).

Contract:
  GET  /health      -> {status, modelLoaded, model, device, computeType}
  POST /transcribe  multipart: file, language=fa, response_format=verbose_json
                     -> {text, language, duration, confidence, words[], segments[]}
                     (words: {word, start, end, probability} seconds)

If `faster-whisper` is not installed (or the model cannot load), /health
reports modelLoaded=false and /transcribe returns 503 — audio is never
sent anywhere else and no fake transcript is ever produced.
"""

import os
import tempfile
import threading
from typing import Any

try:
    from fastapi import FastAPI, File, Form, HTTPException, UploadFile
except Exception as exc:  # pragma: no cover - environment without fastapi
    raise RuntimeError(
        "fastapi is required; install requirements.txt (pip install -r requirements.txt)"
    ) from exc

MODEL_NAME = os.environ.get("MOCA_STT_MODEL", "small")
DEVICE = os.environ.get("MOCA_STT_DEVICE", "cpu")
COMPUTE_TYPE = os.environ.get("MOCA_STT_COMPUTE_TYPE", "int8")

_model: Any = None
_model_error: str | None = None
_model_lock = threading.Lock()


def load_model():
    """Lazily load faster-whisper once; cache failures instead of retrying every request."""
    global _model, _model_error
    if _model is not None or _model_error is not None:
        return _model
    with _model_lock:
        if _model is not None or _model_error is not None:
            return _model
        try:
            from faster_whisper import WhisperModel

            _model = WhisperModel(MODEL_NAME, device=DEVICE, compute_type=COMPUTE_TYPE)
        except Exception as exc:  # noqa: BLE001 - surfaced via /health and 503s
            _model_error = f"model-load-failed: {exc.__class__.__name__}"
    return _model


def build_transcription_response(shared_text: str, segments: list[dict], duration: float | None, language: str = "fa") -> dict:
    """Map Whisper segments (objects or dicts) to the shared JSON contract. Pure & testable."""
    words: list[dict] = []
    segment_rows: list[dict] = []
    text_parts: list[str] = []
    for segment in segments:
        seg_text = segment.get("text", "") if isinstance(segment, dict) else getattr(segment, "text", "")
        seg_start = segment.get("start", 0) if isinstance(segment, dict) else getattr(segment, "start", 0)
        seg_end = segment.get("end", 0) if isinstance(segment, dict) else getattr(segment, "end", 0)
        seg_words = segment.get("words") if isinstance(segment, dict) else getattr(segment, "words", None)
        text_parts.append(seg_text.strip())
        segment_rows.append({"start": float(seg_start), "end": float(seg_end), "text": seg_text})
        for word in seg_words or []:
            if isinstance(word, dict):
                w_text, w_start, w_end, w_prob = word.get("word", ""), word.get("start", 0), word.get("end", 0), word.get("probability")
            else:
                w_text = getattr(word, "word", "")
                w_start = getattr(word, "start", 0)
                w_end = getattr(word, "end", 0)
                w_prob = getattr(word, "probability", None)
            words.append(
                {
                    "word": w_text,
                    "start": float(w_start),
                    "end": float(w_end),
                    "probability": float(w_prob) if isinstance(w_prob, (int, float)) else None,
                }
            )
    probabilities = [w["probability"] for w in words if w["probability"] is not None]
    confidence = sum(probabilities) / len(probabilities) if probabilities else None
    text = shared_text.strip() or " ".join(part for part in text_parts if part).strip()
    return {
        "text": text,
        "language": language,
        "duration": float(duration) if duration is not None else None,
        "confidence": confidence,
        "words": words,
        "segments": segment_rows,
    }


app = FastAPI(title="MindMeter MoCA STT (local)", version="1.0.0")


def decode_audio_to_array(path: str):
    """Decode any supported audio file to mono float32 16 kHz via PyAV.

    faster-whisper 1.2.x's internal decode passes `metadata_errors` to av.open,
    which newer PyAV removed; decoding here keeps the service working across
    av versions and across container formats (webm/opus, wav, ogg, mp3, m4a).
    """
    import av  # noqa: PLC0415 - lazy: service must still boot (503 path) without av
    import numpy as np

    container = av.open(path)
    try:
        streams = container.streams.audio
        if not streams:
            raise ValueError("no-audio-stream")
        stream = streams[0]
        resampler = av.AudioResampler(format="fltp", layout="mono", rate=16000)
        chunks = []
        for frame in container.decode(stream):
            for resampled in resampler.resample(frame):
                arr = resampled.to_ndarray()
                if arr.ndim == 2:
                    arr = arr[0]
                chunks.append(np.asarray(arr, dtype=np.float32))
        if not chunks:
            return np.zeros(0, dtype=np.float32)
        return np.concatenate(chunks)
    finally:
        container.close()


@app.get("/health")
def health() -> dict:
    model = load_model()
    ready = model is not None
    return {
        "status": "ok",
        "modelLoaded": ready,
        "ready": ready,
        "model": MODEL_NAME,
        "device": DEVICE,
        "computeType": COMPUTE_TYPE,
        "error": _model_error,
    }


@app.get("/ready")
def ready_probe() -> dict:
    """Readiness for orchestrators: 200 only when the model is actually loaded."""
    model = load_model()
    if model is None:
        raise HTTPException(status_code=503, detail={"ready": False, "error": _model_error})
    return {"ready": True, "model": MODEL_NAME, "device": DEVICE, "computeType": COMPUTE_TYPE}


MAX_AUDIO_BYTES = 25 * 1024 * 1024
_ALLOWED_SUFFIXES = {".webm", ".wav", ".ogg", ".mp3", ".m4a", ".opus"}


@app.post("/transcribe")
async def transcribe(file: UploadFile = File(...), language: str = Form("fa")) -> dict:
    model = load_model()
    if model is None:
        raise HTTPException(status_code=503, detail={"error": "model-not-loaded", "cause": _model_error})
    suffix = os.path.splitext(file.filename or "")[1].lower()
    if suffix not in _ALLOWED_SUFFIXES:
        suffix = ".webm"
    tmp_path: str | None = None
    try:
        data = await file.read()
        if len(data) > MAX_AUDIO_BYTES:
            raise HTTPException(status_code=413, detail={"error": "audio-too-large"})
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(data)
            tmp_path = tmp.name
        try:
            audio_array = decode_audio_to_array(tmp_path)
            if audio_array.size == 0:
                raise ValueError("empty-audio")
            segments, info = model.transcribe(audio_array, language=language or "fa", word_timestamps=True)
        except HTTPException:
            raise
        except Exception as exc:  # noqa: BLE001 - decodability problems are client audio issues
            raise HTTPException(
                status_code=422, detail={"error": "transcription-failed", "cause": exc.__class__.__name__}
            ) from exc
        segment_dicts = []
        for segment in segments:
            segment_dicts.append(
                {
                    "start": segment.start,
                    "end": segment.end,
                    "text": segment.text,
                    "words": [
                        {"word": w.word, "start": w.start, "end": w.end, "probability": w.probability}
                        for w in (segment.words or [])
                    ],
                }
            )
        duration = getattr(info, "duration", None)
        return build_transcription_response("", segment_dicts, duration, language=language or "fa")
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)


if __name__ == "__main__":  # pragma: no cover
    import uvicorn

    uvicorn.run(app, host=os.environ.get("MOCA_STT_HOST", "127.0.0.1"), port=int(os.environ.get("MOCA_STT_PORT", "8791")))
