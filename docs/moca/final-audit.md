# MoCA Final Audit — Phase 6 (Independent Verification, Bug Fixing, Beta Prep)

Method: independent source inspection (no trust in prior reports) + executed tests +
live production-build browser verification on localhost. Statuses use
PASS / FAIL / PARTIAL / BLOCKED / NOT_TESTED. This file supersedes the Phase-5 audit.

## 1. Code audit findings & dispositions

| # | Finding | Status after Phase 6 |
|---|---|---|
| C1 | **No execution→persistence path** (UI discarded all responses/drawings; sessions created then sent to review) | **FIXED** — `/speech/moca/run/[sessionId]` + `saveMocaExecutionResultsAction`; live-verified (27 responses, 3 drawings, COMPLETED) |
| C2 | Session never reached PENDING_SPECIALIST_REVIEW; finalize unreachable | **FIXED** — evaluate action transitions COMPLETED→AI_PROCESSING→PENDING_SPECIALIST_REVIEW (DB-verified) |
| C3 | Broken redirects to nonexistent `/speech/moca/report?...` (4 sites) | **FIXED** → `/speech/moca/review?...` |
| C4 | Metrics page cross-clinician leak (`?session=` unscoped) | **FIXED** — specialist scoped to own sessions |
| C5 | Patient-owner saw specialist report by default | **FIXED** — redirected to patient view |
| C6 | Flags `aiScoringEnabled`/`demoEnabled` unenforced | **FIXED** (evaluate gate; demo pages login+flag). `remote/research/pdf` still display-only — PARTIAL, documented |
| C7 | Purge/retention/interpretation silent-failure & data-wipe paths | **FIXED** (honest counts, corrupt-draft refusal, deviation preservation, JSON error surfacing) |
| C8 | STT job pre-try failures swallowed (stuck PROCESSING) | **FIXED** — audio-read failure marks FAILED |
| C9 | Drawing capture dims hardcoded 1000×1000/0; corrupt strokes → empty drawing | **FIXED** — dims from points; corrupt → technical failure |
| C10 | Health endpoint overstated STT readiness | **FIXED** — effective-provider logic + live probe |
| C11 | Research salt public fallback in production | **FIXED** — fail-closed (503/notFound) when `NODE_ENV=production` without salt |
| C12 | Items export hardcoded `qualityFlags: []` | **FIXED** — from latest evaluation rationale |
| C13 | AudioContext leaks (recorder, mic check); dead no-op effect | **FIXED** |
| C14 | CV image path `param2=80` missed complete clocks | **FIXED** — param2=50 + regression test (6 pass/1 skip) |
| C15 | Python services: unbounded uploads, raw 500s, dishonest numpy flag | **FIXED** — 25 MB cap, suffix allowlist, structured 422, base64 cap, honest flags |
| C16 | Production AI uses DEMO rubric; drawing analyzers always `suggestedScore:null` | **PARTIAL by design** — demo content only; suggestions honestly null; authorized rubric BLOCKED on licensing |
| C17 | Specialist monitor page is a hardcoded demo snapshot | **PARTIAL** — labelled demo; real execution lives at run page; monitor wiring NOT_IMPLEMENTED |
| C18 | `services/moca-cv` orphaned (zero src references; TS duplicates Kasa fit) | **PARTIAL** — kept as optional standalone service with tests; not wired into app |
| C19 | Anonymous demo/verbal/ai-demo routes | **FIXED** — login + demoEnabled gate |
| C20 | Unused imports/flash messages dropped/dead `void` vars/duplicated helpers | **PARTIAL** — report banners wired, dead imports/vars removed in touched files; cosmetic duplication remains (low risk) |
| C21 | No TODO/FIXME markers; no unresolved imports; `tsc` clean | **PASS** |
| C22 | UI never auto-invokes transcription (API exists; specialist-triggered) | **PARTIAL** |

## 2. Category & integration (§2 of brief)

| Check | Status | Evidence |
|---|---|---|
| Catalog slug `moca`, category `language` (آزمون‌های گفتاری), `IN_DEVELOPMENT` | PASS | `src/data/speech-catalog.ts:469`, seeded generically |
| Intro page + RTL + cover asset renders | PASS | live browser screenshot + console clean |
| Specialist assignment (panel create → run page) | PASS (fixed redirect) | `moca-sessions.ts` create → `/run/[id]` |
| Patient access / own history | PASS | ownership predicates + tests |
| Report generation (3 views) | PASS | Phase-5 live verification retained |

## 3. Standard scoring (§3)

PASS structurally: 5/3/**0**/6/3/2/5/6 = 30 (`types.ts:19-41`), registration out-of-band at
0; config sum enforced; missing≠incorrect; totals separated & capped; education +1 ≤12y
default (versioned configs may vary within validated bounds — INFO). Clinical correctness
against the authorized Persian protocol: **BLOCKED** — no licensed content exists to compare;
nothing invented.

## 4–5. Assets

Images: **PASS inventory** (docs/moca/required-image-assets.md) — 2 real SVGs exist, 1 guard
fixture correctly absent, 29 demo stimuli path-null by design; owner prompts supplied.
Practice-SVG background metadata corrected to match file. Audio: **PASS inventory**
(required-audio-assets.md) — 25 runtime-TTS demo clips, 0 files; prerecorded clinical set
BLOCKED on authorized scripts (none invented). Headless TTS absence observed live
(playback-failed → text fallback + technical flag) — behavior correct.

## 6. Speech recognition (real test)

| Case | Result |
|---|---|
| Service health without faster-whisper | modelLoaded=false (honest) |
| Silence WAV / invalid bytes via HTTP | 503 model-not-loaded, ~5 ms |
| Clear/slow/fast/noisy Persian speech, WER, failure rate, CPU/RAM | **NOT_TESTED / BLOCKED** — faster-whisper + weights + authorized samples unavailable; no values fabricated |

## 7. Computer vision (real test)

Complete clock image → 1 candidate (after param2 fix); incomplete → 0 (image path),
stroke path completeness 0.583 for half circle, full circle 1.0; blank → 0; few/empty
strokes → honest null. Times 4–31 ms. Mouse-equivalent synthetic pointer events used;
touch/stylus NOT_TESTED (no such hardware in env). No clinical accuracy claimed.

## 8. Scenario simulation A–H

Automated tests (new Phase-6 describe block) + one full live browser run:
A complete ✓ (29+1 capped 30) · B incorrect (low scores, no severity labels) ✓ ·
C missing (null totals) ✓ · D interruption (specialist-review flag) ✓ ·
E mic silence (technical flags, never scored) ✓ · F specialist correction reason-required ✓ ·
G uncertain AI (standardScore always null; forged suggestion rejected) ✓ ·
H unauthorized clinical (flags off, demo promotion denied) ✓ ·
plus live E2E: full 29-item run → persisted → AI evaluate → PENDING_SPECIALIST_REVIEW.

## 9. Browser/responsive

Desktop Chromium (in-app): intro, run flow (all 29 items), review, report, metrics, admin,
validation — **PASS**, zero console errors on checked pages. Tablet/mobile/Safari/Firefox/
real microphone & TTS voices: **NOT_TESTED** (no viewport emulation/devices in this
environment; denied-mic and TTS-failure fallbacks verified instead — do not read as device
certification). Screenshots captured during this audit (intro cover, admin login gate,
completion landscape) via the in-app browser.

## 10. Specialist panel

PASS with fixes: selection/assignment, AI status, audio playback, drawing replay,
evidence, reason-required modification, approval gates (AI cannot bypass specialist;
standard scores only from approved), audit logs, report generation, longitudinal views.
Monitor page remains demo-only (C17).

## 11. Security

See security-audit.md. Fixed: stale-specialist access (F1), metrics leak (C4), patient
specialist-report exposure (C5), health overstatement (F2), salt fallback (C11),
corruption-swallowing (F7). Residual MEDIUM: upload pre-parse buffering (authenticated,
consent-gated). Live probes: export unauth → 401; admin unauth → login; health flags honest.
Prompt injection: N/A (no LLM anywhere).

## 12. Resources

See benchmark-results.md (measured): prod server idle RSS 143–154 MB; health 20–29 ms;
CV 4–31 ms/request; STT unavailable-path 503 ~5 ms; test suites ~1 s. GPU not required.
Concurrency NOT_TESTED.

## 13. Database & backup

PASS on a **copy** of the dev DB: `prisma db push` in sync, `foreign_key_check` clean,
`integrity_check` ok, all 15 Moca* tables present. Unique(sessionId,itemKey) prevents
duplicate responses (upsert used by save action). Report revisions immutable/versioned.
Backup/restore = manual DB+uploads procedure (deployment.md); restore drill NOT_TESTED on
production-like data.

## 14. Beta configuration

PASS: `.env.example` completed (demo/research on; clinical/remote/external off);
`GET /api/moca/health` added with honest STT probe; beta-release-checklist.md created;
rollback = additive-schema-safe git revert + rebuild. Research mode note: enable only with
ethics safeguards (checklist §1).

## 15. Test results (this audit, final run)

- `npm run test:moca` — **132/132 pass** (incl. 7 new A–H scenarios + stale-specialist)
- `npm run test:research` — 26/26 pass
- `npx tsc --noEmit` — clean · `npm run build` — pass
- Python STT 4/4 · Python CV 6 pass + 1 skip (run per-service; combined run has a
  pre-existing `app` module-name collision in the harness)
- Live E2E: full run persisted (27 responses/3 drawings) → AI → PENDING_SPECIALIST_REVIEW

## 16. Beta verdict

**Beta-ready for controlled non-clinical demo/research pilot. NOT clinically ready.**
Blockers unchanged: licensed Persian content, validation study, security sign-off,
live-STT verification, real-device matrix. No production deployment performed;
clinical mode remains off by construction.
