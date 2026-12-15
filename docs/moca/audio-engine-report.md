# Audio Engine Report (Phase 11)

## Measurement summary (actual)

| Item | Measured |
|---|---|
| Generated MP3s | 7/7 files; durations 9.1–17.5 s; sizes 143–274 KB |
| Delivery format | MP3 128 kbps, mono 44.1 kHz, loudnorm −16 LUFS / −1.5 dBTP (single-pass) |
| Delivery peak (volumedetect) | −1.9 dB (welcome, microphone-setup sampled) — no clipping in delivery |
| Master peaks | 32767 (Piper masters peak at full scale occasionally; delivery is limited by loudnorm TP) |
| Master silence ratio | 15–36% (word gaps/pauses in TTS delivery; guidance audio only) |
| Silence fast-path | 38.3 s → 0.09 s with VAD (Phase 8, retained) |
| Cold first inference | 41–48 s (Phase 7/8); warm short utterance ~2 s |

## Playback scheduling (vigilance task)

Rewritten onto the AudioContext clock: all 24 tones are scheduled on the audio timeline at
start (`baseTime + startMs/1000`), UI counter follows audio time, and playback events are
logged (`playback-started`, `tone-presented` ×24 with scheduled ms, `playback-completed`,
`playback-interrupted` on tab-hide). Taps keep monotonic `performance.now()` timestamps.
Timing parameters (950 ms ISI, 220 ms tones, ratio 0.2) are the existing demo config —
**not** clinical protocol values, and none were invented this phase.

## Coordination & safety

- Instruction playback completes before the response stage enables recording (runtime state
  machine); instruction audio is therefore never captured as a response.
- Microphone constraint now requests `echoCancellation: true`.
- Empty/noisy/clipped recordings keep their technical flags; low-confidence transcripts stay
  specialist-review items, never cognitive errors.
- Recording interruption (track ended, upload failure, tab-hidden playback) → technical
  flags only.

## Memory timing verification

Before: verbal records had no timestamps (delay unmeasurable). After: `recordedAt` (ISO,
wall clock at submit) on every verbal record; save action derives `recallDelayMs` from the
last registration trial to the spontaneous recall and stores it on the delayed-recall
response (null when timestamps are absent — never zero-filled). Registration remains
unscored (domain max 0) and cue stages remain separate records.
