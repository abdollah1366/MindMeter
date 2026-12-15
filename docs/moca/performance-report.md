# Performance Report (Phase 12 — measured this session unless noted)

| Operation | Measured | Source |
|---|---|---|
| Report page load (localhost prod) | ~111 ms responseEnd, 123 ms DOMContentLoaded | browser navigation timing |
| Health endpoint | ~20–30 ms (Phase 8) | repeated probes |
| Whisper model load (cached small) | 1.1–1.7 s | model-compare run |
| Whisper warm inference «سلام» (0.43 s audio) | ~2.0 s | param benchmark |
| Whisper warm sentence (3.1 s audio) | 2.3–2.7 s (RTF ≈0.8) | param benchmark |
| Silence with VAD | 0.09 s | param benchmark |
| CV clock-strokes | ~4–7 ms | CV benchmark (Phase 7/8) |
| STT concurrency 1/2/5/10/20 | wall 2.6/5.0/12.5/25.4/50.6 s, 0 failures | load test (Phase 8) |
| Node server idle RSS | 143–154 MB | Phase 8 |
| Whisper loaded RSS | 486 MB idle-inference, ≤677 MB under load | Phase 8 |
| Full assessment save (27 responses tx) | sub-second (observed in E2E; no dedicated timer) | E2E run |

Bottlenecks identified:
1. **STT compute serialization** — ~0.4 short jobs/s/worker; scale horizontally by worker
   processes, not concurrency. Queue p95 grows linearly with level (≈2.5 s/job).
2. **Cold first inference** 41–48 s for degenerate inputs (silence/repetition loops);
   mitigated by VAD fast-path (silence) and timeouts (repetition still slow — flagged).
3. Image assets are now WebP ≤84 KB (interface) — no longer a bottleneck.

No optimization changes were needed this phase beyond the two E2E defect fixes
(vigilance scheduling, save-form field completeness).
