# MoCA Security Audit (Phase 6 — OWASP-aligned, authorized test env only)

Scope: MoCA server actions (`src/server/moca-*.ts`), API routes (`src/app/api/moca/**`,
MoCA branch of `src/app/api/files/[id]`), access predicates (`src/lib/moca/access.ts`),
uploads, export, health, feature flags. Method: source inspection + live unauthenticated
probes against the local production build + existing automated tests (125 moca tests).

## Findings

### FIXED — F1 (HIGH): de-approved specialist retained session access
`canAccessMocaSession`/`canReviewMocaSession` checked only the assigned `specialistId`;
a specialist whose ClinicianProfile was later de-approved kept view/review rights.
**Fix:** predicates now deny the specialist branch when `isApprovedSpecialist === false`;
new `resolveMocaActor` (`src/lib/moca/access.server.ts`) resolves live APPROVED status and
is wired into both reviewer gates, report/review pages, recordings + transcribe routes,
consent-revoke action, and the MoCA file branch. Regression test added (125/125 pass).
Residual LOW: the review *list* page still lists a stale specialist's assigned session
titles (detail/actions are gated); patient-owner access intentionally unaffected.

### FIXED — F2 (MEDIUM): health endpoint overstated STT readiness
`sttConfigured` was true whenever env merely existed. **Fix:** health now probes the local
service `/health` (800 ms abort) and reports `sttService: reachable|unreachable|not-configured`
without leaking endpoints/keys. Verified live: endpoint set + service down →
`sttConfigured:true, sttService:"unreachable"`, HTTP 200, 20–29 ms.

### F3 (MEDIUM, accepted residual): upload pre-parse buffering
`POST /api/moca/recordings` trusts `Content-Length` (>30 MB → 413) before `formData()`
fully buffers; the authoritative 25 MB sniff-checked limit runs afterwards in
`saveMocaAudio` (`src/lib/uploads.ts`). Authenticated + consent-gated, so exposure is a
memory-pressure DoS by a logged-in patient only. Proper fix = streaming multipart parse;
deferred for beta, documented here. Audio sniffing is magic-byte based (declared MIME
distrusted) — header-only by nature.

### F4 (LOW): session-existence oracle
Reviewer actions load the session before the guard, so unauthenticated callers can
distinguish redirect flavours. No data disclosed. Accept.

### F5 (LOW/INFO): education-adjustment config flexibility
A versioned scoring config may legally set adjustment points 0–5 / threshold ≤40 years
(default remains standard +1 at ≤12 years; totals always capped at 30 and config must sum
to 30). This is intentional versioning surface, restricted to ADMIN manifest import.

### Verified controls (PASS)
- Authentication: every mutating action/route requires session auth; live probe:
  unauthenticated `GET /api/moca/export` → **401**; unauthenticated `/admin/moca` → login.
- Authorization/IDOR: ownership derived server-side from session rows; cross-patient and
  non-owner report views → 404 (verified live in Phase 5 + predicate tests).
- Export: ADMIN-only, feature-flag gated, audit-logged, de-identified (salted pseudonyms).
- Files: MoCA audio/drawing served only via authenticated, session-scoped route with
  `private, no-store`, content-type from server-sniffed metadata, audit on non-owner view.
- SQLi: Prisma parameterized queries throughout. XSS: React escaping; no HTML injection of
  notes/transcripts. CSRF: same-origin session cookies (framework) on actions/POSTs.
- Secrets: STT keys/salt server-env only; health exposes booleans only; no keys in bundle.
- Prompt injection: N/A — no LLM in any path; the "AI" is a deterministic rule engine with
  validated JSON outputs and capped confidence; specialist approval gates all scores.
- Rate limiting: platform auth/upload limits apply; MoCA transcription fails fast (503)
  when the STT model is absent instead of queueing unbounded work.
- Dead export `canAdministerMocaAsSpecialist` retained intentionally (predicate used by
  tests; admin activation path is separate).

### FIXED — F6 (HIGH): execution results were never persisted; finalize unreachable
The execution UI discarded all results and no code path moved a session to
PENDING_SPECIALIST_REVIEW, so finalize was unreachable. **Fix (Phase 6):** session-bound
run page (`/speech/moca/run/[sessionId]`, owner/specialist/admin + GRANTED consent),
`saveMocaExecutionResultsAction` (upserts responses, stores drawings, COMPLETED, audit),
create-session redirect now targets the run page, and the AI-evaluate action transitions
COMPLETED → AI_PROCESSING → PENDING_SPECIALIST_REVIEW. Verified live end-to-end:
full demo run → 27 responses + 3 drawing records persisted → AI evaluation →
`PENDING_SPECIALIST_REVIEW` in DB. Residual: UI never auto-invokes transcription
(API route works; specialist-triggered) — PARTIAL.

### FIXED — F7: silent-corruption paths
Purge counted failures as successes (now counts failures honestly); retention-hold
swallowed errors (now verifies existence); approving a corrupt interpretation draft
wiped clinical notes (now refuses without touching notes); corrupt deviation JSON no
longer overwrites history; invalid validation domain JSON now errors instead of `{}`;
corrupt drawing JSON is a technical failure, not an empty drawing; STT job marks
FAILED when the audio file cannot be read; transcribe route returns structured 500.
Drawing capture dims/duration now derive from actual points (were hardcoded 1000×1000/0).

### PARTIAL — F8: feature-flag enforcement gaps remain for remote/research/pdf
`aiScoringEnabled` and `demoEnabled` are now enforced (evaluate action; demo pages
require login + flag). `remoteEnabled` has no remote mode to gate; `researchEnabled`
and `pdfReportEnabled` remain display-only in admin/health — documented, no
clinical impact while clinical mode is off.

## Live probe summary (production build, localhost:3101)
`GET /api/moca/health` → 200 with correct beta flags (clinical/remote/external = false);
unauthenticated export → 401; unauthenticated admin → login page. No console errors on
intro/admin pages (browser check, desktop viewport only).
