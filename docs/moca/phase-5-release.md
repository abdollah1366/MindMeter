# MoCA — Phase 5 (Multimodal Series): Clinical Reporting, Longitudinal, Research Export, Validation & Release Readiness

> Renumbering note: an earlier 5-phase series shipped `phase-1.md`–`phase-5.md` (the old
> `phase-5.md` is preserved with a superseded banner). **This document is the new Phase 5.**

**Scope:** three report views (specialist / patient / research), radar cognitive profile,
AI-assisted interpretation drafts requiring specialist approval, versioned report revisions,
longitudinal reporting, experimental-metrics panel, de-identified research export
(CSV/XLSX/JSON + data dictionary + validation dataset), extended validation statistics,
AI-performance monitoring, administrator licensing/content panel, extended feature flags,
print pagination, and final documentation. **Clinical mode remains disabled by design.**

## 1. Reports (`/speech/moca/report/[sessionId]?view=specialist|patient|research`)

| View | Audience | Content |
|---|---|---|
| specialist (default) | session specialist / reviewing specialist / ADMIN | identification, age/education, mode, version, duration, quality flags, protocol deviations, raw/adjustment/adjusted totals, domain bars, radar profile, clinical notes, follow-up notes, approval/finalizer, signature area, report id + revision no |
| patient (`?view=patient`) | the patient only (`session.patientId === user.id`, else 404) | approved adjusted total, specialist-approved summary, approved follow-up notes, domain bars, non-alarming disclaimer; no stimuli/keys/rubrics |
| research (`?view=research`) | ADMIN only, else 404 | pseudonym (salted hash), mode/status/age/education, totals, domain scores, quality flags — no name, notes, transcript or audio |

PDF/print reuses the existing `PrintButton` engine; `@page` counters (page x/y) and a
confidentiality footer were added to `globals.css`. Reports are never silently overwritten:
`createReportRevisionAction` (src/server/moca-report.ts) issues a numbered
`MocaReportRevision` with an immutable JSON snapshot per report type.

## 2. Interpretation drafts (`src/lib/moca/interpretation.ts`)

Deterministic descriptive generator: summary, per-domain `% of domain maximum`
(**never population percentiles/normatives**), relative-difficulty areas, technical
limitations (interruptions/deviations/flags — never scored as cognition), descriptive
delta vs previous finalized session, suggested specialist-review topics, disclaimer.
Stored as `MocaInterpretationDraft` (DRAFT) separately from the clinical interpretation;
only `approveInterpretationDraftAction` (session specialist) copies approved text into
`MocaSession.clinicalNotes` with a review log + audit. No diagnosis, medication,
normative, sensitivity/specificity or progression prediction is ever generated.

## 3. Longitudinal

Existing longitudinal history (`/moca/history`, report page) now treats sessions with
`followUpNotes` as approved patient-facing recommendations. Deltas are descriptive
(`followup − baseline`) only; practice/version/mode/missing/technical effects are surfaced
as flags, and reliable-change indices are **not** computed (no validated version-specific
parameters exist).

## 4. Experimental metrics (`/speech/moca/metrics`)

Specialist/ADMIN research panel: drawing (duration/strokes/pauses/corrections/path),
speech (latency/duration/rate/pauses), interaction (RT/completion) features from the
latest AI evaluation per item, plus AI-vs-specialist agreement summary. Explicitly
labelled experimental; never added to the 30-point score.

## 5. Research export (`GET /api/moca/export`, ADMIN only, audited)

Kinds: `summary | items | biomarkers | validation | dictionary`; formats: `csv | xlsx | json`.
Summary supports a validated `fields=` projection. De-identified by default (salted
pseudonyms, no names/phones/ids/recordings/transcripts). Validation kind exports the
paired paper/digital/AI records incl. content version, order, interval, blinding and
`observationStatus`. Dictionary kind documents every column (FA descriptions).

## 6. Validation (`/speech/moca/validation`)

Records now capture `contentVersion`, `assessmentOrder`, `intervalDays`, blinding,
inclusion/exclusion criteria and `observationStatus` (`included|missing|excluded`);
statistics run on included observations only. Added: descriptive stats (mean/SD, median/IQR),
Spearman, quadratic weighted kappa, MAE/RMSE, Fisher-z Pearson CI, subject-bootstrap ICC CI
(seeded, reproducible). Correlation is never presented as agreement; diagnostic accuracy
is only computed against the paper reference at a cutoff, never from AI–specialist agreement.

## 7. AI monitoring (`src/lib/moca/ai-monitor.ts`)

Pure aggregation over stored evaluations: exact agreement, MAE, override rate (overall and
per domain), pending/unresolved counts, processing duration, model/rubric versions, and
optional subgroup breakdowns. No fairness/accuracy claims are invented.

## 8. Admin & release flags (`/admin/moca`)

Operational counters (sessions, finalized, pending reviews, interruptions, STT failures,
audio storage, validation/SUS counts, AI agreement/processing), content-version table with
activation, secure manifest import (`importMocaContentAction`, validated, versioned), and
the clinical release checklist. Flags (`src/lib/moca/feature-flags.ts`): demo/research/AI/
export/PDF default on (env-offable); `remoteEnabled` and `externalAiEnabled` are explicit
opt-in only; `clinicalModeEnabled` requires content authorization + validation + security
sign-off env flags (all default `false`).

## 9. Schema additions

`MocaSession.followUpNotes`; `MocaValidationRecord.contentVersion/assessmentOrder/intervalDays/
inclusionCriteria/exclusionCriteria/blinded/observationStatus`; new `MocaReportRevision` and
`MocaInterpretationDraft` models. Applied locally via `prisma db push` (no migration files in
this repo's workflow — production push is a manual deploy step, see deployment.md).

## 10. Tests

`npm run test:moca`: **124/124 pass** (116 baseline + 8 Phase-5 digital tests: extended flags,
interpretation no-diagnosis rules, descriptive/Spearman/kappa/MAE/RMSE/Fisher/bootstrap stats,
AI-monitor aggregation/subgroups, export dictionary/validation rows). `npm run test:research`
26/26. `npx tsc --noEmit` clean. Python services unchanged (STT 4/4, CV 5 pass + 1 skip).

**Release verdict: ready for controlled demo/research pilot only. Clinical use BLOCKED** on
licensed Persian content, a completed validation study, and recorded security sign-off.
Nothing was deployed automatically.
