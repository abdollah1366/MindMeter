# MoCA — Phase 8: AI Optimization, Speech Reliability, Infrastructure and Beta Readiness

Baseline `d9981c0` preserved (138→140 moca tests, 26 research, Python suites green).

## What changed

1. **VAD gating (real, benchmarked):** faster-whisper VAD (Silero ONNX, bundled) runs before
   generation. Clearly-empty audio (no VAD speech AND peak < 0.02) returns an empty transcript
   immediately with `qualityFlags:["no-speech-detected"]` — measured silence: **38.3 s → 0.09 s**.
   Originals are never modified; pauses remain in stored metrics; silence is never scored.
2. **Preprocessing:** decode → mono 16 kHz float32 (processed copy only). Optional peak
   normalization behind `MOCA_STT_NORMALIZE_VOLUME` (default off). No noise reduction
   (untested distortion risk — documented, not shipped). Raw vs processed compared in
   hallucination-control.md.
3. **Hallucination control:** parameter benchmark (see hallucination-control.md) → defaults are
   VAD on, beam 5, no temperature sampling (temperature fallback made silence/repetition loops
   measurably worse). Node-side flags (`transcription-quality.ts`): repeated loops,
   too-long-for-audio, empty-with-speech, low word confidence, language mismatch,
   models-disagree. Flags are stored for specialist review; legitimate patient repetition is
   flagged, never removed.
4. **Persian config:** `language=fa`, `task=transcribe` forced; no prompt biasing toward
   expected answers anywhere. Raw + normalized transcripts and word timestamps preserved.
5. **Warm-up & readiness:** startup thread loads the model once (lock-guarded) and runs a tiny
   VAD-short-circuited probe inference; `/health` (liveness+modelLoaded+inferenceReady) and
   `/ready` (503 until inference-ready) are separate. Cold process: model load ~1.6 s cached,
   first real inference historically 41–48 s (now VAD-short-circuited for silence probes).
6. **Model routing (optional, disabled):** `MOCA_STT_SECONDARY_MODEL` empty by default.
   When set, low-confidence / empty-with-speech / language-mismatch results trigger a second
   pass; both outputs are preserved and disagreement is flagged for the specialist.
7. **Job queue hardening:** persistent DB job state (already), idempotency by audio hash,
   concurrency gate (`MOCA_STT_MAX_CONCURRENT`, default 2), transient-error retries with
   exponential backoff (2 s/8 s, cap 30 s), processing timeout (`MOCA_STT_TIMEOUT_MS`),
   restart recovery (stale PROCESSING >10 min → PENDING + requeue, max 20/call), FAILED as
   dead-letter state. No Redis introduced (measured need does not justify it).
8. **Service auth:** optional shared `MOCA_SERVICE_TOKEN` header between Node and both Python
   services; ports bind 127.0.0.1 by default. (A FastAPI `Request` annotation bug found and
   fixed during load testing.)
9. **Monitoring:** `/api/moca/health` now also reports queue counts (pending/processing/failed/
   flagged), audio storage MB, and CV readiness — aggregate counters only, no patient data.
10. **Deployment package:** `ecosystem.config.js` (PM2: web + STT + CV, localhost-bound),
    `scripts/health-check.sh`, nginx guidance, backup/restore/rollback in server-deployment.md.

## Measured headline numbers (details in linked docs)

- Silence: 38.3 s → **0.09 s** with VAD. Repeated-word sample: 21–28 s in every config
  (flagged, not suppressed). Sentence (3.1 s): ~2.3–2.7 s warm.
- Models (synthetic Piper set): tiny/base WER 1.0 (unusable for Persian here), small best
  balance (RSS ~440–680 MB), medium marginally better WER at ~985 MB and ~2.6× slower.
  large-v3 NOT_TESTED (disk). **Human-speech benchmark: BLOCKED** (framework ready,
  no consented human recordings — synthetic TTS is never presented as human accuracy).
- Load (HTTP, sentence jobs): L1 2.6 s · L2 5.0 s · L5 p95 12.5 s · L10 p95 25.4 s ·
  L20 p95 50.6 s, 0 failures, jobs serialize in compute (~0.4 jobs/s for 3 s utterances).
- SQLite copy: 20 concurrent upserts in 116 ms, 0 lock errors → adequate for beta;
  Postgres migration plan in server-deployment.md (not executed).

## Test results

`npm run test:moca` **140/140** · `test:research` 26/26 · `tsc` clean · build pass ·
Python STT 7 passed + 1 skipped · CV 6 passed + 1 skipped.
Live E2E (Phase 7, retained): browser upload → real transcript «سلام»; clock eval → CV circle;
monitor real; admin upload audited.

**Verdict: beta-ready (non-clinical). Clinical mode remains OFF; nothing deployed.**
