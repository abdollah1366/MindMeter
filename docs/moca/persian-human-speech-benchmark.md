# Persian Human Speech Benchmark — Framework (BLOCKED on recordings)

Status: **BLOCKED**. No consented human Persian recordings exist in this project, and none
were fabricated. Synthetic Piper TTS results (stt-benchmark.md) must never be reported as
human accuracy. This document defines the dataset and metrics so the benchmark can run
unchanged once recordings exist.

## Required dataset layout (proposed, not yet populated)

```
data/speech-benchmark/<category>/<case-id>.wav
data/speech-benchmark/<category>/<case-id>.json   {"transcript": "...", "speaker": {...}}
```

Categories: single-words, short-sentences, long-sentences, numbers, repeated-words,
hesitations, slow, fast, regional-accents, age-groups (adult/elderly), background-noise.
Reference transcripts must be independent human annotations (not model output).
Consent/ethics approval is a precondition; store outside the repo (private storage),
referenced by ID only.

## Metrics (framework implemented in analysis, dataset pending)

Per-case and aggregate: WER, CER, exact-match accuracy, insertions/deletions/substitutions,
silence false-positive rate (transcript non-empty on silence/noise-only cases),
hallucination frequency (quality-flag hits), latency + RTF. Short answers (≤3 words)
reported as a separate stratum. Reference metric code: the Levenshtein helpers validated
in the Phase-7/8 synthetic runs; a committed runner should be added when recordings land
(`scripts/benchmark-stt-human.py` — intentionally not created until data exists, to avoid
a runner tuned to synthetic quirks).

## Current evidence boundary

- Synthetic (Piper fa_IR-amir): pipeline works; WER 0.74–1.17; short «سلام» exact.
- Human Persian (any accent/age/pathology): **NOT MEASURED**.
- Gate: no clinical or accuracy claims, and no secondary-model enablement, until this
  benchmark runs on consented human recordings.
