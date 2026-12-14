# Whisper Hallucination Control (Phase 8 — measured)

Samples: Piper fa_IR-amir synthetic set from Phase 7 (silence 2 s, repeated «آب آب آب»,
sentence, short «سلام»). All runs: language=fa, task=transcribe, word_timestamps on,
model `small` int8 CPU, after warm-up.

| Config | silence (2s) | repeated (0.88s) | sentence (3.12s) | short «سلام» |
|---|---|---|---|---|
| baseline beam5 | 38.3 s, «» | 28.0 s, «براقب» | 2.6 s | 2.0 s ✓ |
| **VAD on** | **0.09 s, «»** | 25.7 s | 2.6 s (same text) | 2.0 s ✓ |
| condition_on_previous_text=False | 36.0 s | 24.9 s, loop text | 2.5 s | 1.9 s ✓ |
| beam_size=1 | 37.1 s | 21.4 s | 2.3 s (text differed slightly) | 1.9 s ✓ |
| VAD + no-cond + beam1 | 0.01 s | 20.7 s | 2.3 s | 2.3 s ✓ |
| temperature [0,.2]+nospeech .6 | **56.5 s, loop hallucination on silence** | 52.3 s, worse loop | 2.4 s | 2.0 s ✓ |

Conclusions (only supported parameters of faster-whisper 1.2.x were evaluated):
- **VAD is the big win** for silence; neutral for real speech. Default: ON (`MOCA_STT_VAD=true`).
- **Temperature fallback hurts**: it converts silence into repeated-text hallucination and
  slows degenerate inputs ~2×. Default: no temperature parameter (greedy path with beam).
- Repetition loops on the repeated-word sample persist in every config (20–28 s, garbage
  text). These are flagged for specialist review, **never auto-deleted** — patient repetition
  can be clinically meaningful (e.g. fluency tasks). `no_repeat_ngram_size` was deliberately
  not enabled by default for the same reason; it remains available via env if a future
  human-speech benchmark justifies it.
- `condition_on_previous_text=False` showed no benefit on short per-item audios; left default.

## Detection (node-side, stored in transcriptionJson.qualityFlags)

`detectTranscriptionFlags` (`src/lib/moca/transcription-quality.ts`):
repeated-loop-suspected (≥4 same token or ≥3× bigram loop) · transcript-too-long-for-audio
(>40 chars/s) · empty-transcript-with-speech (VAD speech >800 ms, empty text) ·
low-word-confidence (avg <0.35 over ≥3 words) · language-mismatch (detected ≠ fa) ·
very-short-transcript-for-long-audio · models-disagree (secondary routing).
Service-side also emits `no-speech-detected` (VAD-empty fast path).
Flags never alter text/scores; specialists see uncertain transcripts in review.
