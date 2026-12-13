# MoCA Installation

## Prerequisites

- Node.js (project toolchain) + npm; dependencies via `npm install`.
- A database reachable by Prisma (`DATABASE_URL`, e.g. `file:./dev.db` for local SQLite).
- Optional: Python 3 with `services/moca-stt/requirements.txt` (faster-whisper) and/or
  `services/moca-cv/requirements.txt` (OpenCV/NumPy) for STT/CV services. The web app works
  without them (transcription/CV return 503; recording, scoring and review still function).
- Persian font availability for print/PDF depends on the existing print engine deployment.

## Environment variables (MoCA-specific)

| Variable | Default | Meaning |
|---|---|---|
| `MOCA_CLINICAL_CONTENT_AUTHORIZED` | `false` | licensed Persian content verified |
| `MOCA_CLINICAL_VALIDATION_COMPLETE` | `false` | clinical validation study complete |
| `MOCA_SECURITY_REVIEW_COMPLETE` | `false` | security/privacy sign-off recorded |
| `MOCA_AI_SCORING_ENABLED` | on | set `false` to disable AI suggestions |
| `MOCA_RESEARCH_EXPORT_ENABLED` | on | set `false` to disable research export |
| `MOCA_PDF_REPORT_ENABLED` | on | set `false` to disable PDF/print reports |
| `MOCA_DEMO_ENABLED` | on | demo environment |
| `MOCA_RESEARCH_ENABLED` | on | research environment |
| `MOCA_REMOTE_ENABLED` | `false` | remote administration (explicit opt-in only) |
| `MOCA_EXTERNAL_AI_ENABLED` | `false` | external AI provider (explicit opt-in only) |
| `MOCA_STT_ENDPOINT`, `MOCA_STT_API_KEY`, `MOCA_STT_MODEL` | unset | Whisper-compatible endpoint (server-only) |
| `MOCA_RESEARCH_SALT` | dev fallback | salt for research pseudonyms — **set a real secret in production** |
| `MOCA_RECORDING_RETENTION_DAYS` | per retention lib | audio retention window |

Never put secrets in frontend code; all MoCA env vars are read server-side only.

## Steps

1. `npm install`
2. Configure `.env` (`DATABASE_URL`, `AUTH_SECRET`, admin usernames, `DEV_OTP_CODE` for local dev).
3. `npx prisma db push` (schema sync; this repo's workflow uses push, not migration files)
   then `npx prisma generate`.
4. Seed catalog/demo content as needed (`npm run seed:research -- --with-runs` for research
   demo users; MoCA demo manifest `fa-demo-1.0.0` is seeded by the MoCA seed paths).
5. `npm run build` and start (`npm start`, or PM2 in production — see deployment.md).
6. Verify: `npx tsc --noEmit`, `npm run test:moca`, `npm run test:research`.

## Content import

Admins import an authorized, versioned JSON manifest at `/admin/moca`. The manifest is
validated (domain maxima sum to 30, license consistency) before storage; import alone does
**not** enable clinical mode. Generated/demo assets remain restricted to practice/demo/
interface use. See licensing.md.

## Backup & recovery

Back up the Prisma database file and the private upload directory together (audio + drawings
are referenced from `Upload` rows). Recovery = restore both, run `prisma generate`, restart.
Retention purge (validation page, ADMIN) deletes expired recordings from finalized sessions
without a retention hold, with audit logging; it never deletes scores or transcripts.
