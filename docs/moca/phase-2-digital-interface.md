# MoCA — Phase 2 (Digital Series): Assessment Interface and Stimulus Engine

> Renumbering note: an earlier 5-phase series (core → UI → verbal → AI → workflow) already
> shipped milestones in `phase-1.md`…`phase-5.md` and `technical-documentation.md`. This new
> 5-phase series re-plans the same program; **this document is the new Phase 2** and supersedes
> the interface/stimulus parts of the old `phase-2.md` (kept in git history). Phase 1 of the
> new series = the existing core architecture/scoring implementation, re-verified at the
> start of this phase (schema valid, demo version + 29 items present, 82/82 tests green).

**Scope:** Persian RTL introduction page, pre-assessment device-check wizard, fullscreen
execution interface with per-domain task components, drawing engine, point-connection engine,
image stimulus engine, versioned asset manifest, accessibility, specialist preview.
**Non-goals:** no Phase-3 speech processing changes, no deployment, no clinical-readiness claims.

## 1. Introduction page (`/speech/moca`)

Professional Persian RTL page: exact title «ارزیابی شناختی مونترال (MoCA)», subtitle
«غربالگری هوشمند عملکردهای شناختی», duration/equipment/conditions/privacy/supervision sections,
domain table (no scored items exposed), license-gated mode cards, and a prominent start button
into the demo flow (clinical start remains disabled with reasons). The owner-provided brain
illustration was not present in the repo/Downloads and image generation was unavailable
(empty balance), so the cover is a hand-authored SVG interface illustration
(`public/moca-assets/interface/moca-cover.svg`, asset `moca-interface-cover-v1`,
`generated: true`, interface usage only — it can never become a clinical stimulus).

## 2. Pre-assessment device-check wizard

Existing flow steps (welcome → consent → device → mic → speaker → practice) were upgraded:

- **Network status** added to the device evaluator (`online` signal; offline = yellow warning,
  execution remains locally possible — never a failure that blocks practice).
- **Background-noise measurement** in the mic check: noise floor tracked after the first
  800 ms; a sustained floor ≥ 0.25 raises a yellow warning («صدای محیط نسبتاً زیاد است») without
  blocking. Recording quality itself is measured per-response by the Phase-3 recorder analysis.
- Speaker tone, touch/drawing practice (incl. the new point-connection practice), large Persian
  instructions, and green/yellow/red status badges throughout. Practice is never scored.

## 3. Execution interface (`MocaExecutionScreen` + `components/moca/tasks/`)

Fullscreen-capable (Fullscreen API with graceful fallback), one item per screen, neutral
light background, no navigation/ads/scores/hints, neutral «ثبت شد» feedback only, next-asset
preloading, and a permitted-timer only where the protocol has one (fluency countdown inside
the recorder). Separate components per domain, dispatched by `MocaDomainTask` in the exact
manifest administration order (visuospatial/executive → naming → registration → attention →
language → abstraction → delayed recall → orientation):

| Domain | Component | Notes |
|---|---|---|
| A Visuospatial/Executive | `VisuospatialTask` | drawing canvas (correction **disabled** in execution) or point-connection |
| B Naming | `NamingTask` | verbal task wrapper |
| C Registration | `RegistrationTask` | 3 learning trials in sequence, stored separately, unscored |
| D Attention | `AttentionTask` | verbal items + demo vigilance tap task |
| E Language | `LanguageTask` | repetition + 60 s fluency |
| F Abstraction | `AbstractionTask` | verbal wrapper |
| G Delayed recall | `DelayedRecallTask` | spontaneous first; optional cued second record; targets never displayed |
| H Orientation | `OrientationTask` | verbal wrapper |

## 4. Digital drawing engine

Pointer Events canvas with DPR correction, normalized coordinates, stroke timestamps,
pressure (0.5 default when unsupported), pen-lift stroke boundaries, duration, PNG export
(white-composited), JSON stroke capture, and specialist replay (`MocaDrawingReplay`).
Correction affordances (erase/undo/clear) are **protocol-gated props**: practice allows them,
execution drawing tasks disable all three (`allowErase/allowUndo/allowClear=false`).
No snapping, smoothing-to-template, autocomplete, or auto-improvement exists anywhere —
strokes are stored and replayed exactly as drawn. `setPointerCapture` failures are tolerated
(found via browser test in the previous series, retained here).

## 5. Point-connection engine

Reusable component recording selected point IDs, the connection sequence, per-tap normalized
coordinates with timestamps, corrections (wrong taps), and completion. **The correct next
point is never highlighted** (all unconnected points share one style — a Phase-2-old highlight
was removed for this spec), and wrong taps never block progress. A colorful-free demo practice
asset (`PRACTICE_POINT_ASSET`) exercises it in the practice step.

## 6. Image stimulus engine & directories

Renderer (`MocaStimulusRenderer`) supports PNG/WebP/SVG with fixed aspect-ratio containers
(from manifest dimensions), manifest background color (default white), optional controlled
display duration (auto-hide with a neutral placeholder), and preload collection
(`collectStimulusPreloadUrls`, used for the next execution item). Hash verification helpers
(`computeAssetContentHash`/`verifyStimulusAssetHash`, SHA-256 via SubtleCrypto) back the
manifest contract; runtime verification against fetched bytes is available for Phase 3+.

Directories (existing `public/` convention): `public/moca-assets/{clinical,authorized,demo,practice,interface}/`.
`authorized` is the Phase-2-spec name for the clinical area (kept alongside `clinical` for
Phase-1 path compatibility; both are treated identically by validation and the renderer guard).
Suggested interface names are honored where applicable (`moca-cover.svg` in interface;
guide/complete illustrations remain future interface assets, not clinical stimuli).
Generated imagery (cover/practice) is restricted to interface/practice/demo usage by
validation: `generated: true` forbids clinical approval and `permittedUsage: ["clinical"]`.

## 7. Content manifest (extended)

`MocaStimulusAsset` now carries `backgroundColor` and `permittedUsage`
(`clinical|demo|practice|interface`); `toStimulusAssetJson` emits the exact spec fields
(`asset_id`, `assessment_version`, `asset_type`, `file_path`, `content_hash`,
`display_width/height`, `background_color`, `license_status`, `clinical_approval`,
`permitted_usage`). Unauthorized assets are rejected in clinical mode at three layers:
manifest validation, `canPromoteStimulusToClinical`, and the renderer's refusal branch
(demonstrated live on the preview page).

## 8. Accessibility

WCAG-oriented contrast (slate-900 on white), large text, ≥48px targets, native buttons
everywhere (keyboard reachable), ARIA labels/live regions on meter/progress/canvas,
tablet+desktop responsive layouts, and `prefers-reduced-motion` support scoped to `.moca-root`
(globals.css). Accessibility features never alter task difficulty: no hints, no next-point
highlighting, no timing changes were introduced for accessibility anywhere.

## 9. Specialist preview (`/speech/moca/preview`)

Specialist-only (admin or approved clinician; patients get 404 — verified). Shows the eight
domain components and administration order, the embedded device-compatibility check, a live
renderer-guard refusal demo, and the full asset registry (license/approval/hash per asset).
Patient mode (`/speech/moca/demo`) is a separate route with no shared mutable state.

## 10. Testing

`npm run test:moca` — **89/89 pass** (Phase-2-digital adds 7: authorized-area equivalence,
permitted-usage/generated rejection, background-color validation, manifest JSON shape,
SHA-256 known-vector + verify, preload URL collection, network device item).
`tsc --noEmit` clean; `npm run test:research` 26/26; `npm run build` OK with the new
`/speech/moca/preview` route. Browser verification: landing (cover loads, subtitle/equipment/
privacy/supervision/start present, no console errors); demo flow consent→device (network item
pass)→mic→speaker→practice (tap + drawing + point practice)→execution items 1–3 drawing
**without** erase/undo/clear and with fullscreen button→item 4 naming verbal task with
instruction player/recorder; preview gate (non-specialist 404, admin renders with guard refusal).

Harness limitations (honest): no viewport/device emulation or real microphone in the in-app
browser — touch/stylus paths were exercised via dispatched PointerEvents and the mic-denied
path; responsive layout is verified by construction + build. Hash *runtime* verification
against downloaded bytes is implemented as a helper; wiring it into the renderer fetch path
belongs with real stimulus import (Phase 3+).

## 11. Interfaces prepared for Phase 3 (speech processing)

- `MocaStimulusResponse.pointConnection` / domain-task results carry full tap sequences for scoring.
- `MocaDomainTaskResult.verbalRecords` feeds the Phase-3 controller/AI pipeline unchanged.
- Device-check now reports network + noise floor, giving Phase 3 its technical-failure inputs.
- Asset manifest `permittedUsage` + hash verification ready for authorized stimulus import.
- Execution screen preload + fullscreen container ready for timed auditory presentation.

## 12. Unresolved issues

1. Owner-provided cover illustration was not found in repo/Downloads and generation was
   unavailable (empty balance) — hand-authored SVG cover ships instead; replace the file at
   the same path when the owner's artwork is supplied (asset id/hash then updated).
2. Guide/complete interface WebPs (`microphone-guide.webp`, etc.) not created — text-based
   guidance ships instead; names reserved in the interface directory convention.
3. Real execution persistence still binds in the clinical workflow (Phase 5-old series)
   rather than inside this demo flow — by design; demo execution remains local-only.
4. No deployment performed (per instructions); production still needs the Phase-1-old
   sequence (db push + seeds) if not yet applied, then pull/build/restart.
