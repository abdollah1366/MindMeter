# MoCA — Phase 4: AI-Assisted Scoring and Multimodal Analysis

> **Renumbering note (2026-12):** a new 5-phase series superseded this numbering. The current
> **Phase 4 (AI-assisted multimodal analysis and standard scoring engine)** is documented in
> [`phase-4-multimodal.md`](./phase-4-multimodal.md); the content below is kept as the record
> of the previous series' Phase 4 implementation.

**Scope:** modular AI evaluation pipeline (drawing/spatial/stroke, speech, fluency, memory
matching, semantic & orientation evaluation), rubric-bound suggestions, a specialist review
interface with full audit trail, and strict separation of standard vs. AI-suggested vs.
specialist-approved scores vs. experimental biomarkers.

**Honest model note:** there is **no trained ML model and no OpenCV in this codebase** (checked:
no cv2/opencv dependency; `sharp` exists but is unused here). Phase-2 drawing data is *vector
strokes* (order, timing, pressure), so the appropriate framework is structured stroke-geometry
analysis in pure TypeScript — richer than raster CV for sequence questions. Everything the
pipeline emits is a **rule-based suggestion with evidence**, labeled as decision support, never
a validated clinical algorithm. See §7 for limitations and validation requirements.

## 1. Pipeline modules (`src/lib/moca/ai/`)

| Module | Responsibility |
|---|---|
| `types.ts` | `AiEvaluationResult` + exact §6 JSON shape (`toAiEvaluationJson`) |
| `features-drawing.ts` | geometric structure, spatial organization, stroke count/order, duration, pauses, corrections, closure, self-intersections (capped), convex hull |
| `features-speech.ts` | latency, speech duration, pauses (from word timings), repetitions, unique/relevant candidates, transcription quality |
| `matching.ts` | memory-token matching (multiset + order), numeric-sequence matching, date-based orientation matching |
| `rubric.ts` | the **only** source of scoring rules (versioned config, demo targets mostly empty) |
| `pipeline.ts` | orchestration: features → rubric suggestion; missing ⇒ no suggestion; aggregation of specialist-approved scores |
| `biomarkers.ts` | experimental digital biomarkers, computed separately |

## 2. Drawing & spatial analysis

From the Phase-2 stroke capture: draw/erasure stroke counts, pen lifts (= draw strokes),
total points, duration, pause count/total/longest (gaps > 300 ms between strokes), path length,
bounding box, centroid, closure gap of the longest stroke, cross-stroke self-intersections
(segment-crossing test, truncated above 4000 segments), convex-hull area (spatial organization),
and factual structural deviations (`empty-drawing`, `single-stroke`, `excessive-corrections`,
`tiny-drawing`). These are geometric descriptors only — in the demo rubric no drawing item has
targets, so **no drawing suggestion is ever produced**; the specialist scores from the replay.

## 3. Speech analysis

From the Phase-3 transcript/word timings: response latency (when supplied), word-timed speech
duration, pause count/total (>250 ms gaps), total/unique word counts, adjacent repetitions,
repeated tokens, ordered relevant candidates (normalized unique tokens), and mean word
confidence with the low-confidence technical flag. Repetitions/pauses are reported as
measurements in `evidence`/`biomarkers` — never as clinical findings.

## 4. Rubric-based evaluation (no invented rules)

`MocaRubric` maps item keys to a typed rule (`memory-match`, `keyword-match`,
`numeric-sequence`, `unique-count-threshold`, `orientation`, `none`) plus maxima and optional
targets. The engine applies **only** what the config declares:

- `DEMO_MOKA_RUBRIC` (fa-demo-rubric-0.1.0) intentionally has **no targets** for naming,
  memory words, digit sequences, repetition sentences, or abstraction keywords → those items
  return `suggested_score: null` with `rubric-targets-missing` evidence.
- Fluency uses the config threshold (11 unique words → 1) and orientation date/month/year/day
  are computed from the evaluation date — both are configuration values to be re-confirmed
  against the authorized Persian rubric at import time, exactly like Phase-1 education correction.
- Registration items (`maxScore = 0`) never produce a suggestion.
- When authorized content is imported, only the rubric config (targets/keywords/thresholds)
  changes; the engine code does not.

## 5. Score separation (enforced in types, not just UI)

- `standardScore` in `AiEvaluationResult` is the literal type `null` — the AI layer cannot
  write a standard score.
- `suggestedScore` is advisory; it is persisted on `MocaAiEvaluation` with
  `provider="rule-engine"`, `modelVersion`, confidence, and the full structured rationale.
- `specialistScore` exists only after specialist review (`APPROVED`); `REJECTED` keeps it null.
- `biomarkers` are computed in a separate module, stored inside the rationale JSON, and are
  never read by finalization. Finalization aggregates **specialist-approved** scores
  (falling back to specialist-entered `MocaResponse.score`) through the Phase-1
  `computeMocaResult`, so the standard total always comes from the standard engine.

## 6. Structured output (§6 of the spec) & confidence semantics

Every evaluation returns:

```json
{
  "item_id": "verbal-fluency",
  "suggested_score": 1,
  "maximum_score": 1,
  "confidence": 0.8,
  "evidence": [{ "feature": "fluency-unique-count", "value": 13 }],
  "quality_flags": [],
  "requires_specialist_review": true,
  "model_version": "moca-rule-engine-0.1.0",
  "rubric_version": "fa-demo-rubric-0.1.0"
}
```

(+ `domain` and `biomarkers` as extra fields.) `confidence` is a heuristic completeness score
capped at 0.95 — **it is not a calibrated probability and not clinical certainty**; missing
evidence yields `null`, never a fabricated number. Missing responses yield
`suggested_score: null` with a `response-missing` flag (§9: nothing is fabricated).

## 7. Specialist review interface (`/speech/moca/review?session=<id>`)

Server page gated by `canAccessMocaSession`/`canReviewMocaSession` (admin, assigned specialist).
Per item: original audio playback (`/api/files/<uploadId>`), original + normalized transcript,
drawing **replay** (`MocaDrawingReplay`, strokes re-drawn by timestamp), AI suggestion with
confidence/evidence/flags/biomarkers, and — for pending evaluations — approve/correct/reject
controls with specialist score + note. A session list is shown when no `?session=` is given.

Server actions (`src/server/moca-ai.ts`):
- `evaluateMocaResponseAction` — runs the pipeline on the stored response/drawing/recording,
  persists a `PENDING` evaluation, audits `moca.ai.evaluate`.
- `reviewMocaAiEvaluationAction` — validates the specialist score against the item maximum,
  records the decision + previous suggestion in `MocaReviewLog` **and** `audit()`
  (`moca.ai.review`, §8: every modification is logged with before/after values).
- `finalizeMocaResultAction` — aggregates approved scores → Phase-1 engine → refuses while any
  scored item lacks an approved/recorded score (lists them) → writes `MocaDomainScore` rows +
  `MocaFinalResult`, transitions the session to `FINALIZED` through the state machine, audits
  `moca.result.finalize`. No finalization is possible without specialist approval (§11).

An interactive demo of the pipeline (no session needed) is at `/speech/moca/ai-demo`.

## 8. Limitations, model errors, validation requirements (§13)

- **Not a validated model.** This is a deterministic rule engine over hand-crafted features.
  It has no training data, no measured accuracy/sensitivity/specificity, and must not be cited
  as clinical AI. Confidence is an uncalibrated heuristic.
- **Demo rubric coverage is intentionally tiny** (fluency threshold + date-based orientation).
  All other items return null suggestions until an authorized rubric with targets/keywords is
  imported and clinician-validated. Drawing items never auto-suggest in the demo configuration.
- **Known error sources:** STT errors on elderly/dysarthric Persian speech propagate into
  token features (mitigated by low-confidence flags + mandatory listening review); stroke
  geometry cannot judge semantic correctness of drawings (numbers, hand placement) — replay is
  provided precisely so a human judges those; orientation-by-date depends on device clock and
  timezone correctness at evaluation time.
- **Validation required before any clinical reliance:** (1) import the authorized Persian
  rubric/stimuli under license; (2) build an expert-scored Persian evaluation corpus
  (including dialectal variation, hearing aids, tremor/low-vision drawing conditions);
  (3) measure inter-rater agreement specialist-vs-suggestion per item and calibrate or retire
  rules that underperform; (4) ethics/IRCT approval for the validation study itself;
  (5) re-verify education-correction and fluency thresholds against the authorized version.
- **Privacy:** evaluations contain transcript-derived features; rationale JSON stays in the
  database (no external calls in Phase 4 — provider is literally `rule-engine`).

## 9. Verification (Phase 4)

- `npm run test:moca` — **68/68 pass** (Phase 4 adds 15: drawing geometry/pauses/corrections,
  closure & intersections, speech repetitions/candidates/word-timing pauses, memory & numeric
  matching, fixed-date orientation, exact JSON shape, standard-score separation, missing-response
  nulls, rubric-missing nulls, low-confidence flagging, approved-score aggregation into the
  Phase-1 engine with the 30 cap). Two engine defects were caught by these tests and fixed
  (unrounded bbox floats; empty-stroke drawings skipping analysis).
- `tsc --noEmit` clean · `test:research` 26/26 · `npm run build` OK (routes
  `/speech/moca/review`, `/speech/moca/ai-demo` added).
- Browser end-to-end on a temporary consented demo session (removed afterwards): fluency
  evaluated → suggested 1 (confidence 0.8) → approved; orientation-date evaluated against the
  real current date → suggested 1 → approved; clock-drawing evaluated → **no suggestion**
  (demo rubric) → specialist correction **2** approved; finalize → `MocaFinalResult`
  raw **29** + education **1** → adjusted **30** (capped), session `FINALIZED`.
  Audit trail verified in DB: `moca.ai.evaluate` ×4, `moca.ai.review` ×3,
  `moca.result.finalize` ×1. A strokes-parsing bug (array JSON rejected, evidence zeros) was
  found during this test, fixed, and re-verified (stroke-count 1, duration 1800 ms).
