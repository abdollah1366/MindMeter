# MoCA — Phase 13: Intelligent Specialist Dashboard, Cognitive Reporting and Longitudinal Monitoring

Baseline `0b2d4e3` preserved (154→157 moca tests). All clinical/research/remote/external-AI
flags unchanged and OFF. Local commit only — not pushed, not deployed.

## What was built/improved

1. **Specialist dashboard** (`/speech/moca/dashboard`): assigned sessions (ADMIN sees all)
   with patient, date, duration, content version, raw status + derived logical review state
   (AI processing / pending review / finalized), approved total when finalized (never 0 for
   missing), pending-AI and failed-transcription counts, interruption flags. Server-side
   pagination (25/page). Queries are batched (groupBy) — no N+1, no audio preloading.
2. **Domain profile** on the review page: raw/max per domain with descriptive
   percent-of-maximum bars (explicitly *not* percentiles); registration (max 0) shown only
   in the memory section, excluded from totals.
3. **Advanced audio review** (`MocaAudioReview`): play/pause, speed (0.75–1.5×), seek slider,
   duration, lazy waveform (decoded on first play only), STT confidence + VAD speech ms +
   quality-flag chips. Original audio immutable; transcript correction keeps the original
   machine transcript (Phase 4 behavior retained).
4. **Memory profile** section: per-trial registration records with timestamps, spontaneous
   vs cued recall stages, measured `recallDelayMs`, and deviation notes limited to
   missing/interrupted data (no invented protocol thresholds; compliance explicitly
   not verifiable without the authorized protocol text).
5. **Experimental metrics** section «شاخص‌های دیجیتال پژوهشی»: 10 dictionary-defined metrics
   computed only from actually-captured data (strokes, recordings, trail result, session
   times); missing = «—», never 0; never merged into the 30-point total; no brain-age or
   dementia-probability outputs anywhere.
6. **Longitudinal monitoring**: dashboard `?patient=` comparison using the existing
   longitudinal engine (version/mode/practice-effect flags), descriptive domain deltas,
   administration-version/mode columns; no equivalence assumed across versions/modes and
   no RCI without validated reliability inputs.
7. **Reports**: specialist report now includes administration/stimulus presentation summary
   (from stored stimulus metadata) and a memory-profile line; patient/research views
   unchanged in their restrictions. Print/PDF via the existing engine.
8. **AI drafting**: interpretation drafts now state reviewed vs unreviewed item counts;
   deterministic templates only, approval-gated as before, no external AI.
9. **Upload hardening (F3 remediated):** recordings route now reads the body through a
   bounded stream reader (`readBodyWithLimit`, hard byte cap with early abort) instead of
   trusting Content-Length + full buffering; admin SVG uploads are sanitized before write
   (hash computed over the sanitized bytes).
10. **Responsive verification (new):** Playwright (installed this phase) ran 6 viewports
    (1920/1366/1024×768/768×1024/390/360) against intro + dashboard:
    **zero horizontal overflow everywhere, cover image loads, zero console errors**,
    12 screenshots in `docs/moca/screenshots/phase-13/`. This is viewport emulation,
    not physical-device testing (still NOT_TESTED).

## Defects found in this phase (fixed)

- Dashboard/review integration gaps listed above were missing features, now implemented.
- No regression in Phase-12 behavior: full-run evidence from Phase 12 stands (trail/cube/
  naming persistence, vigilance hang fix, STT failure honesty) and suites stayed green.

## Tests

moca **157/157** (+3: experimental metrics, memory profile, bounded body reader) ·
research 26/26 · STT python 7+1skip · CV 6+1skip · tsc clean · build pass ·
Playwright viewport matrix PASS (6/6, screenshots saved) ·
assets:check unchanged (21 AVAILABLE / 25 UNAUTHORIZED clinical).

## Readiness

Technical PASS · UI PARTIAL (desktop+emulated viewports verified; physical devices
NOT_TESTED) · Deployment PARTIAL (package ready, not deployed) · Security PASS-with-residuals
(F3 closed; LOW residuals remain) · Research PARTIAL (infrastructure ready, zero human data) ·
**Clinical BLOCKED** (licensing, human validation, ethics, device matrix, security sign-off).
