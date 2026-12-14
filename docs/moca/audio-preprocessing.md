# Audio Preprocessing (Phase 8)

Pipeline (service-side, on a decoded copy — originals on disk are never modified):

1. **Container decode** via PyAV → mono float32 @ 16 kHz (Whisper native rate).
   Formats: webm/opus (browser), wav, ogg, mp3, m4a. Unknown/empty → 422.
2. **VAD assessment** (`assess_vad`): Silero speech timestamps → speechMs/segments + peak/RMS.
   Clearly-empty (no speech AND peak < 0.02) → immediate empty result with
   `no-speech-detected` flag; generation skipped. Quiet-but-audible speech always proceeds.
3. **Optional volume normalization** (`MOCA_STT_NORMALIZE_VOLUME=1`, default off):
   peak-normalize the decoded copy to 0.95. Off by default because benefit was not
   demonstrated on the synthetic set and normalization can amplify noise floors.
4. **Transcription:** `language=fa`, `task=transcribe`, beam 5, VAD filter on, word timestamps.

## Quality checks (measured/configured)

- Format validation: magic-byte sniffing server-side (Node upload) + PyAV decode (service).
- Clipping/silence/sample-rate QC for imported WAVs: `parseWavHeader` +
  `analyzePcmSamples` + `assessAudioQuality` in `src/lib/moca/multimedia.ts`
  (mono 44.1/48 kHz master expected for imports; 16 kHz delivery is resampled by decode).
- `npm run moca:assets:check` runs WAV QC over audio folders and reports flags per file.

## Deliberately NOT implemented

- **Aggressive noise reduction**: not enabled — untested distortion risk on elderly/clinical
  voices outweighs speculative benefit. Revisit only with a human-speech A/B benchmark.
- **Dynamic range compression / AGC**: same reasoning; peak normalization is the only
  optional, reversible gain stage.
- **Silence trimming of stored audio**: pauses are clinically relevant experimental metrics;
  stored recordings stay byte-identical. VAD only *skips generation* on clearly-empty input.

## Raw vs processed comparison (synthetic set)

VAD filtering changed no transcript text on speech samples (sentence/short identical)
while cutting silence from 38.3 s to 0.09 s. Volume normalization was not benchmarked
(kept off). Any future change here must re-run the parameter benchmark in
hallucination-control.md plus a human-speech set before shipping.
