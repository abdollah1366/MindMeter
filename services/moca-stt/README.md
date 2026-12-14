# MindMeter MoCA local STT service

Local Whisper-compatible transcription for MoCA verbal responses.
The MindMeter Node side calls this service through
`LocalWhisperProvider` (`MOCA_WHISPER_ENDPOINT=http://127.0.0.1:8791/transcribe`).
Audio never leaves the server unless a different, explicitly configured
provider is selected (`MOCA_STT_PROVIDER=external`, server env only).

## Run

```bash
pip install -r requirements.txt
MOCA_STT_MODEL=small MOCA_STT_DEVICE=cpu MOCA_STT_COMPUTE_TYPE=int8 \
  python app.py          # binds 127.0.0.1:8791 by default
# or: uvicorn app:app --host 127.0.0.1 --port 8791
```

Environment: `MOCA_STT_MODEL` (`tiny|base|small|medium|large-v3`, default `small`), `MOCA_STT_DEVICE` (`cpu`|`cuda`),
`MOCA_STT_COMPUTE_TYPE`, `MOCA_STT_HOST`, `MOCA_STT_PORT`, `HF_HOME` (model cache).
Install + pre-download weights with `./install.sh [model]` (or `.\install.ps1 [model]` on Windows).
`GET /health` reports `ready: true` only when the model has actually loaded; `GET /ready` is HTTP 503 until then.
Audio decoding uses PyAV directly (av-version independent). First transcription after cold start includes
CTranslate2 warm-up (tens of seconds); subsequent calls are seconds-scale — see docs/moca/stt-benchmark.md.
The model downloads on first load from the faster-whisper cache.
If `faster-whisper` is not installed, `/health` reports
`modelLoaded: false` and `/transcribe` returns **503** — no fake
transcript is ever produced (verified by `test_service.py`).

## Tests

```bash
python -m unittest test_service -v
```

## Contract

`POST /transcribe` (multipart: `file`, `language=fa`,
`response_format=verbose_json`) →
`{text, language, duration, confidence, words[{word,start,end,probability}], segments[{start,end,text}]}`.
