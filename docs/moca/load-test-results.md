# Load Test Results (Phase 8 — measured, dev host only)

Method: HTTP multipart POSTs of the same 3.1 s synthetic sentence WAV to the real STT
service (small, int8, VAD on, warmed). Clients = threads; each level is a fresh burst.

| Concurrency | Wall | p50 job | p95 job | Failures |
|---|---|---|---|---|
| warmup (1) | 2.6 s total incl. call | 2.55 s | — | 0 |
| 1 | 2.6 s | 2.57 s | 2.57 s | 0 |
| 2 | 5.0 s | 4.99 s | 4.99 s | 0 |
| 5 | 12.5 s | 7.42 s | 12.47 s | 0 |
| 10 | 25.4 s | 15.41 s | 25.44 s | 0 |
| 20 | 50.6 s | 28.02 s | 50.57 s | 0 |

Interpretation: jobs serialize inside CTranslate2 compute (~2.5 s of CPU work per 3 s
utterance on this host). Throughput ≈ 0.4 jobs/s regardless of client concurrency; queue
waiting grows linearly (p95 ≈ level × 2.5 s). This is a **compute-bound single worker**:
scale by adding worker processes/containers (each loading its own model, ~486 MB RSS),
not by raising client concurrency. Node-side gate (`MOCA_STT_MAX_CONCURRENT=2` default)
keeps the Next server from stampeding the service; DB job state persists across restarts.

SQLite check (copy DB): 20 concurrent Prisma upserts finished in 116 ms with 0 lock errors.
Adequate for beta; revisit before clinical concurrency (Postgres plan in
server-deployment.md).

Not tested: multi-process workers, GPU, medium/large models under load, soak >20 jobs,
network-level (reverse proxy) latency. Stop conditions were in place (levels capped at 20,
host remained responsive; peak RSS ~677 MB).
