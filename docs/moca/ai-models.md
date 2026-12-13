# MoCA AI Models

## What the “AI” layer is (and is not)

The shipped analysis layer is a **deterministic rule engine** (`moca-rule-engine-0.1.0`), not
a trained ML model. Per-item analyzers extract auditable evidence (features) from drawing
strokes, transcripts/timings and interaction events; a versioned rubric
(`src/lib/moca/ai/rubric.ts`, `DEMO_MOKA_RUBRIC`) maps evidence to a *suggested* score only
where a target rule exists. The demo rubric intentionally has no targets for most items, so
`suggestedScore` is usually `null` — an honest “no suggestion”, never a guess.

Invariants enforced in code and tests:

- `standardScore` is typed `null` in the AI layer — suggestions can never become a standard
  score without specialist approval (`ai/pipeline.ts`, `validateAiEvaluationResult`).
- Confidence is a capped heuristic (≤ 0.95), never certainty; out-of-range suggestions or
  over-confident outputs are rejected by validation.
- Missing input, STT failure or no rubric target ⇒ `UNRESOLVED` path for specialist review,
  never a fabricated score.
- Every stored evaluation keeps its rationale JSON (features, flags, rubric signals,
  processing duration) for audit and for the monitoring dashboard.

## Analyzers (`src/lib/moca/ai/analyzers/`)

Clock (Kasa circle fit, sectors, hands), cube (graph template), trail-making interaction,
naming classification, memory matching, attention (incl. serial-7 chains), repetition
alignment, fluency eligibility/clusters, abstraction, orientation. Each is independently
unit-tested; radar/evidence overlays in the review dashboard render from these features.

## Speech recognition

Provider-independent interface (`src/lib/moca/stt.ts`). Default path: a local
Whisper-compatible HTTP endpoint served by `services/moca-stt/` (FastAPI + faster-whisper).
External providers are reachable only with `MOCA_EXTERNAL_AI_ENABLED=true` plus server env
endpoint/key; with neither configured the provider returns an honest not-configured failure.
Nothing is sent anywhere by default. Language is fixed Persian (`MOCHA_STT_LANGUAGE`).
If faster-whisper is not installed, the service returns 503 — it never invents transcripts.

## Computer vision

`services/moca-cv/` is an optional OpenCV/NumPy service for clock-image evidence. The web
app's stroke-based clock analyzer works without it; the service degrades to 503 when
OpenCV/models are absent (tests: 5 pass, 1 skip locally).

## Interpretation drafts

`src/lib/moca/interpretation.ts` generates descriptive drafts from approved scores only.
It cannot emit diagnoses, medication advice, normative values, sensitivity/specificity or
progression predictions; drafts require specialist approval before entering a report.

## Model/content versioning & monitoring

Model version, rubric version and processing duration are stored per evaluation and
aggregated by `ai-monitor.ts` (exact agreement, MAE, override rate per domain/subgroup).
These are agreement/descriptive metrics — they do **not** establish diagnostic accuracy,
fairness, or equivalence. Subgroup analyses require ethically approved, statistically
appropriate groupings; no metrics are invented for empty groups.

## Resource requirements

- Web app: CPU-only is sufficient for the rule engine and UI.
- STT service: faster-whisper, CPU-capable (int8 tiny/base models); GPU optional for speed.
- CV service: CPU OpenCV; no GPU required.
- No background queue is required at current scale: STT jobs run through the existing
  job runner/transcribe route with timeouts surfaced as failures, not hangs.
