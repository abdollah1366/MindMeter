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
    from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
except Exception as exc:  # pragma: no cover - environment without fastapi
    raise RuntimeError(
        "fastapi is required; install requirements.txt (pip install -r requirements.txt)"
    ) from exc

MODEL_NAME = os.environ.get("MOCA_STT_MODEL", "small")
DEVICE = os.environ.get("MOCA_STT_DEVICE", "cpu")
COMPUTE_TYPE = os.environ.get("MOCA_STT_COMPUTE_TYPE", "int8")
SECONDARY_MODEL_NAME = os.environ.get("MOCA_STT_SECONDARY_MODEL", "").strip()
SERVICE_TOKEN = os.environ.get("MOCA_SERVICE_TOKEN", "").strip()
NORMALIZE_VOLUME = os.environ.get("MOCA_STT_NORMALIZE_VOLUME", "0") == "1"


def _env_bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in ("1", "true", "yes")


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, "") or default)
    except ValueError:
        return default


# Whisper decoding defaults (Phase 8 benchmarked): VAD on (silence 38s -> 0.1s),
# beam 5 kept (beam 1 was faster but text differed), temperature sampling OFF
# (temperature fallback made silence/repetition hallucination measurably worse).
USE_VAD = _env_bool("MOCA_STT_VAD", True)
BEAM_SIZE = max(1, _env_int("MOCA_STT_BEAM_SIZE", 5))

_model: Any = None
_model_error: str | None = None
_model_lock = threading.Lock()
_secondary_model: Any = None
_inference_ready = False


def _load_named_model(name: str):
    from faster_whisper import WhisperModel

    return WhisperModel(name, device=DEVICE, compute_type=COMPUTE_TYPE)


def load_model():
    """Lazily load faster-whisper once; cache failures instead of retrying every request."""
    global _model, _model_error
    if _model is not None or _model_error is not None:
        return _model
    with _model_lock:
        if _model is not None or _model_error is not None:
            return _model
        try:
            _model = _load_named_model(MODEL_NAME)
        except Exception as exc:  # noqa: BLE001 - surfaced via /health and 503s
            _model_error = f"model-load-failed: {exc.__class__.__name__}"
    return _model


def load_secondary_model():
    """Optional secondary model for disagreement checks; disabled unless configured."""
    global _secondary_model
    if not SECONDARY_MODEL_NAME:
        return None
    if _secondary_model is not None:
        return _secondary_model
    with _model_lock:
        if _secondary_model is None:
            try:
                _secondary_model = _load_named_model(SECONDARY_MODEL_NAME)
            except Exception:  # noqa: BLE001 - secondary is best-effort only
                _secondary_model = None
    return _secondary_model


def warm_up() -> None:
    """Run one tiny non-clinical inference so first real jobs are not first-ever kernels."""
    global _inference_ready
    model = load_model()
    if model is None:
        return
    try:
        import numpy as np

        probe = np.zeros(8000, dtype=np.float32)  # 0.5 s of silence, VAD-short-circuited
        list(model.transcribe(probe, language="fa", vad_filter=USE_VAD)[0])
        _inference_ready = True
    except Exception:  # noqa: BLE001 - readiness stays false; jobs still work via load path
        _inference_ready = False


def should_run_secondary(*, confidence: float | None, text: str, speech_ms: float, detected_triggers: list[str]) -> bool:
    """Pure trigger rule for secondary-model reprocessing (disabled unless configured)."""
    if not SECONDARY_MODEL_NAME:
        return False
    if detected_triggers:
        return True
    if confidence is not None and confidence < 0.45:
        return True
    if speech_ms > 300 and not text.strip():
        return True
    return False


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


def assess_vad(audio_array) -> dict:
    """Speech-activity summary from faster-whisper VAD (Silero ONNX, bundled).

    Never deletes anything: the original recording stays untouched; this only
    decides whether generation is worth running and records quality signals.
    Empty-audio rejection requires BOTH no VAD speech AND near-zero level, so a
    quiet-but-valid short utterance still reaches the decoder.
    """
    import numpy as np

    peak = float(np.max(np.abs(audio_array))) if audio_array.size else 0.0
    rms = float(np.sqrt(np.mean(np.square(audio_array)))) if audio_array.size else 0.0
    speech_ms = 0.0
    segments = 0
    try:
        from faster_whisper.vad import get_speech_timestamps

        stamps = get_speech_timestamps(audio_array)
        segments = len(stamps)
        speech_ms = float(sum(int(s["end"]) - int(s["start"]) for s in stamps)) / 16.0
    except Exception:  # noqa: BLE001 - VAD unavailable: fall back to level-only judgement
        speech_ms = float(audio_array.size) / 16.0 if peak >= 0.02 else 0.0
    clearly_empty = segments == 0 and peak < 0.02
    return {
        "speechMs": round(speech_ms, 1),
        "speechSegments": segments,
        "peak": round(peak, 4),
        "rms": round(rms, 4),
        "clearlyEmpty": clearly_empty,
    }


@app.get("/health")
def health() -> dict:
    model = load_model()
    ready = model is not None
    return {
        "status": "ok",
        "modelLoaded": ready,
        "ready": ready,
        "inferenceReady": bool(_inference_ready),
        "model": MODEL_NAME,
        "secondaryModel": SECONDARY_MODEL_NAME or None,
        "device": DEVICE,
        "computeType": COMPUTE_TYPE,
        "error": _model_error,
    }


@app.get("/ready")
def ready_probe() -> dict:
    """Readiness: 200 only when the model is loaded AND warm-up inference succeeded."""
    model = load_model()
    if model is None:
        raise HTTPException(status_code=503, detail={"ready": False, "inferenceReady": False, "error": _model_error})
    if not _inference_ready:
        raise HTTPException(status_code=503, detail={"ready": False, "inferenceReady": False, "model": MODEL_NAME})
    return {"ready": True, "inferenceReady": True, "model": MODEL_NAME, "device": DEVICE, "computeType": COMPUTE_TYPE}


@app.on_event("startup")
def _startup_warmup() -> None:
    threading.Thread(target=warm_up, name="moca-stt-warmup", daemon=True).start()


MAX_AUDIO_BYTES = 25 * 1024 * 1024
_ALLOWED_SUFFIXES = {".webm", ".wav", ".ogg", ".mp3", ".m4a", ".opus"}


def _check_service_token(request) -> None:
    if SERVICE_TOKEN and request.headers.get("x-moca-service-token", "") != SERVICE_TOKEN:
        raise HTTPException(status_code=401, detail={"error": "service-token-invalid"})


@app.post("/transcribe")
async def transcribe(request: Request, file: UploadFile = File(...), language: str = Form("fa")) -> dict:
    _check_service_token(request)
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
            vad = assess_vad(audio_array)
            if vad["clearlyEmpty"]:
                # Clearly-empty recordings skip generation entirely (original file untouched upstream).
                return build_transcription_response("", [], len(audio_array) / 16000, language=language or "fa") | {
                    "detectedLanguage": (language or "fa"),
                    "vad": vad,
                    "qualityFlags": ["no-speech-detected"],
                    "secondary": None,
                }
            processed = audio_array
            if NORMALIZE_VOLUME:
                import numpy as np

                peak = float(np.max(np.abs(audio_array))) if audio_array.size else 0.0
                if peak > 0:
                    processed = (audio_array * (0.95 / peak)).astype("float32")
            transcribe_kwargs = {
                "language": language or "fa",
                "task": "transcribe",
                "word_timestamps": True,
                "beam_size": BEAM_SIZE,
                "vad_filter": USE_VAD,
            }
            segments, info = model.transcribe(processed, **transcribe_kwargs)
            segments = list(segments)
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
        response = build_transcription_response("", segment_dicts, duration, language=language or "fa")
        response["detectedLanguage"] = getattr(info, "language", None) or (language or "fa")
        response["vad"] = vad
        response["qualityFlags"] = []
        # Secondary-model disagreement check (disabled unless MOCA_STT_SECONDARY_MODEL set).
        response["secondary"] = None
        triggers: list[str] = []
        if response["detectedLanguage"] != (language or "fa"):
            triggers.append("language-mismatch")
        if should_run_secondary(confidence=response.get("confidence"), text=response["text"], speech_ms=float(vad.get("speechMs", 0)), detected_triggers=triggers):
            secondary_model = load_secondary_model()
            if secondary_model is not None:
                try:
                    sec_segments, sec_info = secondary_model.transcribe(processed, **transcribe_kwargs)
                    sec_dicts = [
                        {
                            "start": s.start,
                            "end": s.end,
                            "text": s.text,
                            "words": [
                                {"word": w.word, "start": w.start, "end": w.end, "probability": w.probability}
                                for w in (s.words or [])
                            ],
                        }
                        for s in sec_segments
                    ]
                    sec_response = build_transcription_response("", sec_dicts, getattr(sec_info, "duration", None), language=language or "fa")
                    response["secondary"] = {
                        "model": SECONDARY_MODEL_NAME,
                        "text": sec_response["text"],
                        "confidence": sec_response["confidence"],
                    }
                except Exception:  # noqa: BLE001 - secondary failure never invalidates primary evidence
                    response["secondary"] = {"model": SECONDARY_MODEL_NAME, "error": "secondary-failed"}
        return response
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)


if __name__ == "__main__":  # pragma: no cover
    import uvicorn

    uvicorn.run(app, host=os.environ.get("MOCA_STT_HOST", "127.0.0.1"), port=int(os.environ.get("MOCA_STT_PORT", "8791")))
