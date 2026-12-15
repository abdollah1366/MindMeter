# Security Testing Report (Phase 12)

Scope: MoCA web/API surface on the local production build. No independent certification claimed.

| Check | Result | Evidence |
|---|---|---|
| Unauthenticated export | PASS | 401 (Phase 6 probe, unchanged code path) |
| Unauthenticated admin | PASS | login redirect (Phase 10/11 probes) |
| Cross-patient report access | PASS | patient-view owner-only; specialist view redirected for patient-owner (Phase 10 fix, regression-tested) |
| Revoked specialist | PASS | resolveMocaActor live APPROVED check (Phase 6) |
| Stimulus access without session | PASS | 404 (live probe Phase 12); with session 200; admin preview gated |
| Answer leakage via stimulus URLs | PASS | opaque tokens (s1/s2/s3/cube1…); generic alt text; no names in DOM |
| SVG injection | PASS | sanitizeSvg strips script/handlers/external refs (unit-tested); supplied cube SVG is clean |
| Upload validation | PASS | magic-byte sniffing, size caps (25 MB audio / 10 MB admin images) |
| Path traversal | PASS | registered filenames only; traversal patterns rejected in manifest validation tests |
| Session-scoped files (audio/drawings) | PASS | /api/files authorization unchanged (Phase 6) |
| Reference PDF exposure | PASS | stored only under uploads/moca-authorized/ (gitignored, never public/) |
| Package hygiene | PASS | deployment zip excludes patient recordings by construction; verify OK |
| CSRF/XSS/SQLi posture | PASS (code-verified) | Prisma parameterization, React escaping, same-origin actions |
| Service ports | PASS | STT/CV bind 127.0.0.1; optional shared token supported both sides |

Residual risks (unchanged, documented): upload pre-parse buffering (authenticated,
consent-gated; Phase 6 F3), session-existence redirect oracle (LOW), review-list titles
for stale specialists (LOW). No critical/high defects open.
