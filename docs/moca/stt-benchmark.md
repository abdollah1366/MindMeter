# MoCA STT Benchmark (Phase 7 — measured)

Environment: Windows dev machine, Python 3.14, faster-whisper 1.2.1 + CTranslate2 4.9.3,
model `small`, CPU int8, language `fa`. Samples synthesized with Piper TTS voice
`fa_IR-amir-medium` (synthetic speech — **not** human clinical speech; treat WER as a
pipeline smoke metric, not accuracy evidence). Reference texts are original invented
sentences, no clinical content.

## Model lifecycle

| Metric | Measured |
|---|---|
| Model load (weights cached) | 1.6–1.7 s |
| RSS after load | ~486 MB |
| RSS after inference workload | ~500–677 MB |
| First inference in cold process (warm-up) | 41–48 s |
| Warm inference, short utterance (0.4–0.6 s audio) | ~2.0 s |
| Warm inference, sentence (~3.1 s audio) | ~2.3–2.7 s (RTF ≈ 0.8) |

## Accuracy on synthetic cases (Whisper `small`, fa)

| Case | Audio | Hypothesis (excerpt) | WER | CER | Infer |
|---|---|---|---|---|---|
| short-word «سلام» | 0.43 s | «سلام» | 0.00 | 0.00 | 2.0 s |
| short-word «درخت» | 0.59 s | «تراحو» | 1.00 | 1.00 | 2.0 s |
| sentence | 3.12 s | «گرم روسه هوا افتابی هست و من بپارک میده بم» | 0.78 | 0.34 | 2.7 s |
| numbers | 1.58 s | «اتت بی سو پینج رو بی بوه» | 1.17 | 0.56 | 2.2 s |
| repeated words | 0.88 s | hallucinated loop «بای دن بای برای…» | 2.00 | 2.67 | 26.3 s ⚠️ |
| long sentence | 5.53 s | garbled | 0.74 | 0.35 | 3.1 s |
| slow (length_scale 1.6) | 5.03 s | partially correct | 0.78 | 0.28 | 2.5 s |
| fast (0.65) | 2.2 s | partially correct | 0.89 | 0.41 | 2.4 s |
| noisy (10 dB SNR added) | 3.12 s | garbled | 1.11 | 0.63 | 2.6 s |
| silence (2 s) | 2.0 s | «» (correct empty) | 0.00 | 0.00 | **41.6 s ⚠️** |

Failure rate: 0 hard failures (every input produced a structured result; silence correctly
empty). Degenerate-input latency is the real operational risk: silence and repetition loops
take 26–42 s. Mitigations available: node-side `MOCA_STT_TIMEOUT_MS` (default 120 s → honest
FAILED status), plus optional VAD filtering (not enabled by default — may clip quiet
clinical speech; evaluate on human samples first).

## Concurrency (same sentence, warm model, threads in one process)

| Level | Wall | Per-job | RSS |
|---|---|---|---|
| 1 | 2.3 s | 2.3 s | 676 MB |
| 2 | 4.7 s | 3.9 / 4.7 s | 676 MB |
| 5 | 11.2 s | 8.1–11.2 s | 677 MB |

Jobs effectively serialize through CTranslate2 compute; throughput ≈ 0.45 jobs/s at level 5
for ~3 s utterances on this machine. CPU % was not sampled per-core (not reported).

## Live pipeline verification

Browser upload of synthesized «سلام» WAV → `/api/moca/recordings` → automatic job →
DB `processingStatus=COMPLETED`, transcript «سلام», confidence 0.77, provider
`local-whisper` (see ai-integration-audit.md). Model disk: small int8 weights ≈ 460 MB in
the HF cache (plus ~90 MB voice used only for benchmark TTS, not shipped).

## Not measured (honest gaps)

Human Persian speech (accents, elderly voices, dysarthria), WER on clinical vocabulary,
GPU path, `medium`/`large-v3` latency/accuracy trade-offs, long (>30 s) utterances.
