# MoCA Server Requirements (Phase 7 — measured basis)

Measurements: dev machine (8 GB RAM total), Node production server idle RSS 143–154 MB;
Whisper `small` int8 loaded RSS ~486 MB, rising to ~677 MB under inference/concurrent load;
CV service negligible (<100 MB, OpenCV). Model disk: Whisper small ≈460 MB (HF cache) +
Python deps; CV deps smaller. See stt-benchmark.md / cv-benchmark.md / benchmark-results.md.

## Tier guidance (measured, not aspirational)

| Tier | Shape | Notes |
|---|---|---|
| Development | laptop, 8 GB RAM | everything runs; first STT cold inference 41–48 s warm-up |
| Small beta (demo/research, few concurrent) | 2 vCPU / 4 GB RAM — the measured stack fits (Node ~150 MB + Whisper ≤680 MB + CV <100 MB) with headroom, but verify cold-start latency and silence/repetition timeouts on the target host before committing; 8 GB is the comfortable floor if STT is co-resident |
| Production (clinical, if ever approved) | separate workers: web (2 vCPU/4 GB), STT CPU worker (≥4 vCPU/4 GB recommended for small; measure medium/large separately), CV is light | SQLite single-writer remains the scaling ceiling; move to Postgres before serious concurrency |

GPU: optional. CPU int8 `small` achieves RTF ≈0.8 warm on this machine; `medium`/`large-v3`
were **not** measured — do not size for them from this document.

Concurrency (measured, 1 process): 1 job 2.3 s, 2 jobs 4.7 s wall, 5 jobs 11.2 s wall for
~3 s utterances; RSS flat ~677 MB. Queue depth, not RAM, is the constraint — jobs serialize
in CTranslate2 compute. Scale by adding worker processes/containers, not threads.

Operational guards shipped: STT job timeout (`MOCA_STT_TIMEOUT_MS`, default 120 s,
honest FAILED), audio upload caps (25 MB), CV payload caps, health/readiness probes
(`/api/moca/health`, STT `/ready`, CV `/ready`). Cold-start readiness: allow ≥60 s after
deploy before judging first-transcription latency; consider a warm-up inference at boot for
the STT worker (not implemented — documented behaviour instead).
