# MoCA Scoring

## Domain structure (30 points)

| Domain | Key | Max |
|---|---|---|
| Visuospatial/executive | `visuospatialExecutive` | 5 |
| Naming | `naming` | 3 |
| Attention | `attention` | 6 |
| Language | `language` | 3 |
| Abstraction | `abstraction` | 2 |
| Delayed recall | `delayedRecall` | 5 |
| Orientation | `orientation` | 6 |

(The eighth classic slot, `memory` registration, carries 0 points and is tracked as process
data only.) Domain maxima are versioned in the scoring config (`DEFAULT_MOCHA_SCORING_CONFIG`);
`validateMocaScoringConfig` rejects any config whose maxima do not sum to exactly 30.

## Rules (all enforced and unit-tested)

- **Missing ≠ incorrect.** A missing/unresolved item yields `score: null`, never 0, and keeps
  the result `incomplete-unresolved` until a specialist resolves it.
- **Separated totals.** Raw total, education adjustment and adjusted total (capped at 30) are
  stored separately from AI-suggested and specialist-approved totals (`MocaFinalResult`).
  Education adjustment comes from the scoring config by education years; raw and adjusted are
  never conflated.
- **No automatic severity/diagnosis.** Nothing maps totals to MCI/dementia/Alzheimer's labels
  or traffic-light thresholds. Reports show descriptive profiles only.
- **Technical failures are not cognition.** STT failures, interruptions and device problems
  produce quality flags/deviations; affected items stay unresolved rather than scored 0.
- **Specialist-gated standardization.** The standard engine (`ai/standard-scoring.ts`) builds
  a finalized result only from specialist-approved scores; AI suggestions alone never become
  a standard score. Corrections by the specialist require a reason
  (`clinical-review.ts: validateReviewDecision`).
- **Cue levels are preserved.** Delayed-recall cues (spontaneous vs category vs
  multiple-choice) are recorded separately (`cueLevel`) and exported; they do not silently
  change the standard score.

## Radar/profile percentages

`domain_score / maximum_domain_score × 100` — labelled everywhere as “percent of the domain's
available points”. These are **not** population percentiles or normative scores.

## Experimental features

Drawing/speech/interaction features (durations, strokes, pauses, latencies, speech rate…)
are process data. They are displayed/exported separately, always flagged
`experimental-biomarker-not-a-score`, and never added to the 30-point total.
