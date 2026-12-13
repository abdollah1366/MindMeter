# MoCA Architecture

MindMeter is a Next.js (App Router) application; MoCA is integrated as a first-class module
(catalog slug `moca`, category `language` / آزمون‌های گفتاری, status `IN_DEVELOPMENT`), not a
separate app. There are no separate deployment units in the web app; the two optional Python
services are auxiliary and degrade honestly to HTTP 503 when unavailable.

## Layers

| Layer | Location | Notes |
|---|---|---|
| Domain core | `src/lib/moca/` | pure TypeScript: scoring, state machine, content/manifest validation, access, flow, instructions, verbal tasks, controller, task-runtime, drawing, audio quality, failures, STT provider interface, long-term helpers |
| AI decision layer | `src/lib/moca/ai/` | `pipeline.ts` evaluation entry, `rubric.ts` (versioned suggestion targets), `analyzers/*` per-item evidence extractors, `features-drawing/speech`, `matching`, `standard-scoring.ts` (separated totals), `clinical-review.ts` (decision validation) |
| Reporting/validation libs | `src/lib/moca/interpretation.ts`, `ai-monitor.ts`, `validation-stats.ts`, `export.ts`, `xlsx.server.ts`, `longitudinal.ts`, `retention.ts` | deterministic, unit-tested; no network calls |
| Server actions | `src/server/moca-*.ts` | `moca-session` (create/consent), `moca-response` (save/complete), `moca-ai` (evaluate/review/finalize/transcript/notes), `moca-report` (revisions/drafts/follow-up), `moca-admin` (content import/activation), `moca-validation` (records/SUS/retention purge) |
| API routes | `src/app/api/moca/` | transcription job + research export (admin, audited) |
| UI | `src/app/speech/moca/*`, `src/app/moca/*`, `src/components/moca/*` | intro/device-check/execution pages, review dashboard, report (3 views), validation, metrics, admin licensing (`/admin/moca`) |
| DB | `prisma/schema.prisma` (`Moca*` models) | SQLite via Prisma in this deployment (`prisma/dev.db` locally; production path per deployment.md) |
| Media | `Upload` rows + private upload directory | MoCA audio kind `MOCA_AUDIO`; never served from public paths |
| Python services | `services/moca-stt/` (faster-whisper), `services/moca-cv/` (optional OpenCV clock analysis) | CPU-capable; 503 when model/deps absent |

## Data flow

1. Specialist/Admin creates a session for a patient + content version + administration mode;
   consent and authorization are verified server-side (`canAdministerMoca`).
2. Patient runs device checks, then the task runtime executes items; responses (incl. drawing
   strokes and audio uploads) are saved append-only; raw events are never overwritten.
3. Optional STT job (`/api/moca/transcribe`) calls the configured provider; the local
   Whisper-compatible service is the only configured path; external providers require
   `MOCA_EXTERNAL_AI_ENABLED=true` **and** server env endpoint/key.
4. `evaluate` runs the rule-based pipeline (`moca-rule-engine-0.1.0`): per-item analyzers
   extract evidence; the rubric may suggest a score (or `null`); specialist reviews every
   item; corrections require a reason; unresolved items block `standard` finalization.
5. Finalization stores separated totals: raw, education adjustment, adjusted (capped 30),
   AI-suggested and specialist-approved totals. Missing ≠ incorrect (never zero-filled).
6. Reports render from finalized data only; interpretation drafts stay separate until a
   specialist approves them; each report issuance creates a numbered `MocaReportRevision`.

## Identity & access

Existing `User` accounts are reused (patient/specialist/admin). Access predicates live in
`src/lib/moca/access.ts` (`canAccessMocaSession`, `canReviewMocaSession`,
`canAdministerMocaAsSpecialist`) and are enforced in every server action and API route;
IDs are never trusted from the client (IDOR-safe by construction: ownership is derived from
the session row, not from request parameters).

## Longitudinal & research

Sessions per patient form the longitudinal series (baseline/follow-up/custom dates, multiple
content versions). Research export is de-identified (salted pseudonyms) and split into
clinical-score, experimental-feature, AI-validation and data-dictionary datasets.
