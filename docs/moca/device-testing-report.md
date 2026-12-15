# Device Testing Report (Phase 12)

Distinction enforced: **simulated/browser evidence is never recorded as physical-device PASS.**

| Environment | Evidence level | Result |
|---|---|---|
| Desktop Chromium (in-app, ~desktop viewport) | real browser run | flows PASS (see e2e-testing-report.md); mic denied-fallback PASS; TTS-failure fallback PASS; drawing via synthetic pointer events PASS |
| Windows desktop (host OS) serving the app | server only | PASS (services healthy) |
| Android phone / tablet | — | NOT_TESTED (no device/emulator available) |
| iPhone / iPad | — | NOT_TESTED |
| Firefox / Edge / Safari | — | NOT_TESTED (not installed/run here) |
| Touch / stylus hardware | synthetic PointerEvents only | PARTIAL (code paths exercised; hardware NOT_TESTED) |
| Mobile/tablet viewports (390/768/1024/1366/1920) | no viewport emulation available (Playwright not installed) | NOT_TESTED |

Registry (`MocaDeviceTest`) therefore contains **no PASS rows** from this phase; the
desktop-browser evidence above is documented here rather than entered as device PASS.
Release gate requires physical runs per combination before any clinical pilot.
