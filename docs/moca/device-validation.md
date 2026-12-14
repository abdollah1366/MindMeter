# Device Validation Registry (Phase 9)

Registry model: `MocaDeviceTest` — one row per device-class × browser, each capability
PASS/FAIL/NOT_TESTED (mic, playback, touch, canvas, network recovery, RTL), recorded only
from an actual test by a named tester (`/speech/moca/research` form).

## Current truthful state (2026-12-14)

| Device | Browser | Evidence | Status |
|---|---|---|---|
| Windows desktop (this dev host) | Chrome (in-app Chromium) | Phase 6–9 browser runs: full flow, drawing via synthetic pointer events, mic-denied + TTS-failure fallbacks, RTL rendering | mic/playback/touch/canvas/RTL: PARTIAL (simulated input, no real microphone); all other combos NOT_TESTED |
| Android phone/tablet, iPhone, iPad | — | no physical devices available | NOT_TESTED |
| Firefox / Edge / Safari (any device) | — | not run | NOT_TESTED |

Simulated-viewport results are never recorded as physical-device PASS rows by the system;
a human must run the real test and record PASS/FAIL per capability (notes field for
device model/OS/version). Release gate: minimum set in clinical-release-gates.md must be
PASS on physical hardware before any clinical pilot.
