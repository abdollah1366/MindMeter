# MoCA — Phase 12: Full Functional Testing, Reference Integration and Clinical Workflow Verification

Baseline `dc54c26` preserved. This phase actually ran the whole product in a real browser
against real services (Whisper small + CV + Next production build), fixed the defects it
exposed, and classified readiness honestly. Local commit only — **not pushed, not deployed,
no clinical/research/remote flags enabled**.

## 1. Reference blockers resolved (partially) and Trail Making implemented

New files appeared in `Moca/` on 2026-12-15 and were inspected by content:
- `39fad6b27773e754a1264ead60a8de74 (1).pdf` — the Persian MoCA 7.1 form (1 page A4,
  InDesign 2009, title *Moca-farsi-final*). Copied **privately** to
  `uploads/moca-authorized/reference/moca-fa-7.1.pdf` (SHA-256 recorded in
  trail-geometry.ts); never serves publicly.
- `moca-cube.svg` (640²) — owner-supplied cube (back 52,50–460,464; front 176,178–584,592).
  Compared with the Phase-10 reconstruction: same topology, vertices within ~2% after
  normalization. Both preserved privately; token `cube1` now serves the supplied SVG,
  `cube2` the reconstruction, `cube3` the PNG WebP. Neither is classified official/clinical.

Trail geometry extracted from the PDF (300 dpi render, Hough circles + text-span label
matching ≤2.3 pt): 10 nodes — ۱(424.7,203.9) آ(488.9,143.4) ۲(523.2,188.9) ب(476.5,187.7)
۳(522.6,251.1) پ(422.9,276.1) ۴(465.6,241.6) ت(393.6,242.4) ۵(384.6,177.1) ث(425.2,143.4),
radii 9.4–11.3 pt. Demonstration links on the form: ۱→آ→۲. Start=۱, End=ث.
Versioned geometry lives in `src/lib/moca/trail-geometry.ts`; interactive SVG component
(`MocaTrailMaking`) records sequence, per-selection monotonic times, incorrect taps,
corrections (undo), freehand path points, path length, pointer types — with **no hints,
no color-coded answers, no snap/correction**. Wired into the scored run only inside an
authorized session; demo (no session) keeps the previous canvas behavior.

## 2. Defects found by E2E and fixed

1. **Vigilance task hung forever in headless/backgrounded browsers.** Root cause: the
   `useEffect(..., [started])` cleanup cancelled the tick interval via `clearTimeout`.
   Fixed with a ref mirror + wall-clock safety finish; interval now survives state changes.
2. **Trail result was dropped at save time.** The completion form's JSON mapping omitted
   `trail` and `stimulus` (found by DB inspection after a full run). Form fixed; re-run
   verified: trail sequence/naming stimulus metadata persisted.
3. **Naming stimulus route initially 404 for a legit session** — cause was a stale browser
   login, not the route; after re-login: session fetch 200, no-session 404, admin preview 200.

## 3. Actual browser E2E (synthetic session, labelled non-clinical)

Full run through the real UI (no DB seeding of responses): welcome→consent→device checks
(mic denied fallback)→practice→**Trail (10 taps accepted)**→cube (reference shown, canvas
drawn)→clock→naming (row of 3 animal images via session route)→registration→attention
incl. vigilance (audio-clock scheduling completed)→language/abstraction→delayed recall
(cue stages separate)→orientation→save. DB afterwards: COMPLETED, **27 responses**,
**2 drawing records**, trail raw sequence correct (10/10, completion 4.1 s in final run),
`recallDelayMs` measured from real stamps (46.6 s).

Speech: browser-uploaded Persian «سلام» WAV → VAD → Whisper → transcript «سلام»
(confidence 0.77) stored on naming-1; evaluation created (demo rubric → suggested null,
honest), specialist approved score 1 with reason note → APPROVED + review log.
Failure injection: STT killed mid-test → next recording went PROCESSING→FAILED after
retries, **score stayed null and response preserved** (never a cognitive error).

Report: specialist preview renders with DEMO_ONLY banner, radar profile, print/PDF
controls; patient-view guard (Phase 10/11) unchanged.

## 4. Test tally

moca **154/154** (+2 Phase-12: trail geometry, supplied-cube token) · research 26/26 ·
STT python 7+1skip · CV 6+1skip · tsc clean · build pass.
Screenshots: **failed in this environment** (in-app browser window not visible —
`browser.screenshot` requires a visible tab); DOM evidence (image natural sizes, zero
console errors) recorded instead. No screenshot files were fabricated.
Responsive viewports & physical devices: NOT_TESTED (no Playwright/viewport emulation or
hardware available here; desktop only).

## 5. Readiness (detail in release-readiness.json)

Technical PASS (demo pipeline) · UI PARTIAL (desktop verified; mobile/tablet NOT_TESTED) ·
Deployment PARTIAL (package+PM2 ready, not deployed) · Security PASS-with-residuals
(Phase 6–11 fixes intact; upload-buffering residual stands) · Research PARTIAL
(infrastructure ready, zero human data) · **Clinical BLOCKED** (licensing, human
validation, ethics, device matrix, security sign-off all absent).
