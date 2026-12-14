# MoCA Beta Release Checklist (non-clinical) — Phase 6

Goal: controlled **demo/research beta only**. Clinical mode, remote administration and
external AI stay OFF. Nothing here deploys automatically — a human operator runs the steps.

## 1. Environment configuration (`.env`)

Copy `.env.example` (MoCA section lines 74+) and set:

- [ ] `MOCA_DEMO_ENABLED="true"`, `MOCA_RESEARCH_ENABLED="true"` (research mode only with
      ethics/permission safeguards in place)
- [ ] `MOCA_CLINICAL_CONTENT_AUTHORIZED="false"`, `MOCA_CLINICAL_VALIDATION_COMPLETE="false"`,
      `MOCA_SECURITY_REVIEW_COMPLETE="false"` → `clinicalModeEnabled=false` (verified live
      via `/api/moca/health`)
- [ ] `MOCA_REMOTE_ENABLED="false"`, `MOCA_EXTERNAL_AI_ENABLED="false"`
- [ ] `MOCA_AI_SCORING_ENABLED`, `MOCA_RESEARCH_EXPORT_ENABLED`, `MOCA_PDF_REPORT_ENABLED`
      per beta policy (default `"true"`)
- [ ] `MOCA_RESEARCH_SALT` = strong random secret (never empty in production)
- [ ] STT (optional): `MOCA_WHISPER_ENDPOINT` to the local service, or leave unset;
      external STT additionally requires `MOCA_EXTERNAL_AI_ENABLED="true"` + server key —
      **do not enable for beta unless a DPA is in place**
- [ ] `MOCA_RETENTION_DAYS` per study protocol

## 2. Install & build (see installation.md / deployment.md)

- [ ] `npm install`
- [ ] Back up production DB + private uploads **before** schema sync
- [ ] `npx prisma db push` + `npx prisma generate` (additive MoCA columns/tables)
- [ ] `npm run build`; restart under PM2 (`pm2 restart mindmeter`)
- [ ] Optional Python services: `pip install -r services/moca-stt/requirements.txt`
      (+ download weights), same for `moca-cv`; verify `/health` on 8791/8792 first

## 3. Health checks & smoke tests

- [ ] `GET /api/moca/health` → 200, `database:"ok"`, `clinicalModeEnabled:false`,
      `remoteEnabled:false`, `externalAiEnabled:false`; `sttService` honest
      (`reachable` only if the local service actually answers)
- [ ] Unauthenticated `GET /api/moca/export?...` → 401
- [ ] Unauthenticated `/admin/moca` → login page
- [ ] Demo flow: intro → device checks (mic-denied fallback) → a demo session → review →
      finalize → report views → print/PDF
- [ ] `npm run test:moca` (125) + `npm run test:research` (26) green on the release commit

## 4. Error monitoring

- [ ] Watch: `/api/moca/health` status, PM2 logs, audit log table (`moca.export`,
      `moca.report.revision`, purge actions), STT 503 rate in transcription statuses
- [ ] No external error SaaS is wired for MoCA; rely on server logs + audit table for beta

## 5. Rollback

- [ ] `git checkout <previous-tag/commit>` → `npm run build` → `pm2 restart mindmeter`
- [ ] Schema changes are additive (new columns/tables with defaults); old code tolerates
      them — no destructive down-migration needed

## 6. Explicit non-goals for beta

- No clinical scoring/diagnosis; demo content only (`fa-demo-1.0.0`, no real stimuli)
- No remote administration; no external AI egress by default
- No production deployment by automation; no auto-enabling of clinical flags

## 7. Gates before any clinical release (all three + human decision)

1. Licensed Persian content imported (`AUTHORIZED`, license reference recorded)
2. Validation study completed and recorded → then set `MOCA_CLINICAL_VALIDATION_COMPLETE="true"`
3. Security/privacy sign-off recorded → `MOCA_SECURITY_REVIEW_COMPLETE="true"`
4. Only then `MOCA_CLINICAL_CONTENT_AUTHORIZED="true"` — by named human approval, never in code.
