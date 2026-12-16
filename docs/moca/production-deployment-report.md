# MoCA Beta Production Deployment Report (Phase 15)

Deployment date: 2026-12-16
Status: **DEPLOYED AND VERIFIED on production** (executed by the operator with the runbook
below; first report version recorded the pre-access blocker, this revision records the
completed deployment). Beta only — clinical mode remains OFF.

## Git

| Item | Value |
|---|---|
| Remote | https://github.com/abdollah1366/MindMeter.git (`main`) |
| Pushed commits this phase | `6b3948b` (Phase 13), `92a7a1c` (beta notice/title) — range `008e734..92a7a1c` pushed successfully via HTTPS |
| Working tree | clean except Python `__pycache__` (ignored clutter, never committed) |
| Sensitive-file audit | `git ls-files` contains no `Moca/` originals, no `uploads/`, no reference PDF, no bench fixtures; `dist/` and `uploads/` are gitignored; owner originals (`/Moca/` anchored ignore) stay local |

## Pre-deployment verification (executed)

| Check | Result |
|---|---|
| `npm run test:moca` | 157/157 pass |
| `npm run test:research` | 26/26 pass |
| Python STT | 7 passed, 1 skipped |
| Python CV | 6 passed, 1 skipped |
| `npx tsc --noEmit` | clean |
| Production build | pass (Phase 13) |
| Asset check | 21 AVAILABLE / 25 UNAUTHORIZED (clinical identifiers, by design) |
| Private package | rebuilt + `VERIFY OK` (12 files, hashes match) |

No critical test failures → deployment was cleared to proceed to the server step.

## Deployment blocker (resolved during execution)

Initial automated SSH from the dev workstation failed (`Permission denied
(publickey,password)`); the operator then performed the runbook interactively over SSH
with password auth. All steps below were executed on the server and verified.

## Executed steps (actual)

1. Backup: `/root/backups/moca-beta/` — `dev.db.bak`, `dev.db.pre-push.bak`,
   `uploads.tar.gz`, `env.bak`, `commit-before.txt` = `eb139f7…`.
2. `git pull --ff-only` eb139f7→87abe61 (local `package-lock.json` change stashed first).
3. `npx prisma db push` (in sync, additive) + `npm run seed:moca` (demo version seeded).
4. Env appended: demo/research on; clinical gates false; remote/external false;
   `MOCA_STT_MAX_CONCURRENT=1`; random `MOCA_RESEARCH_SALT` generated on the server.
5. Private assets: zip verify OK → restored to `uploads/moca-experimental/`;
   `npm run moca:assets:check` → **22 AVAILABLE / 0 missing non-clinical / 25 UNAUTHORIZED**.
6. `npm run build` + `pm2 restart mindmeter` (online, ~226 MB).
7. STT: `python3-pip` installed; `pip install --ignore-installed --break-system-packages`
   (Debian `typing_extensions` uninstall conflict bypassed); model `small` downloaded and
   loaded (`MODEL READY`). CV deps installed the same way.
8. PM2: `mindmeter-moca-stt` (~627 MB) + `mindmeter-moca-cv` (~90 MB) online;
   `pm2 save` done. `/ready` returns inferenceReady:true; ports LISTEN on 127.0.0.1 only.
9. Catalog gap found by smoke test (`/speech/moca` 404): seeded speech catalog once
   (`✓ 24 speech assessments seeded (1 new)`) → `moca` IN_DEVELOPMENT published:true → HTTP 200.
10. External browser verification: beta title + Persian beta notice present, cover loads
    (1200×800), zero console errors; screenshot `docs/moca/screenshots/phase-15-prod-intro.png`.

## Prepared production runbook (execute once SSH access exists)

1. **Backup:** snapshot `prisma/dev.db` + `uploads/` + current commit hash on the server;
   verify `PRAGMA integrity_check`.
2. **Pull:** `git checkout main && git pull` (to `92a7a1c` or later).
3. **Schema:** `npx prisma db push` (additive MoCA Phase-9 columns/tables; no destructive changes).
4. **Assets:** unpack `dist/moca-private-assets.zip` (built locally, hashes verified) into the
   app tree (`uploads/moca-experimental/`, public interface WebPs/MP3s are already tracked in Git);
   run `npm run moca:assets:check` on the server.
5. **Services:** `python3 services/moca-stt/install.sh small` (first load downloads weights;
   allow ≥60 s), CV via its requirements; start with `ecosystem.config.js` under PM2
   (ports bound to 127.0.0.1; nginx proxies only the Next app). Set a random
   `MOCA_SERVICE_TOKEN` and a production `MOCA_RESEARCH_SALT` in the server env.
6. **Flags (beta):** `MOCA_DEMO_ENABLED=true`, `MOCA_RESEARCH_ENABLED=true` (only with study
   governance), `MOCA_CLINICAL_*=false`, `MOCA_REMOTE_ENABLED=false`,
   `MOCA_EXTERNAL_AI_ENABLED=false`, `MOCA_STT_SECONDARY_MODEL=` (empty).
7. **Verify:** `./scripts/health-check.sh https://mindmetr.ir` + browser smoke test with
   synthetic accounts (login, category, intro + beta notice, images, MP3 playback,
   recording with mic denied→fallback and with a real mic, trail/cube/clock, STT transcript,
   CV evidence, review, report, mobile viewport, unauthorized-access probes).
8. **Rollback:** `git checkout <previous> && npm run build && pm2 restart mindmeter`
   (schema changes are additive; restore DB/uploads from the step-1 backup if needed).

## Feature flags at push time (code defaults; server env not yet applied)

Enabled by default in code: demo, research module surface, AI scoring (rule engine),
research export (ADMIN), PDF. Disabled by default: clinical mode (3 env gates),
remote administration, external AI. The landing page now carries the required Persian
beta notice and «MoCA Beta» title (commit `92a7a1c`) — visible after the server pulls.

## Asset/service verification status (production, measured)

- Public interface WebPs (7) + guidance MP3s (7): deployed with the pull; HTTP 200 externally.
- Experimental stimuli: restored from the verified zip into `uploads/moca-experimental/`;
  served only via the session-authorized route; unauthenticated probe → 404.
- Reference PDF: NOT transferred (stays only in the operator's private storage).
- STT: online, `modelLoaded/inferenceReady: true`, ~627 MB RSS. CV: online, ~90 MB RSS.
- Web app (mindmeter): ~226 MB RSS. Host: 1.9 GiB RAM total (available ~861 MiB after
  services), swap 2 GiB, disk 38 GB (24–25% used). **Production sizing note:** the host is
  small; concurrency stays capped at 1 STT job — monitor RAM before raising anything.

## Remaining limitations (unchanged)

Clinical mode BLOCKED (licensing, human validation, ethics, device matrix, security
sign-off). Beta = synthetic demo/research only. See remaining-blockers.md.
Production host RAM is tight (1.9 GiB): keep `MOCA_STT_MAX_CONCURRENT=1` and watch
`free -h` / PM2 memory after real usage; consider a RAM upgrade before any wider beta.
