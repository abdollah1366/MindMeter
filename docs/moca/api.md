# MoCA API Reference

Authentication: existing MindMeter session required on all routes below. Authorization is
checked server-side per session ownership/role (see `src/lib/moca/access.ts`). API keys for
STT providers are server env only and never exposed to the browser.

## Server actions (RDC/Next server actions, form-driven)

| Action | File | Caller | Effect |
|---|---|---|---|
| create session / consent | `src/server/moca-session.ts` | specialist/admin | creates `MocaSession` on a content version + mode; consent verified |
| save/complete response | `src/server/moca-response.ts` | patient (own) / specialist | append-only response save; completion transitions |
| evaluate session | `src/server/moca-ai.ts` | reviewer | runs rule engine, stores `MocaAiEvaluation` rows |
| review item (approve/correct/unresolved) | `src/server/moca-ai.ts` | reviewer | corrections require a reason; validated ranges |
| finalize | `src/server/moca-ai.ts` | reviewer | separated raw/adjusted/AI/approved totals; unresolved blocks standard finalize |
| save clinical notes / follow-up notes | `src/server/moca-ai.ts`, `moca-report.ts` | reviewer | notes on session; follow-up feeds patient report |
| correct transcript | `src/server/moca-ai.ts` | reviewer | stores corrected transcript with audit |
| create report revision | `src/server/moca-report.ts` | reviewer | numbered immutable `MocaReportRevision` snapshot |
| generate/approve interpretation draft | `src/server/moca-report.ts` | reviewer | DRAFT stays separate; approval writes clinical notes + review log |
| import/activate content | `src/server/moca-admin.ts` | ADMIN | validated manifest import; activation does not enable clinical mode |
| create validation record / SUS | `src/server/moca-validation.ts` | specialist/admin | paired paper/digital/AI records; usability responses |
| purge expired recordings | `src/server/moca-validation.ts` | ADMIN | retention purge with audit |

## HTTP routes

### `POST /api/moca/transcribe`
Starts/runs an STT job for a saved audio response. Provider resolution
(`src/lib/moca/stt.server.ts`): local Whisper-compatible endpoint by default; external
providers only when `MOCA_EXTERNAL_AI_ENABLED=true` and endpoint/key env are set — otherwise
`NotConfiguredProvider` (honest 503-style failure, never fake results).

### `GET /api/moca/export?kind=&format=&fields=`
ADMIN only; every export is audit-logged (`moca.export`).

- `kind`: `summary | items | biomarkers | validation | dictionary`
- `format`: `csv | xlsx | json`
- `fields`: optional comma-separated column projection (summary only; unknown fields → 400)
- De-identified by default: salted pseudonyms; no names, phone numbers, national IDs,
  transcripts or raw recordings. Excel-safe CSV (BOM + quoting) for Persian text.

## Pages (authenticated)

| Route | Purpose |
|---|---|
| `/speech/moca` | module home / start |
| `/speech/moca/intro`, device-check & execution pages | patient flow (device checks, fullscreen tasks, drawing correction gating) |
| `/speech/moca/review/[sessionId]` | specialist review dashboard (evidence overlays, transcript correction, notes) |
| `/speech/moca/report/[sessionId]?view=specialist\|patient\|research` | three report views + print/PDF |
| `/speech/moca/validation` | validation records, statistics, SUS, retention purge |
| `/speech/moca/metrics` | experimental digital features + AI agreement panel |
| `/speech/moca/ai-demo` | pipeline demo |
| `/moca/history` | patient longitudinal history |
| `/admin/moca` | licensing/content admin, operational counters, release checklist |

All pages are `noindex` (`robots: { index: false }`).
