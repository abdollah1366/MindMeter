# MoCA — Phase 4 (Multimodal Series): AI-Assisted Analysis and Standard Scoring

> Renumbering note: an earlier 5-phase series shipped milestones in `phase-1.md`…`phase-5.md`.
> This new series re-plans the program; **this document is the new Phase 4**. The previous
> series' AI pipeline (in `phase-4.md`, kept in git) is the foundation extended here.

**Scope:** modular per-item AI analyzers (clock/cube/trail, naming, memory, attention,
repetition, fluency, abstraction, orientation), a standard 30-point scoring engine with
strict score separation, a clinical review engine with reason-required corrections,
specialist visual-evidence overlays, an optional Python CV service, and validation-dataset
interfaces. **No trained/validated model is claimed**; suggestions are rule-based decision
support that always requires specialist review. No Phase-5 work, no deployment.

## 1. Analyzer modules (`src/lib/moca/ai/analyzers/`)

`pickAnalyzer(itemKey, domain)` dispatches; each analyzer is independent and unit-tested:

| Analyzer | Features (evidence) | Suggestion path |
|---|---|---|
| `clock-drawing` | Kasa circle fit (center/radius/residual), circularity, angular completeness, number-sector candidates, hand candidates (angle/length), strokes/pauses/corrections/duration | none in demo rubric → `null` + uncertainty flags |
| `cube-drawing` | graph vertices/edges, parallel pairs, template matching after bbox normalization (rotation/scale/translation invariant), missing/extra edge candidates | none in demo rubric → features only |
| `trail-making` | sequence errors, skipped/repeated targets, self-corrections, completion time, pauses, path length — from interaction taps, not pixels | none in demo rubric → features only |
| `naming` | classification correct/incorrect/missing/uncertain via authorized accepted-answer set + edit-distance near-match → *uncertain*, never auto-credit | `exact-match` rule only |
| `memory` | per-trial correct counts, learning slope, intrusions, repetitions; spontaneous vs. cued kept separate; cued never scored as spontaneous | `memory-match` rule on spontaneous only |
| `attention` | digit sequences, serial-7 steps, vigilance hit/miss/false-alarm trace | `numeric-sequence` / `serial-subtraction` rules |
| `repetition` | word-level alignment (omitted/added/substituted/repeated), similarity | `exact-repetition` rule only |
| `fluency` | candidates, eligible uniques (proper-noun/invalid exclusions from rubric), repetitions, clusters/switches as *experimental* metrics | `unique-count-threshold` on eligible uniques |
| `abstraction` | abstract/concrete/ambiguous categorization from rubric keyword groups; `SemanticSimilarityProvider` interface defaults to `null` (no threshold ever acts as a rule) | `keyword-match` rule only |
| `orientation` | deterministic date/month/year/weekday from the verified session date (Intl fa-IR), place/city only from rubric/session context — never IP | `orientation` rule |

## 2. Standard scoring engine (`ai/standard-scoring.ts`)

Wraps the Phase-1 engine: aggregates specialist-approved item scores per domain (any missing
item ⇒ domain unresolved, **never zero-filled**), applies the version education correction,
caps the adjusted total at 30, and reports the four separated totals:
`rawTotalScore`, `educationAdjustment`, `adjustedTotalScore`, `aiSuggestedTotal`
(only when *every* scored item has a suggestion — never a partial sum presented as a total),
`specialistApprovedTotal`, and `scoringStatus` (`complete` | `incomplete-unresolved`).
No totals are finalized while items are unresolved; no severity categories or cutoffs are invented.

## 3. Clinical review engine & output validation (`ai/clinical-review.ts`)

- `validateReviewDecision`: approve requires an in-range score; **changing** a suggested score
  (or scoring without a suggestion) requires a written reason; reject/unresolved paths are explicit.
- `validateAiEvaluationResult`: server-side check before persistence — suggested score in item
  range, confidence ≤ 0.95 or null, evidence array present, `requiresSpecialistReview === true`,
  `standardScore === null`. Invalid outputs are refused, never stored.
- Output JSON (§14 of the spec) adds `session_id`, `domain_id`, `evaluation_status:
  pending_review`, `detected_features`, `experimental_metrics`, `processing_duration_ms`
  (measured server-side per evaluation) to the Phase-1/4-old shape.

## 4. Specialist review dashboard (extended)

`/speech/moca/review?session=…` now shows, per item: original audio, raw + normalized
transcript, **transcript correction form** (original preserved, correction audited), drawing
replay, **visual evidence overlay** (`MocaEvidenceOverlay`: fitted clock circle + hand lines +
number-sector boxes, cube vertices/edges, trail path with numbered taps — toggleable,
specialist-only, original drawing never modified), AI suggestion with evidence/flags/
detected features, approve/correct/reject/**unresolved** controls with reason-required
enforcement, protocol-deviation flagging (appended to `protocolDeviationsJson`), and a
clinical-note editor. Every decision writes `MocaReviewLog` + `audit()` with before/after
values. Finalization stores the separated totals (`aiSuggestedTotal`,
`specialistApprovedTotal`, `scoringStatus`) on `MocaFinalResult` (additive columns).

## 5. Experimental biomarkers (`ai/biomarkers.ts`)

Drawing (duration, strokes, lifts, pauses, path, corrections, hull), speech (latency,
duration, silence ratio, retrieval intervals, repetition ratio, rate), interaction (trail
completion/path/pauses/corrections, vigilance hits/false alarms), and memory indices
(learning slope, intrusions) are computed separately and stored only inside evaluation
rationale JSON. They are **descriptive features, not validated biomarkers**, and are never
inputs to the standard total.

## 6. Processing infrastructure

In-process deterministic TypeScript pipeline (fast, no external calls) + the async STT job
queue from Phase 3. Optional Python CV service (`services/moca-cv/`): NumPy Kasa circle fit
on strokes (works without OpenCV) and OpenCV Hough candidates for raster clock images
(**503 when OpenCV is absent** — detections are never fabricated). Its unittest suite passes
locally (5 ok, 1 skip where OpenCV *is* installed). Hazm/RapidFuzz/ONNX are documented future
options behind the same analyzer interfaces; no paid API is required anywhere. Job
idempotency/timeout semantics: evaluations are pure functions evaluated synchronously per
request; STT jobs keep their Phase-3 queue + dedupe keys. Model/rubric versions are stamped
on every evaluation (`moca-rule-engine-0.1.0` / rubric version from config).

## 7. Security & privacy

Transcripts are treated as untrusted data: token operations only, no instruction execution,
no prompt surface (there is no LLM in the pipeline at all). Demo rubric targets are empty by
design; an authorized rubric must stay server-side (the demo config shipped in the client
bundle contains no answers). All review actions are role-checked (`canReviewMocaSession`),
score changes require reasons and are immutable-audit-logged, media/diagrams stay behind
`/api/files` authorization, and no patient data is sent to any external provider by default.

## 8. Validation dataset interface

`compareScoreSets(ai, specialist, reference)` helpers live with the Phase-5-old validation
statistics (ICC/Bland–Altman/ROC/SUS in `validation-stats.ts`); records from
`/speech/moca/validation` (paper vs. digital vs. AI-assisted totals) are the dataset entry
point. No clinical validation results are fabricated anywhere in this phase: agreement
numbers shown in tests are on synthetic fixtures only.

## 9. Testing (actual results)

- `npm run test:moca` — **116/116** (Phase-4-digital adds 17: clock fit/sectors/hands/incomplete,
  cube template matching + missing edge, trail errors/self-correction/skips, naming
  classification incl. fuzzy-uncertain, memory trials/intrusions/cue separation, serial-7 steps,
  repetition alignment, fluency eligibility/clusters, abstraction categorization, standard-engine
  separation + unresolved blocking, review-decision reason rule, output-range validation,
  clock pipeline integration). Tests caught and fixed four real defects: swapped Kasa sums,
  un-normalized cube template comparison, empty-drawing analysis being skipped, plus two
  wrong test expectations corrected to engine semantics.
- Python: `services/moca-cv` unittest **5 ok + 1 skip** (OpenCV present locally);
  `services/moca-stt` unchanged from Phase 3 (4/4).
- `tsc --noEmit` clean · `test:research` 26/26 · `npm run build` OK.
- Browser: temporary consented demo session → clock evaluation rendered live evidence
  (circularity 1, completeness 0.958, radius 0.3, 2 hand candidates) with overlay label,
  deviation checkbox, unresolved button, reason hint, transcript-correction and clinical-note
  forms present; audit trail verified in DB. Temp session removed afterwards.

## 10. Limitations & Phase-5 preparation

- No trained model, no measured accuracy: geometric/token features + rubric rules only.
  Most items return `suggested_score: null` until an authorized rubric with targets exists.
- Clock/cube analyzers describe structure; they do not judge number correctness, hand
  semantics, or cube dimensionality — the overlay exists so the specialist can.
- Raster-image CV path is optional-service only; stroke vectors remain the primary input.
- Prepared for Phase 5: separated totals storage, detected-features JSON for overlays/exports,
  validation-dataset comparison helpers, and the review dashboard as the clinical-workflow surface.
