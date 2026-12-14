# MoCA Benchmark Results (Phase 6 — measured, not estimated targets)

All numbers below were measured on this development machine (Windows, Node production build
unless noted) on 2026-12-14. Load testing with concurrent simulated patients was **not**
performed; no concurrency claim is made.

## Application server (Next.js production, `npm run build` + `npm start`)

| Metric | Measured |
|---|---|
| Idle RSS (process working set, port 3101) | 143–154 MB |
| `GET /api/moca/health` latency (5 samples, DB ok + STT probe refused) | 20–29 ms |
| Health probe timeout budget to local STT service | 800 ms (abort) |
| Build output dir `.next/` | ~1.31 GB including caches (deployment artifact, not RAM) |
| `npx tsc --noEmit` wall time | 4.8 s |
| `npm run test:moca` wall time (132 tests) | ~1 s |

## Test suites

| Suite | Result | Wall |
|---|---|---|
| `npm run test:moca` | 132 pass / 0 fail | ~1 s |
| `npm run test:research` | 26 pass / 0 fail | <1 s |
| Python STT `services/moca-stt` | 4 passed | 0.57 s |
| Python CV `services/moca-cv` | 6 passed, 1 skipped | 0.66 s |

## Computer vision service (`services/moca-cv`, FastAPI TestClient, in-process)

| Request | Result | Time |
|---|---|---|
| `POST /analyze/clock-image` complete synthetic clock (400×400) | 1 candidate (cx≈0.50, cy≈0.50, r≈0.345) | 12–31 ms |
| blank image | 0 candidates (correct) | ~8 ms |
| half/incomplete clock | 0 candidates (Hough needs closed contour; stroke path covers partials) | ~7 ms |
| extra lines / smaller clock | 1 candidate each | 7–10 ms |
| `POST /analyze/clock-strokes` full circle (50 pts) | circularity 1.0, completeness 1.0 | ~6 ms |
| half circle strokes | completeness 0.583 | ~5 ms |
| <8 points / empty | `circle-fit-failed` (honest null) | ~4 ms |

Defect found & fixed: `param2=80` returned 0 candidates for complete clocks; tuned to 50
(complete/thick detected, blank still 0) with a regression test. Thin 1 px strokes remain
undetected by the image path — the stroke-geometry path is primary; the image service is an
optional augmentation. No clinical accuracy is claimed from synthetic cases.

## Speech-to-text service (`services/moca-stt`)

| Request | Result | Time |
|---|---|---|
| `GET /health` (faster-whisper NOT installed) | `modelLoaded:false, error:model-load-failed: ModuleNotFoundError` | — |
| `POST /transcribe` 1 s silence WAV | 503 `model-not-loaded` (no fake transcript) | ~4–6 ms |
| `POST /transcribe` invalid bytes | 503 `model-not-loaded` | ~5 ms (rejected before decode because model absent; with a model present, invalid audio must surface as a decode failure — unverified) |

**Live Persian transcription: NOT MEASURED — BLOCKED.** faster-whisper is not installed in
this environment and no authorized Persian speech sample or model weights were available.
Clear/slow/fast/noisy speech, WER, and failure rates cannot be reported honestly. CPU/RAM
for the `small` int8 model must be measured on the beta host after installing
`requirements.txt` and weights; budget conservatively (model ≈ 0.5 GB weights download,
runtime RSS typically ≥ 1 GB — verify locally before sizing).

## Storage

| Item | Measured / bound |
|---|---|
| Local DB (`prisma/dev.db`) | 2.4 MB total (0 MoCA sessions in this dev DB) |
| Audio upload cap | 25 MB/file hard (storage layer), 30 MB route pre-check |
| Typical session audio (client MediaRecorder opus/webm ≈ 32 kbps) | ~0.24 MB per minute of speech; a full verbal protocol is on the order of 0.5–2 MB/session — formula, not a measured session average (no sessions stored locally) |
| Drawing/response JSON | KBs per item (stroke points dominate; uncompressed by design) |

## Practical sizing (from measurements above)

| Tier | Recommendation |
|---|---|
| Development | Any modern laptop; Node server ~150 MB RSS idle; Python services optional |
| Small beta (non-clinical, ≤ ~20 concurrent sessions) | 2 vCPU / 4 GB RAM host for web + SQLite; add ≥2 GB headroom if local STT (`small`, int8, CPU) runs on the same host; GPU not required |
| Larger production | Measure STT latency/RSS on target hardware first; consider a separate CPU worker for STT and managed Postgres if concurrency grows (SQLite single-writer is the scaling ceiling) |

GPU: not required anywhere in the current stack (rule engine = CPU; faster-whisper int8 =
CPU-capable; OpenCV = CPU). An optional GPU speeds Whisper only.
