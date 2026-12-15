# Responsive Testing Report (Phase 13 — Playwright, actual runs)

Tooling installed this phase: `playwright` + Chromium headless shell. Script:
`scripts/e2e-viewports.mjs` (committed; re-runnable against a local server).
Screenshots: `docs/moca/screenshots/phase-13/` (intro + dashboard × 6 viewports).

| Viewport | Intro overflow | Dashboard overflow | Cover loaded | Console errors |
|---|---|---|---|---|
| Desktop 1920×1080 | 0 px | 0 px | ✓ 1200×800 | none |
| Laptop 1366×768 | 0 px | 0 px | ✓ | none |
| Tablet landscape 1024×768 | 0 px | 0 px | ✓ | none |
| Tablet portrait 768×1024 | 0 px | 0 px | ✓ | none |
| Mobile 390×844 | 0 px | 0 px | ✓ | none |
| Small mobile 360×800 | 0 px | 0 px | ✓ | none |

Login flow (admin) worked in every viewport context. These are **browser-emulation**
results (Chromium headless with viewport sizes) — they are not physical Android/iOS
device tests. Drawing-canvas and audio-control usability at small widths were only
code/DOM-verified (Phase 12 desktop run); touch/stylus hardware remains NOT_TESTED.
RTL rendering verified in all captures (Persian text, right-aligned layout, no overlap).
