# MoCA — Phase 2: Assessment UI and Digital Stimulus Engine

> **Renumbering note (2026-12):** a new 5-phase series superseded the phase numbering of
> this document. The current **Phase 2 (Digital assessment interface and stimulus engine)**
> is documented in [`phase-2-digital-interface.md`](./phase-2-digital-interface.md); the
> content below is kept as the record of the previous series' Phase 2 implementation.

**Scope:** Persian RTL assessment interface + reusable digital stimulus/drawing engine.
**Explicit non-goals (later phases):** session persistence, real stimuli, scoring display,
AI processing, reporting. Everything in Phase 2 runs **locally in the browser in demo mode**:
no data is saved to the server, no clinical score is produced, and clinical administration
remains disabled behind the Phase-1 license gate (`canAdministerMoca`).

Public demo entry: `/speech/moca/demo` (linked from the landing page's research/demo card).
Specialist monitoring: `/speech/moca/monitor` (admin or approved clinician only).

## 1. Screens (flow: `src/lib/moca/flow.ts` + `src/components/moca/MocaAssessmentFlow.tsx`)

| Step | Screen | Guard to advance |
|---|---|---|
| 1 | Welcome (خوش‌آمد) | always |
| 2 | Consent (رضایت آگاهانه) | explicit checkbox |
| 3 | Device compatibility (بررسی دستگاه) | report evaluated **and** ready (canvas + touch/fine pointer) |
| 4 | Microphone check (بررسی میکروفون) | live level observed → pass, or explicit skip (recorded in flow state) |
| 5 | Speaker check (بررسی بلندگو) | sample tone played **and** user confirms hearing it |
| 6 | Touch & drawing practice (تمرین لمس و نقاشی) | practice drawing captured |
| 7 | Execution (اجرای نمایشی) | walks all demo assets via the stimulus renderer |
| 8 | Completion (پایان) | demo-only summary counts; no score, no diagnosis |

Guards are pure (`canAdvanceMocaFlow`) and unit-tested; the stepper header shows all 8 stages.

### Elderly / cognitive-difficulty UX
- Large Persian typography (base 16–18px, headings 24–30px), high-contrast slate-on-white
  surfaces with the existing brand palette, minimal decoration inside task screens.
- Touch targets ≥ 48px (`min-h-12`/`min-h-14`), full-width primary actions on small screens.
- Responsive: single-column flow on phones, centered max-width cards on tablet/desktop.
- **Neutral feedback only** during execution («ثبت شد» chip): no correct/incorrect coloring,
  no hints, no answer-revealing clues. Point-connection feedback is limited to «نقطه‌ی بعدی».
- Back navigation at every step; stop/restart is always available on the completion screen.

## 2. Device checks (`src/components/moca/MocaDeviceChecks.tsx`)

- **Device compatibility:** touch, fine pointer, screen size, Web Audio, `getUserMedia` API,
  and Canvas are probed in-browser and scored by the pure `evaluateMocaDevice` evaluator
  (pass/warn/fail per item; `ready` requires Canvas + at least one pointing modality).
  A not-ready device blocks continuation with a plain-language explanation.
- **Microphone:** requests `getUserMedia({audio})`, shows a live RMS level meter while the user
  says «سلام». **No audio is recorded or stored.** Denial offers retry or an explicit
  "continue without microphone" path (flagged in flow state; persisted on the session in Phase 3).
- **Speaker:** plays a 880 Hz WebAudio tone (no media file needed); continuation requires the
  user to confirm hearing it.

## 3. Stimulus engine

### Renderer (`src/components/moca/MocaStimulusRenderer.tsx`)
One reusable renderer for every Phase-1 item kind, driven by a `MocaStimulusAsset`
(`src/lib/moca/assets.ts`):

| Kind | Rendering |
|---|---|
| `image-png` / `image-webp` / `image-svg` | `<img>` with Persian alt text and caption |
| `audio` | large play/pause control over an `<audio>` element |
| `text` | large centered RTL text block |
| `drawing` | interactive drawing canvas (below) |
| `point-connection` | tappable numbered dots with connecting lines (below) |

**Safety guard:** an asset placed in the `clinical` area that is *not* clinically usable
(`isClinicallyUsableStimulus` = valid + `AUTHORIZED` + approved + not generated) is **never
rendered** — the renderer shows a refusal message instead. Demo assets have `path = null` and
carry the explicit text «فاقد اعتبار بالینی».

### Drawing engine (`src/components/moca/MocaDrawingCanvas.tsx` + `src/lib/moca/drawing.ts`)
Pointer Events based (mouse/touch/pen), `touch-none` so drawing never scrolls the page:
- Captures per-stroke points normalized to 0–1 with **relative timestamps and pressure**
  (default 0.5 where hardware reports none), **pen lifts** as stroke boundaries.
- Eraser tool records separate `erase` strokes (when permitted); undo (history stack) and
  clear-all included; `setPointerCapture` failures are tolerated so drawing never aborts.
- Final capture exports the stroke list plus a white-background **PNG data URL**
  (`MocaDrawingCapture`), ready for `MocaDrawingRecord` persistence in Phase 3.
- Pure helpers: `normalizeDrawingPoint`, `computeDrawingStats` (draw strokes, pen lifts,
  erasures, points, duration), `validateMocaDrawingCapture` (bounds/monotonic-time checks).

### Point connection (`src/components/moca/MocaPointConnection.tsx`)
Numbered dots at asset-relative coordinates; tapping in order draws connecting SVG lines.
Wrong taps count as mistakes internally and only produce the neutral hint «نقطه‌ی بعدی را
انتخاب کنید» — sequence regularity is part of the task itself, so no extra clue is revealed.

## 4. Asset manifest & directories

Manifest fields per asset: `stimulusId`, `assessmentVersion`, `itemKey`, `kind`, `path`,
display width/height, `licenseStatus`, `approvedForClinicalUse`, `area`, `contentHash`
(SHA-256 hex), `generated`, `altTextFa` (+ `textFa`/`points` for inline kinds).
Validation (`validateStimulusAsset`) enforces: ID format, dimensions ≤ 4000px, hash format,
file path inside the asset's own area directory (no `..`, no backslashes), extension ↔ kind
match, and inline kinds (`text`/`drawing`/`point-connection`) must have `path = null`.

Directories (existing static-asset convention, `public/`):

| Area | Directory | Contents in Phase 2 |
|---|---|---|
| `clinical` | `public/moca-assets/clinical/` | empty (`.gitkeep`) — authorized stimuli only, imported later |
| `demo` | `public/moca-assets/demo/` | empty (`.gitkeep`) — demo stimuli are inline (`path=null`) |
| `practice` | `public/moca-assets/practice/` | `practice-shapes.svg` — colorful practice illustration |
| `interface` | `public/moca-assets/interface/` | empty (`.gitkeep`) — UI graphics |

**Generated-image guard (§10 of the spec):** `generated: true` assets can never validate with
`approvedForClinicalUse = true`, are never clinically usable, and `canPromoteStimulusToClinical`
always refuses them. Practice illustrations may be colorful; authorized clinical stimuli are
displayed exactly as stored — the renderer never recolors or substitutes them, and refuses to
render unapproved clinical-area assets at all.

> Security note for Phase 3: `public/` is world-readable. Before real clinical stimuli are
> imported, move the clinical area behind authenticated file serving (the `Upload` +
> `/api/files` route) — the manifest `path` contract stays the same, only the resolver changes.

## 5. Specialist monitoring interface (`MocaSpecialistMonitor.tsx` + `/speech/moca/monitor`)

Server-gated page (admin or approved clinician; everyone else gets 404). Shows session status
(from the Phase-1 state machine), progress, current domain/item, consent/mode metadata, and the
interruption flag when set. Status controls list **only legal transitions** and append to a
review log — in Phase 2 this drives a clearly-labeled demo snapshot; Phase 3 binds it to real
`MocaSession`/`MocaReviewLog` rows with server actions.

## 6. Accessibility & responsive testing

The project has no React component-test harness, so Phase-2 tests are pure-logic unit tests
(`scripts/test-moca.ts`, 33 total incl. Phase 1) covering: asset validation & generated-image
guards, path/extension/hash rules, demo-asset integrity, drawing normalization/stats/capture
validation, flow ordering + per-step guards, and device-evaluation outcomes (ready/warn/fail).
UI behavior was additionally verified manually in the browser (below). Contrast/typography
requirements are met structurally: slate-900 text on white, ≥48px targets, `aria-label`s on
canvas/dots/meter/progress elements, and visible focusable native buttons throughout.

## 7. Verification results (Phase 2)

- `npx tsc --noEmit` — clean. `npm run test:moca` — **33/33 pass**. `npm run test:research` — 26/26.
- `npm run build` — succeeds; routes `/speech/moca`, `/speech/moca/demo`, `/speech/moca/monitor`.
- Browser walkthrough (dev server): welcome → consent (checkbox gate) → device check
  (desktop: touch warned, pointer/canvas/WebAudio pass) → microphone (permission denied path →
  explicit skip) → speaker tone played + confirmed → practice (3 taps + drawing captured;
  a `setPointerCapture` robustness bug found & fixed during this test) → execution of all
  29 demo items incl. 3 drawing items → completion summary (29 answered, 3 drawings, no score).
- Monitor gate: patient session → 404; admin → monitor renders with only legal transitions
  (Pause/Interruption/Complete/Cancel from `IN_PROGRESS`).

## 8. Unresolved items (for Phase 3)

1. **Persistence:** demo flow state is browser-local. Phase 3 binds it to `MocaSession` +
   `MocaResponse`/`MocaDrawingRecord`/`MocaAudioRecording` via server actions and the
   `/api/files` MoCA kinds with session-based authorization.
2. **Real stimuli:** import authorized Persian content into the manifest (clinical area);
   until then execution remains the labeled demo walkthrough.
3. **Scoring presentation:** completion intentionally shows no totals in Phase 2; specialist
   review/finalization UI and AI evaluation workflow come next.
4. No schema changes were needed in Phase 2 (Phase-1 tables already cover persistence).
   Production update = pull + build + PM2 restart (no `db push` required for this phase —
   but the Phase-1 `db push` + seeds from `docs/moca/phase-1.md` §10 must have been applied).
