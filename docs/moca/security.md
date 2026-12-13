# MoCA Security Review (OWASP-aligned)

## Authentication & sessions

MoCA reuses MindMeter's existing session authentication (server-side session cookie; no MoCA
tokens in frontend code). All MoCA pages/actions require a logged-in user; review/report/
export surfaces additionally enforce role/ownership predicates.

## Authorization (RBAC + ownership)

- `canAccessMocaSession` / `canReviewMocaSession` / `canAdministerMocaAsSpecialist`
  (`src/lib/moca/access.ts`) are enforced in server actions and API routes.
- IDOR-safe: ownership derives from the session row (`patientId`, `specialistId`), never from
  client-supplied IDs alone; cross-patient access returns 404-style failures.
- Research export and content admin are ADMIN-only; patient report view requires
  `session.patientId === user.id`; research report view requires ADMIN.
- Specialist actions require an APPROVED clinician profile (or ADMIN).

## Injection, XSS, CSRF

- All DB access via Prisma parameterized queries (no string-built SQL) → SQL-injection safe.
- React server components escape output by default; user text (notes/transcripts) is rendered
  as text, never `dangerouslySetInnerHTML` → XSS-safe.
- State changes go through Next server actions / POST routes with same-origin session cookies
  (framework CSRF behaviour); export is a GET that only downloads data (no state mutation
  beyond audit logging).

## Files & uploads

- Audio uploads land in the private upload directory with `Upload` metadata (kind
  `MOCA_AUDIO`); they are never placed in public/static paths and are served only through
  authenticated routes.
- Uploads are size-limited by the existing upload pipeline; MIME/kind are recorded server-side.
- Drawing data is stored as structured stroke JSON (no executable content).
- Retention purge deletes expired recordings from finalized, non-held sessions with audit.

## Transport, secrets, encryption

- HTTPS is terminated by the existing hosting/proxy setup (encrypted in transit); cookies
  follow the app-wide secure-cookie configuration.
- At-rest encryption is delegated to the database/hosting layer (SQLite file on server disk);
  backups must include DB + private uploads with equivalent protection.
- Secrets (`MOCA_STT_API_KEY`, `MOCA_RESEARCH_SALT`, auth secrets) are server env only; the
  frontend bundle contains no API keys. `MOCA_RESEARCH_SALT` must be a real secret in
  production (dev fallback exists only for local development).
- External AI egress is off by default and requires explicit server env opt-in.

## Audit logging

Sensitive MoCA actions call `audit()` (session create/consent/revoke, review/finalize,
transcript correction, notes, report revision, interpretation generate/approve, content
import/activate, validation create, retention purge, export). View events are throttled
(30-min dedupe) per the existing audit helper.

## Rate limiting & abuse

The app relies on existing platform protections (auth throttling, upload limits). MoCA
specific surfaces are authenticated and role-gated; transcription jobs fail honestly (503)
when the STT service is absent rather than queueing unbounded work.

## Known limitations / residual risks

- No at-rest field-level encryption for transcripts/notes (DB-file protection assumed).
- SQLite is a single-node store; backup/restore is a manual operational duty.
- Clinical mode is flag-gated off until a recorded security/privacy sign-off
  (`MOCA_SECURITY_REVIEW_COMPLETE`); this document is an engineering review, not a formal
  certification.
