# Server Deployment Architecture (Phase 8, non-clinical beta)

Topology (existing MindMeter pattern, extended — nothing deployed by this repo automatically):

```
Internet ──> Reverse proxy (nginx, TLS) ──> Next.js (127.0.0.1:3100, PM2 "mindmeter")
                                             ├─ SQLite (prisma/dev.db) + uploads/ (private)
                                             ├─ STT  (127.0.0.1:8791, PM2 "mindmeter-moca-stt")
                                             └─ CV   (127.0.0.1:8792, PM2 "mindmeter-moca-cv")
```
AI ports are localhost-only. Optional shared token: set `MOCA_SERVICE_TOKEN` in both Node
and Python envs (header `x-moca-service-token`); unset = localhost bind is the boundary.

## Startup (PM2)

`ecosystem.config.js` defines all three processes with beta-safe flags (clinical/remote/
external all false, secondary STT model empty). STT install: `services/moca-stt/install.sh`
(or `.ps1`); CV: `pip install -r services/moca-cv/requirements.txt`.
First STT start downloads/loads `small` (~460 MB cache) — allow ≥60 s before judging
readiness; poll `./scripts/health-check.sh`.

## Reverse proxy sketch (nginx)

```nginx
server {
  listen 443 ssl;
  server_name mindmetr.ir;
  # TLS per existing site setup...
  location / {
    proxy_pass http://127.0.0.1:3100;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_to;
    client_max_body_size 30m;   # recordings route cap
  }
  # Never proxy /8791 or /8792 publicly.
}
```

## Resource profiles (measured basis — see load-test-results.md)

| Profile | Shape | STT expectation |
|---|---|---|
| A | 2 vCPU / 4 GB | small int8 fits (~486 MB loaded, ≤680 MB peak measured); throughput ~0.4 short jobs/s/worker — viable for small beta, verify on host |
| B | 4 vCPU / 8 GB | comfortable beta; consider 2 STT workers |
| C | 8 vCPU / 16 GB | multiple STT workers (one model copy each) |
| D | GPU | optional; not measured here — re-benchmark before adopting |

Untested profiles are estimates from the dev-host measurements, labelled as such.

## Backup / restore / rollback

- Backup: stop writes or snapshot the SQLite file, then copy `prisma/dev.db` + `uploads/`
  (audio + any authorized media) together; verify with `PRAGMA integrity_check`.
- Restore: replace both, `npx prisma generate`, restart PM2 apps, run health-check script.
- Rollback (code): `git checkout <prev>` → build → `pm2 restart mindmeter` (+ services).
  Phase-8 schema impact: none (no Prisma changes this phase).

## SQLite → PostgreSQL plan (triggered by measurement, not done now)

Measured: 20 concurrent upserts in 116 ms, 0 lock errors on a copy — adequate for beta.
Move when: sustained concurrent writers produce lock errors, or multi-instance workers are
needed. Plan: `prisma migrate` to Postgres (schema is provider-portable except sqlite file
paths), dump/restore data, keep `upload` file storage as-is, re-run full suites + E2E.
Do not migrate production automatically; keep patient data intact via verified backup first.
