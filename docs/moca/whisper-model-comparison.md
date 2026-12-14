# Whisper Model Comparison (Phase 8 — measured where possible)

Same synthetic Piper fa_IR-amir set (Phase 7), VAD on, beam 5, language=fa, CPU int8.
**Synthetic TTS only — not human accuracy evidence.** Disk at start: 9.4 GB free.

| Model | Load (cached) | RSS after load | Warmup 1st | «سلام» | sentence WER | numbers WER | Infer sentence |
|---|---|---|---|---|---|---|---|
| tiny | 2.8 s | 170 MB | 5.5 s | «سلاب» ✗ | 1.00 | 1.00 | 3.8 s |
| base | 3.1 s | 254 MB | 5.3 s | «حالا» ✗ | 1.00 | 1.00 | 3.9 s |
| **small** | 1.1 s | 439 MB | 1.7 s | «سلام» ✓ | 0.78 | 1.17 | 2.4 s |
| medium | 20.5 s (download+load) | 985 MB | 5.5 s | «سلام» ✓ | 0.67 | 0.83 | 6.3 s |
| large-v3 | NOT_TESTED | — | — | — | — | — | reason: ~3 GB weights vs disk budget + RAM risk on this 8 GB host |
| large-v3-turbo | NOT_TESTED | — | — | — | — | — | reason: same as above; also not validated by faster-whisper name mapping in this env |

Findings:
- tiny/base are **not viable** for Persian here (WER 1.0 on every case).
- small is the right primary for CPU beta: fastest warm inference measured, ~486 MB RSS
  loaded (439 MB in-process compare run), correct on short words.
- medium improves synthetic WER modestly (0.67 vs 0.78 sentence) at ~2.6× latency and
  ~2.2× RAM — not justified as primary; kept as the documented secondary-routing candidate
  (`MOCA_STT_SECONDARY_MODEL=medium`, disabled until human-speech benchmark exists).
- Do not pick a larger model by size alone: medium's gain on synthetic TTS may not transfer
  to elderly/clinical human speech; the human benchmark (BLOCKED) is the gate.
- GPU: not available/measured on this host; CPU int8 numbers above are the sizing basis.
