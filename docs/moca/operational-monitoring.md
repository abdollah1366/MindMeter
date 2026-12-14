# Operational Monitoring (Phase 8)

## Signals available now

| Signal | Source | Notes |
|---|---|---|
| Next module health + flags | `GET /api/moca/health` | DB ok/down, beta flags, STT/CV reachability |
| STT liveness vs readiness | service `/health` vs `/ready` | modelLoaded ≠ inferenceReady (warm-up) |
| CV readiness | service `/ready` | OpenCV+NumPy presence |
| Queue depth | health `queue.{pending,processing,failed,flagged}` | aggregate counts only |
| Audio storage | health `audioStorageMb` | sum of MOCA_AUDIO upload sizes |
| Model/versions in use | admin panel + evaluation rationale | model, rubric, durations stored per evaluation |
| Hallucination/quality flags | `transcriptionJson.qualityFlags` (DB) + health flagged count | no text in logs |
| Audit trail | AuditLog (`moca.*` actions) | uploads, exports, reviews, purges |

Health-check command: `./scripts/health-check.sh [base]` prints all of the above endpoints.

## Logging rules

Routine logs must never contain raw audio, transcripts, or patient identifiers.
Job errors store only error class/message codes in `transcriptionJson`; transcripts live
only in the response row (access-controlled). Python services log request lines only
(uvicorn default) — keep it that way; do not add body logging.

## Alerting suggestions for beta (operator-side, not built in)

- `/ready` non-200 for >2 min → STT worker down or model load failed.
- `queue.processing > 0` sustained >10 min → stuck jobs (auto-recovery also runs).
- `queue.failed` rising → check STT health + timeouts before blaming audio.
- flagged ratio spike → inspect VAD/normalization settings; do not auto-tune clinically.

## Not implemented (explicit)

External metrics SaaS, per-request tracing, CPU/GPU dashboards, alert webhooks.
Resource numbers for capacity decisions live in benchmark-results.md,
load-test-results.md and server-requirements.md (evolve server-requirements.md with
fresh measurements per environment; do not copy dev-host numbers blindly).
