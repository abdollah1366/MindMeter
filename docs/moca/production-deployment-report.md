# MoCA Beta Production Deployment Report (Phase 15)

Deployment date (attempt): 2026-12-16
Status: **NOT DEPLOYED — blocked at server access. Source code is committed and pushed;
production steps are prepared but were not executed.**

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

## Deployment blocker (exact)

```
ssh -o BatchMode=yes root@194.117.64.147
→ Permission denied (publickey,password)
```

This workstation has no SSH key/password for the production host and no deployment agent
is configured, so steps 2 (backup), 4 (asset transfer), 5 (service install), 6 (beta
publish on the live host), 7 (production smoke tests) and 8 (server monitoring) **could not
be executed**. No production claim is made. Nothing was changed on the server.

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

## Asset/service verification status

- Public interface WebPs (7) + guidance MP3s (7): tracked in Git, will deploy with the pull.
- Experimental stimuli: only inside `dist/moca-private-assets.zip` (private storage) —
  requires the manual transfer in step 4; never in Git.
- Reference PDF: private only, excluded from the package by design.
- STT/CV on production: **NOT INSTALLED/VERIFIED** (blocked above). Local evidence stands
  (Phase 7–13 benchmarks), but no production CPU/RAM numbers exist yet — do not quote
  dev-host numbers (Node ~150 MB, Whisper ≤680 MB) as production measurements.

## Remaining limitations (unchanged)

Clinical mode BLOCKED (licensing, human validation, ethics, device matrix, security
sign-off). Beta = synthetic demo/research only. See remaining-blockers.md.
