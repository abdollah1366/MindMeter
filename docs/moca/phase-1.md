# MoCA — Phase 1 Architecture

**Assessment:** Montreal Cognitive Assessment (ارزیابی شناختی مونترال — موکا) · slug `moca`
**Clinical classification:** Multidomain Cognitive Screening Assessment
**Category:** Verbal Assessments (`/speech`, category `language` — «ارزیابی زبان و ارتباط»)
**Phase 1 scope:** core architecture + standard scoring framework only. No test administration UI,
no real stimuli, no AI calls, no automatic diagnosis.

> MoCA is a copyrighted instrument. This codebase contains **no test items** (no words, drawings,
> sentences, or official instructions). The demo content is an empty skeleton (item keys + domain
> maxima + administration order) explicitly marked non-clinical. Authorized Persian content is
> imported later through the versioned manifest contract below.

## 1. Repository analysis (existing patterns reused)

| Concern | Existing implementation | Phase-1 reuse |
|---|---|---|
| Framework | Next.js 16 (App Router, Turbopack), React 19, Tailwind 4, RTL fa-IR | Same; no new framework |
| Database | Prisma 6 + SQLite (`prisma/schema.prisma`), `db push` workflow (no migration folder) | New `Moca*` models appended; `prisma db push` |
| Auth | Custom JWT session cookie (`src/lib/auth/session.ts`), roles `PATIENT/PSYCHOLOGIST/PHYSICIAN/ADMIN`, `requireUser/requireClinician/requireAdmin` | Access predicates mirror these roles |
| Assessment engines | (a) questionnaire tests → `TestResult`; (b) clinician runs → `ClinicianTestRun`; (c) speech catalog → `SpeechCategory/SpeechAssessment` (DB-seeded from `src/data/speech-catalog.ts`, per-slug pages under `/app/speech/*`) | Registration via (c); runtime sessions use dedicated MoCA tables (see §4) |
| Panels | Patient (`/my-results`, `/panel`), specialist (`/panel/*`, subscription-gated), admin (`/admin`) | Phase-2 entry points documented in §8 |
| Files | `Upload` model + `/api/files/[id]` kind-based authorization + `readUploadFile` | Audio/drawing records reference `Upload` rows |
| Audit | `audit()` helper + `AUDIT_LABEL` (`src/lib/audit.ts`) | New `moca.*` labels registered |
| Tests | `node --test` via tsx (`scripts/test-*.ts`, `npm run test:*`) | `scripts/test-moca.ts` (`npm run test:moca`) |

Speech catalog behavior that shapes registration: cards link to their page only when
`status = AVAILABLE` and `implementationPath` is set (`isSpeechAssessmentAvailable`).
MoCA is therefore registered with `status = IN_DEVELOPMENT` (honest state: registered, visible in
the category, not yet clinically runnable) and its landing page accepts `IN_DEVELOPMENT | AVAILABLE`.
Flipping to `AVAILABLE` is a Phase-2 step gated on licensing (§6).

## 2. Assessment registration

| Field | Value |
|---|---|
| slug | `moca` |
| title (fa) | ارزیابی شناختی مونترال (موکا) |
| title (en) | Montreal Cognitive Assessment (MoCA) |
| category | `language` («ارزیابی زبان و ارتباط») under `/speech` (آزمون‌های گفتاری) |
| assessmentType | `SCREENING_TOOL` |
| status | `IN_DEVELOPMENT` (Phase 1) |
| implementationKey / Path | `moca` / `/speech/moca` |
| requiresRightsReview | `true` (+ rights note in catalog) |
| max raw score | 30 |
| estimated duration | 10–15 min (per authorized protocol; not enforced in Phase 1) |
| execution modes | `SPECIALIST`, `AI_SUPERVISED`, `RESEARCH_DEMO` (gated, §6) |

Registration lives in the seed source `src/data/speech-catalog.ts` and is applied to the DB by the
existing speech seed (`prisma/seed-speech.ts`, idempotent upserts). Runtime MoCA content versions
are separate rows (`MocaAssessmentVersion`) so licensing can evolve without touching the catalog.

## 3. Standard domain structure (30 points)

Administration order and maxima (standard framework; version-configurable, §5):

| # | Domain | Key | Max |
|---|---|---|---:|
| A | Visuospatial / Executive | `visuospatialExecutive` | 5 |
| B | Naming | `naming` | 3 |
| C | Immediate Memory Registration | `registration` | **0** (learning trials stored separately, never scored) |
| D | Attention | `attention` | 6 |
| E | Language | `language` | 3 |
| F | Abstraction | `abstraction` | 2 |
| G | Delayed Recall | `delayedRecall` | 5 |
| H | Orientation | `orientation` | 6 |
| | **Total raw score** | | **30** |

The demo manifest contains 29 item keys in administration order (incl. 3 registration trials with
`maxScore = 0` and 3 drawing items). Item keys are structural identifiers only; every demo item has
`stimulusRef = null`.

## 4. Database architecture

Existing equivalents were reused instead of duplicated: people are `User` rows, files are `Upload`
rows, catalog registration stays in `SpeechAssessment`. Runtime data gets dedicated tables because
the generic `SpeechResult.data` JSON blob cannot express item-level responses, missing-vs-incorrect
semantics, domain scores, AI suggestions with specialist approval, or review logs.

| Requested entity | Prisma model | Notes |
|---|---|---|
| assessment_versions | `MocaAssessmentVersion` | `contentVersion` unique; license fields; `manifestJson` + `scoringJson`; `isActive` |
| assessment_sessions | `MocaSession` | patient/specialist FKs, version FK, age/education snapshot, mode, consent, timestamps, totals, interruption/deviation JSON, notes |
| assessment_items | `MocaAssessmentItem` | per-version items: key, domain, order, maxScore, kind, stimulus/instruction refs |
| assessment_responses | `MocaResponse` | raw JSON, `missing`, nullable `score`, cue flags, RT; unique per (session, itemKey) |
| assessment_stimuli | `MocaStimulus` | TEXT/AUDIO/IMAGE/DRAWING_PROMPT refs per item; demo rows have `contentRef = null` |
| assessment_audio_recordings | `MocaAudioRecording` | `uploadId` → `Upload` (unique), duration/mime, consent flag |
| assessment_drawing_records | `MocaDrawingRecord` | `strokesJson` + optional rendered image in `Upload` |
| assessment_ai_evaluations | `MocaAiEvaluation` | suggested score/confidence/provider/model, review status, specialist score; default provider `none` |
| assessment_domain_scores | `MocaDomainScore` | one row per domain per session; `score = null` while incomplete |
| assessment_final_results | `MocaFinalResult` | raw total, education adjustment, adjusted total stored separately; finalizer + timestamp |
| assessment_review_logs | `MocaReviewLog` | actor, action, from/to status, note (clinical audit trail) |

Registration (learning) trials are stored on the session itself (`MocaSession.registrationJson`
= `{ "trials": [[...], ...] }`) so they can never be confused with scored responses.

## 5. Scoring engine (`src/lib/moca/scoring.ts`)

Pure, deterministic, version-configurable:

- `validateMocaScoringConfig` — every domain maximum present; sum must equal **30**; education
  correction parameters sane. Invalid configs are rejected, never partially applied.
- `validateMocaDomainResponse` — integer score within `[0, domainMax]`; `score = null` requires
  `missingCount ≥ 1`; a scored domain must have `missingCount = 0`. **Missing is never coerced to 0.**
- `validateMocaItemResponse` — per-item analogue for Phase 2 (`missing=true` ⇒ `score=null`).
- `validateMocaRegistrationInput` — 1–5 learning trials, bounded word lengths; stores raw recalls.
- Cue-assisted recall: allowed only for `delayedRecall`, counted in `cueAssistedCount`, reported
  separately, **never added** to the free-recall score.
- `computeMocaResult` — validates the config and every domain; domains not administered or with
  missing responses yield `INCOMPLETE` with `rawTotalScore = null`. Education correction follows the
  version config (standard default: +1 when education ≤ 12 years); raw and adjusted totals are kept
  separate and the adjusted total is capped at 30 (`Math.min(30, …)`).
- The engine returns totals and completeness only. **It never produces a diagnosis or interpretation band.**

## 6. Session state machine (`src/lib/moca/state-machine.ts`)

States: `CREATED → CONSENT_PENDING → READY → IN_PROGRESS → PAUSED / TECHNICAL_INTERRUPTION →
COMPLETED → AI_PROCESSING → PENDING_SPECIALIST_REVIEW → FINALIZED`, plus `CANCELLED` from early
states. `FINALIZED` and `CANCELLED` are terminal (no outgoing transitions).

Illegal transitions throw (`Invalid MoCA session transition: X -> Y`). After a technical
interruption, `requiresSpecialistReviewAfterInterruption(affected)` decides routing: unaffected
sessions may resume (`TECHNICAL_INTERRUPTION → IN_PROGRESS`); affected sessions are flagged for
specialist review (`→ PENDING_SPECIALIST_REVIEW`) instead of being silently treated as valid.
Interruption details are persisted on the session (`technicalInterruptionsJson`,
`interruptionFlagged`, `protocolDeviationsJson`).

## 7. Content licensing (`src/lib/moca/content.ts`)

Manifest fields: `contentVersion`, `schemaVersion`, `language (fa-IR)`, `licenseStatus`
(`DEMO_ONLY | PENDING | AUTHORIZED | REVOKED`), `licenseReference`, `approvedForClinicalUse`,
`approvedForResearchUse`, `scoring`, `items[]`.

Gate (`canAdministerMoca`):

| Mode | Allowed when |
|---|---|
| `SPECIALIST` / `AI_SUPERVISED` | manifest valid **and** `approvedForClinicalUse` **and** `licenseStatus = AUTHORIZED` (with license reference) |
| `RESEARCH_DEMO` | `licenseStatus = DEMO_ONLY` (clearly non-clinical) or `approvedForResearchUse` |

Validation rejects inconsistent manifests (clinical approval without authorization, revoked license
with research approval, item maxima not summing to domain maxima, duplicate keys/orders, scored
registration items). The shipped demo manifest is `fa-demo-1.0.0`, `DEMO_ONLY`,
`approvedForClinicalUse = false`, all `stimulusRef = null`.

**Import contract for authorized content (Phase 2):** upsert a new `MocaAssessmentVersion` whose
`manifestJson` carries the licensed items (with real `stimulusRef`s pointing at licensed media),
`licenseStatus = AUTHORIZED`, `licenseReference`, and approvals; keep `ScoringConfig.version`
aligned with `contentVersion`. No code change is required inside the scoring engine.

## 8. Security model

- Access predicates (`src/lib/moca/access.ts`, pure + unit-tested): admin → all; patient → own
  sessions only; assigned specialist → own administered sessions. Review/finalize: assigned
  specialist or admin only — never the patient. Specialist administration requires an approved
  clinician profile (Phase-2 server layer combines this with `requireClinician`).
- Patient identifiers never appear in URLs (sessions are addressed by cuid; public pages contain no
  patient data).
- Files: audio/drawing payloads live in `Upload` and are served through `/api/files/[id]`.
  **Phase-2 requirement:** add `MOCA_AUDIO`/`MOCA_DRAWING` kinds there with session-based
  authorization via `canAccessMocaSession` (current generic branch would grant only the owner).
- Audit: session lifecycle actions log through the existing `audit()` helper (`moca.*` labels).
- AI: Phase 1 makes **no external AI calls** (`provider = "none"`). `MocaAiEvaluation` rows are
  inert until an approved privacy/consent workflow exists; suggestions have no effect until a
  specialist approves them (`status`, `specialistScore`, `reviewedById`).

## 9. Phase-2 interfaces prepared in Phase 1

Types (`src/lib/moca/types.ts`): `MocaItemResponseInput`, `MocaRegistrationInput`,
`MocaDrawingStroke`, `MocaSessionContextInput`, administration modes, consent statuses.

Service layer to build in Phase 2 (not implemented now):

1. `createMocaSession` (server action): `requireClinician` (specialist mode) or patient+grant flow
   (AI-supervised), `canAdministerMoca` gate, consent capture, snapshot age/education, audit log.
2. Administration runner at `/speech/moca/run/[sessionId]` honoring the state machine
   (pause/resume/interruption recovery with `interruptionFlagged` routing).
3. Item renderers driven by manifest `stimulusRef`s (drawing canvas for the 3 drawing items,
   audio capture for repetition/fluency items → `MocaAudioRecording`).
4. Scoring pipeline: responses → `validateMoca*` → `MocaDomainScore` rows → `computeMocaResult` →
   `AI_PROCESSING` (only under approved AI workflow) → specialist review UI → `MocaFinalResult`.
5. Extend `/api/files/[id]` with MoCA kinds + session access check (see §8).
6. Flip catalog status to `AVAILABLE` only when an `AUTHORIZED` manifest is imported.

## 10. Runbook (local verification done in Phase 1)

```bash
npx prisma db push            # creates Moca* tables (additive)
npx prisma generate
npm run seed:moca            # demo content version + items + empty stimuli
# speech catalog registration (idempotent; or full `npm run db:seed`):
#   seedSpeech(db) from prisma/seed-speech.ts
npm run test:moca             # 21 tests
npm run build                 # includes /speech/moca
```

## 11. Verification results (Phase 1)

- `npx tsc --noEmit` — clean.
- `npm run test:moca` — **21/21 pass** (domain validation, 30 cap, education adjustment,
  missing≠incorrect, cue separation, registration storage, state transitions, interruption
  routing, authorization predicates, version/config validation, license gate).
- `npm run test:research` — 26/26 pass (no regressions).
- `npm run build` — succeeds; `/speech/moca` present in route table.
- Browser check: MoCA card visible under «ارزیابی زبان و ارتباط» on `/speech` with
  «در حال توسعه» badge; `/speech/moca` renders the domain table (sums to 30), shows clinical
  modes **disabled** with the licensing reason, research/demo allowed and explicitly non-clinical.

## 12. Unresolved issues / blockers

1. **Authorized Persian MoCA content + license are not available** — by design all clinical modes
   stay disabled. This is the sole blocker for Phase 2 administration.
2. **Production deployment pending:** run `prisma db push`, speech seed, `npm run seed:moca`,
   build, and PM2 restart on the server (same steps as §10) before `/speech/moca` appears live.
3. **File-access kinds for MoCA media** must be added in Phase 2 (§8) before any audio/drawing
   upload is enabled.
4. **Education-correction default** (≤12 years → +1) is the standard rule and is version-config;
   it must be re-confirmed against the authorized Persian version when imported.
5. Duration (10–15 min) is descriptive in Phase 1; timed administration belongs to Phase 2.
