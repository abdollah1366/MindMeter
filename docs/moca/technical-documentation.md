# MoCA — Final Technical Documentation (Phases 1–5)

Montreal Cognitive Assessment (ارزیابی شناختی مونترال — موکا), slug `moca`, registered under
Verbal Assessments (`/speech`, category `language`). Clinical classification:
**Multidomain Cognitive Screening Assessment** — a screening instrument, never advertised
or wired as a diagnostic tool. All phase docs: `phase-1.md` … `phase-5.md` in this folder.

## Architecture

```
Catalog          SpeechAssessment (DB-seeded from src/data/speech-catalog.ts) — IN_DEVELOPMENT
Content          MocaAssessmentVersion manifest (versioned, licensed) + MocaAssessmentItem + MocaStimulus
Administration   Phase-2 flow screens (welcome→consent→device/mic/speaker→practice→execution)
                 + Phase-3 verbal engine (instruction player, recorder, deterministic controller)
                 + Phase-4 AI pipeline (features → rubric suggestions → specialist review)
Scoring          Phase-1 engine (computeMocaResult): domain validation, missing≠0, cue separation,
                 education correction, 30 cap — the ONLY standard-score path
AI layer         src/lib/moca/ai/* rule engine; standardScore typed null; biomarkers separate
Workflow         Panel create → administer → review (Phase 4) → finalize → report/longitudinal
Data             MocaSession + responses/domain scores/final result/recordings/drawings/
                 evaluations/review logs; validation + usability tables; files via Upload
```

Key invariants (all unit-tested): missing responses are never scored 0; AI suggestions never
modify standard scores; finalization requires specialist-approved scores and the
`PENDING_SPECIALIST_REVIEW → FINALIZED` transition; clinical mode requires all release flags;
demo content carries no real stimuli at any phase.

## Installation

```bash
npm install
cp .env.example .env   # DATABASE_URL_AUTH_SECRET etc. (existing project env)
npx prisma db push     # creates/updates all tables incl. Moca* (additive, SQLite)
npx prisma generate
npm run seed:moca      # demo content version fa-demo-1.0.0 + 29 items + empty stimuli
npm run db:seed        # optional full seed; speech catalog incl. moca row comes from seedSpeech
npm run dev            # http://localhost:3000  (/speech/moca, /panel/moca, /moca/history)
npm run test:moca      # 82 tests
npm run build
```

## Database migrations

The project uses `prisma db push` (no migration files). Phase 1 added the 11 `Moca*` tables;
Phase 5 added `MocaValidationRecord`, `MocaUsabilityResponse`, and `MocaSession.retentionHold`.
Every step is additive. Rollback = restore the pre-deploy `dev.db` backup (taken in the
Phase-1/2 runbooks) and redeploy the previous commit.

## API documentation

| Endpoint | Auth | Purpose |
|---|---|---|
| `POST /api/moca/recordings` (multipart: file, sessionId, itemKey, durationMs) | session access + consent GRANTED | store verbal recording → `{ recordingId, uploadId, mime }` |
| `GET /api/files/[id]` | kind-based (existing) + MoCA session check for `MOCA_AUDIO`/`MOCA_DRAWING` | serve clinical media, audited for non-owners |
| `GET /api/moca/export?kind=summary\|items\|biomarkers&format=csv\|xlsx` | **admin only**, flag-gated, audited | de-identified research export (salted pseudonyms; no transcripts/media) |

Server actions: session create/revoke/retention (`src/server/moca-sessions.ts`), AI
evaluate/review/finalize (`src/server/moca-ai.ts`), validation records/usability/purge
(`src/server/moca-validation.ts`). Audit labels `moca.*` are registered in `src/lib/audit.ts`.

## AI model configuration

There is no trained model. `AI_MODEL_VERSION = moca-rule-engine-0.1.0` is a deterministic
feature+rubric engine (`src/lib/moca/ai/`). Suggestions exist only where the versioned rubric
(`DEMO_MOKA_RUBRIC`, `fa-demo-rubric-0.1.0`) declares targets/thresholds; everything else
returns `null` with evidence. STT providers are server-env configured only:
`MOCA_STT_PROVIDER=local-whisper|external`, `MOCA_WHISPER_ENDPOINT`,
`MOCA_STT_ENDPOINT`, `MOCA_STT_API_KEY`, `MOCA_STT_MODEL` (default: nothing is sent anywhere).
Release flags: `MOCA_CLINICAL_CONTENT_AUTHORIZED`, `MOCA_CLINICAL_VALIDATION_COMPLETE`,
`MOCA_SECURITY_REVIEW_COMPLETE` (all default off), kill switches
`MOCA_AI_SCORING_ENABLED`, `MOCA_RESEARCH_EXPORT_ENABLED`, `MOCA_PDF_REPORT_ENABLED`,
`MOCA_RESEARCH_SALT`, `MOCA_RETENTION_DAYS` (default 365).

## Asset management

`public/moca-assets/{clinical,demo,practice,interface}/` (Phase 2). Manifest contract per
asset: stimulusId, version, path (must live in its area dir), dimensions, license status,
clinical approval, SHA-256 content hash, `generated` flag. Generated assets can never be
clinically approved; demo assets can never enter the clinical area; unapproved clinical
assets are refused by the renderer. Authorized import = upsert a new
`MocaAssessmentVersion` (manifest + scoring JSON, `AUTHORIZED`, license reference) and set
`isActive`; serve clinical files through authenticated `Upload` storage in production
(the public dir is a placeholder convention — see phase-2.md security note).

## Clinical limitations

Screening instrument only; not diagnostic. Demo content has no clinical validity.
Rule-based AI suggestions are unvalidated decision support (phase-4.md §8 lists error sources
and the validation study required: authorized rubric import, expert-scored Persian corpus,
per-item agreement measurement, ethics/IRCT approval). Education correction and the fluency
threshold are config values pending confirmation against the authorized Persian version.
STT/drawing features inherit recording-condition errors; technical failures are flagged for
specialist review and never scored as impairment.

## Testing results (final)

- `npm run test:moca` — **82/82** (Phases 1–5: scoring, state machine, licensing, access,
  assets, drawing, flow, normalization, audio quality, instruction policy, controller,
  STT quality, drawing/speech features, matching, JSON shape, aggregation/finalization,
  feature flags, longitudinal flags, ICC/Bland–Altman/classification/ROC/SUS, retention,
  de-identified export + formula-injection escaping)
- `npm run test:research` — 26/26 (no regressions) · `tsc --noEmit` clean · `npm run build` OK
- Browser E2E across phases: demo flow (all 8 steps), verbal engine with normalization
  preview, secure recording upload/download (200s), specialist review loop
  (evaluate→approve→correct→finalize = raw 29/+1→30), panel session creation, patient
  history/longitudinal/report, IDOR 404s, validation statistics page, CSV/XLSX export headers

## Deployment instructions

```bash
# on the production server, after explicit approval (never automatic):
cd /var/www/mindmeter
cp prisma/dev.db prisma/dev.db.backup-$(date +%Y%m%d-%H%M)
git pull --ff-only
npm install
npx prisma db push
npx prisma generate
npm run seed:moca                 # idempotent demo version (skip if already seeded)
# speech catalog rows (incl. moca) if not present:
npx tsx -e "import {PrismaClient} from '@prisma/client'; import {seedSpeech} from './prisma/seed-speech'; (async()=>{const db=new PrismaClient(); await seedSpeech(db); await db.\$disconnect();})()"
npm run build
pm2 restart mindmeter --update-env
```

Verify: `/speech` shows the MoCA card (در حال توسعه), `/speech/moca` shows clinical modes
disabled with missing-requirement reasons, `/panel/moca` works for approved clinicians.
Clinical mode remains off until the three `MOCA_CLINICAL_*` env flags are deliberately set
after license import, validation study completion, and security sign-off.
