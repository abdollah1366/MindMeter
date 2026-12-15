# Remaining Blockers (Phase 12)

## Licensing / content
- No authorized Persian MoCA content or license (demo manifest + owner-supplied experimental
  reconstructions only). All naming/cube/trail stimuli are experimental, NOT_VALIDATED.
- Reference PDF (7.1 form) is private reference material — its presence does not grant
  digital-adaptation or commercial rights.

## Validation
- No human Persian speech recordings (benchmark BLOCKED; synthetic TTS only).
- No paired clinical validation data (paper vs digital vs AI) — statistics implemented, zero records.
- No test–retest dataset; SEM/RCI computable only when real reliability data exist.
- Naming row-vs-sequential equivalence untested; cube geometry verified only vs supplied PNG/SVG.

## Devices / browsers
- Physical Android/iOS/tablet and Firefox/Edge/Safari: NOT_TESTED.
- Playwright viewport matrix not run (not installed; no emulation in in-app browser).

## Clinical/regulatory
- Ethics approval, protocol approval, security sign-off: none recorded (mechanisms exist).
- Clinical release gates 1–9 BLOCKED (see clinical-release-gates.md); only the specialist
  workflow gate passes.

## Technical residuals
- Monitor deviation-entry remains demo-only; UI does not auto-trigger transcription from the
  recorder button itself (pipeline triggers on upload/save — same outcome, documented).
- Upload pre-parse buffering residual (Phase 6 F3, MEDIUM, authenticated-only).
- Degenerate-audio STT latency (silence fixed by VAD; repetition loops still 20–28 s).
- Screenshots unavailable in this environment (visible-window requirement).

None of the above block the non-clinical beta; all of 1–4 + security sign-off block clinical use.

## Phase 13 addendum

- Upload-buffering MEDIUM (Phase 6 F3) is **closed** (bounded streaming reader).
- Playwright viewport emulation passes at 6 sizes; physical Android/iOS/Firefox/Edge/Safari
  remain NOT_TESTED and still gate any clinical pilot.
- Specialist dashboard, audio review, memory profile, experimental metrics, and longitudinal
  comparison are implemented; no new clinical claims were introduced.
