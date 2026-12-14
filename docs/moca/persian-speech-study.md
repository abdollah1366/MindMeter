# Persian Speech Study (benchmark design — data collection BLOCKED)

Status: **BLOCKED — no human recordings exist.** The module (upload, blinded human
transcription with marks, adjudication, model runs, WER analysis) is implemented and
verified against synthetic fixtures only; synthetic TTS results are never human accuracy.

## Design

- Tasks (original, non-protected): single words, short/long sentences, spoken numbers,
  repeated words, hesitations, slow/fast, conversational, silence, added-noise variants.
- Speakers: consented volunteers stratified by age group, accent/dialect, device,
  speech rate; hearing/speech limitations recorded when justified.
- Splits: `dev` (model/parameter selection) vs `heldout` (final evaluation) — enforced
  by the `datasetSplit` field; never select on heldout.
- Raters: blinded to AI output; double transcription + adjudication for the reference;
  marks for unintelligible segments, pauses, repetitions, uncertain words; revisions kept.

## Analysis (when data exist)

WER/CER (ins/del/sub), exact-match, number accuracy, single-word accuracy, silence
false-positives, hallucination frequency (quality flags), failure rate; subgroups by
age/education/accent/rate/quality/device with CIs (`research-analytics.ts` +
`moca_speech_stats.py`, cross-checked implementations).

## Models to compare (only installed ones)

small (current primary, measured) · medium (downloaded in Phase 8 comparison, synthetic
only) · large-v3/turbo (NOT_TESTED — disk/RAM). Store per run: model id+version, params
JSON, raw + normalized transcript, flags, processing ms.

## Gate

Human-benchmark completion is a clinical-release gate (clinical-release-gates.md).
Until then: accuracy claims = none; secondary model stays disabled.
