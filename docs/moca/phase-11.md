# MoCA — Phase 11: Persian Audio Engine, Interactive Stimuli and Deployment Asset Readiness

Baseline `8e35da7` preserved. Clinical/research/remote/external-AI flags unchanged (all off
by default as before). Committed locally only — **not pushed, not deployed**.

## 1. Source rescan (Moca/)

Same 12 PNGs as Phase 10 — **no new PDF and no supplied cube SVG appeared**. Timestamps on
animal/cube files changed today (re-exports) but content classification is unchanged.
Downloads contains only duplicate cube files; the Desktop PDF is a user guide
(`راهنمای کاربران`), not the Persian MoCA form. ⇒ Trail Making extraction stays **BLOCKED**
(no reference geometry exists to extract; nothing was invented).

## 2. Cube

No supplied SVG to compare against. Phase-10 reconstructed SVG (measured from the supplied
PNG: 8 vertices, 12 edges) remains the only SVG, status RECONSTRUCTED/NOT_VALIDATED.
Both versions are preserved: our SVG + PNG/WebP fallback in private storage.

## 3. Seven non-clinical MP3s — generated locally (not faked)

Piper `fa_IR-amir-medium` (adult male, local) synthesized the seven registry scripts
(same texts as `NONCLINICAL_AUDIO_SCRIPTS`); masters kept private in
`uploads/moca-audio-masters/`; deliveries standardized with bundled FFmpeg to MP3 mono
44.1 kHz 128 kbps with loudnorm −16 LUFS/−1.5 dBTP. Measured delivery peaks −1.9 dB
(no clipping), mean volume −16…−18 dB, durations 9.1–17.5 s. Inventory with SHA-256:
`docs/moca/audio-inventory.json`. `moca:assets:check` now reports **21 AVAILABLE**
(7 interface WebP + 2 SVG + 7 MP3 + 5 experimental), 0 MISSING non-clinical,
25 UNAUTHORIZED clinical identifiers.

## 4. Audio engine

- Scheduler: vigilance tones now scheduled on the AudioContext clock (all oscillators placed
  on the audio timeline at start), events logged (`playback-started/tone-presented/
  playback-completed/playback-interrupted`), tab-hidden suspension flagged as technical
  failure — never a cognitive error. ISI/timing parameters unchanged (demo protocol values).
- Playback/recording coordination kept from the runtime state machine (record only after
  instruction completes) + `echoCancellation` on the mic constraint (Phase 11 addition).
- Empty-recording protection: VAD fast path (Phase 8) + recorder quality flags compose;
  originals always preserved.
- STT integration unchanged (VAD, flags, timeout, retry/backoff, concurrency gate, routing
  disabled by default).

## 5. Memory timing audit

Findings: verbal records carried **no timestamps**, so recall delay was unmeasurable.
Fixed: every verbal record now stamps `recordedAt` (ISO, wall clock at submit); the save
action computes `recallDelayMs` = spontaneous recall − last registration trial and stores it
on the delayed-recall response. Registration trials remain separate records, never added to
the 30-point total (registration maxScore=0). Refresh mid-flow still restarts the demo flow
(pre-existing limitation; timestamps survive component remounts within a run, which is
where the delay is measured). Cue stages remain separate records.

## 6. Private asset deployment package

`scripts/package-private-assets.py` builds `dist/moca-private-assets.zip` (12 files:
5 experimental stimuli + 7 public interface WebPs + MANIFEST.json with SHA-256) and
`--verify` re-checks every hash (verified OK this phase). Patient recordings are excluded
by construction (only the two asset trees are collected); protected files can never land
under public paths (refusal guard). `dist/` is gitignored. See private-asset-deployment.md.

## 7. Tests (actual)

moca **152/152** (+3 Phase-11: MP3 registry completeness + sniff, tone-schedule determinism,
recordedAt validation) · research 26/26 · STT python 7+1skip · CV 6+1skip · tsc clean ·
build pass · assets:check 21 AVAILABLE · package verify OK.

Browser/device: desktop flow re-verified in Phase 10 (cover loads, stimulus route matrix);
mobile/tablet/physical devices NOT_TESTED (unavailable here) — no device claims made.

**Blockers unchanged:** licensed content, human speech benchmark, device matrix, security
sign-off, Trail reference. Commit is local-only per brief.
