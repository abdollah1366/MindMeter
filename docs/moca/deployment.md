# MoCA Deployment

**Policy: the system never deploys itself.** A human operator performs every production step
manually. This runbook is the approved sequence.

## Production topology (current)

- Server: `root@194.117.64.147`, app directory `/var/www/mindmeter`, branch `main`.
- Process manager: PM2 (`mindmeter`). Database: Prisma/SQLite (`prisma/dev.db` on server).
- Python services (optional): run `services/moca-stt/` (and optionally `services/moca-cv/`)
  under separate processes if STT/CV are wanted; absent services degrade to honest 503s.

## Manual release sequence

1. On the server: `git checkout main && git pull`.
2. Sync schema: `npx prisma db push` (adds `followUpNotes`, validation fields,
   `MocaReportRevision`, `MocaInterpretationDraft`), then `npx prisma generate`.
3. Back up DB + private upload directory **before** push/pull if the deployment is not fresh.
4. Set/confirm env: always set a real `MOCA_RESEARCH_SALT`; keep the three clinical gates
   `false` unless the release checklist (licensing.md) is fully satisfied.
5. Seeds if needed (research demo / MoCA demo content).
6. `npm run build`, then `pm2 restart mindmeter`.
7. Smoke-test as ADMIN: `/speech/moca`, a demo session, review, report views, `/admin/moca`,
   `/speech/moca/metrics`, `/speech/moca/validation`; confirm clinical mode banner state.

## Rollback

`git checkout <previous-commit>`, `npm run build`, `pm2 restart mindmeter`. Schema additions
in Phase 5 are additive (new columns/tables with defaults); rolling back code leaves them
harmless. If DB was pushed forward and old code must run, additive columns do not break it.

## Configuration checklist

- [ ] `MOCA_RESEARCH_SALT` is a strong production secret.
- [ ] STT endpoint/key set only if the local/external provider is intended; external egress
      additionally requires `MOCA_EXTERNAL_AI_ENABLED=true`.
- [ ] `MOCA_REMOTE_ENABLED` stays `false` until validated remote administration is approved.
- [ ] Backups scheduled (DB + private uploads) and restore tested.

## Performance notes

Rule engine and UI are CPU-light; the app runs on CPU-only servers. faster-whisper int8
models run on CPU; a GPU worker is optional for throughput. Image assets use WebP where the
existing asset pipeline allows; clinical response data (strokes/transcripts) is stored
uncompressed JSON for scoring fidelity.
