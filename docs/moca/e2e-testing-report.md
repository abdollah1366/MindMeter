# E2E Testing Report (Phase 12 — actual executions)

Environment: production build on localhost:3101, STT :8791 (whisper small, inferenceReady),
CV :8792 (ready), in-app Chromium. Synthetic session labelled non-clinical; fixture deleted
afterwards (including its uploaded files).

## Executed flows

| Flow | Result | Evidence |
|---|---|---|
| Full assessment run (29 items) via UI clicks | PASS | DB: COMPLETED, 27 responses, completion COMPLETE |
| Trail Making interactive (10 taps in correct order) | PASS | raw.trail.sequence = [n1,alef,n2,beh,n3,peh,n4,teh,n5,seh], incorrect=0 |
| Cube (reference SVG shown in session, canvas drawn) | PASS | drawing record saved; stimulus meta stored |
| Clock (blank canvas, synthetic stroke) | PASS | drawing record saved |
| Naming (row of 3 experimental animals via session route) | PASS | stimulus meta: 3 canonical ids, mode=row; route 200 session / 404 no-session |
| Registration (3 trials separate) + delayed recall (cue stages) | PASS | separate records; recallDelayMs measured (46.6 s/47.7 s across runs) |
| Attention incl. vigilance tones | PASS after fix | audio-clock scheduling + wall-clock safety; previously hung (defect fixed) |
| Speech upload → STT → transcript | PASS | «سلام» exact, confidence 0.77, provider local-whisper |
| AI evaluation → specialist approve w/ reason | PASS | APPROVED score 1, review log created |
| Report preview (specialist) | PASS | demo banner, radar, print controls; load ~111 ms |
| STT killed mid-test → FAILED job | PASS | status FAILED, score null, response preserved |

## Not executed / not tested

- Browser microphone capture (headless denies mic → denied-fallback path verified only).
- Playwright viewport matrix (not installed; in-app browser has no viewport emulation).
- Physical devices (none available).
- Screenshots (tool requires a visible window; this environment's window was not visible —
  attempts recorded, DOM evidence substituted).
- Duplicate-save idempotency at UI level (covered by upsert unique constraint + unit tests).

## Bugs found & fixed during E2E

1. Vigilance interval cancelled by effect cleanup on `started` change → ref mirror fix.
2. Completion form dropped `trail`/`stimulus` fields → mapping fixed + re-verified in DB.
