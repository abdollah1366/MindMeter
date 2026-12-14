# MoCA Required Image Assets — Inventory (Phase 6 Audit)

Verified against disk + `src/lib/moca/assets.ts` + `src/lib/moca/content.ts` on 2026-12-14.
License model: `MocaLicenseStatus = DEMO_ONLY | PENDING | AUTHORIZED | REVOKED`
(`src/lib/moca/content.ts:23`). Only manifest in code: `fa-demo-1.0.0` (DEMO_ONLY,
`approvedForClinicalUse:false`, all `stimulusRef:null`).

Asset areas (`src/lib/moca/assets.ts:16-23`): `clinical/`, `authorized/`, `demo/`,
`practice/`, `interface/` under `/moca-assets/`. Allowed formats: PNG/WebP/SVG images,
audio, text, drawing, point-connection (`assets.ts:29-36`).

## 1. Files that exist on disk (complete inventory)

| Asset ID | Filename | Intended use | Dimensions | Format | Background | Classification / license | Status |
|---|---|---|---|---|---|---|---|
| `moca-practice-shapes-v1` (`PRACTICE_ILLUSTRATION_ASSET`, assets.ts:207) | `public/moca-assets/practice/practice-shapes.svg` (829 B) | Practice touch/drawing familiarization only | 800×450 (declared = viewBox) | SVG | file paints `#fef9c3`; declared metadata corrected to `#fef9c3` in Phase 6 (was `#ffffff`) | Non-clinical, DEMO_ONLY, practice-only, generated | ✅ EXISTS |
| `moca-interface-cover-v1` (`INTERFACE_COVER_ASSET`, assets.ts:226) | `public/moca-assets/interface/moca-cover.svg` (2688 B) | Intro-page cover illustration (UI only, never a stimulus) | 1200×800 | SVG | `#ffffff` (declared = file) | Non-clinical, DEMO_ONLY, interface-only, generated | ✅ EXISTS (hand-authored SVG; owner artwork may replace it) |
| `moca-practice-points-v1` (`PRACTICE_POINT_ASSET`, assets.ts:245) | — (no file; inline relative coords) | Unscored practice point-connection (runtime SVG) | 1200×900 logical | point-connection | `#ffffff` | Non-clinical, DEMO_ONLY, practice | ✅ runtime-only by design |

No other MoCA images exist under `public/`. `clinical/`, `authorized/`, `demo/` contain only
`.gitkeep`. There are **no** MoCA PNG/WebP/JPG stimuli and **no** audio files under `public/` at all.

## 2. Referenced but intentionally absent

| Asset ID | Filename | Use | Status |
|---|---|---|---|
| `moca-guard-demo` (`GUARD_DEMO_ASSET`, preview/page.tsx:31) | `/moca-assets/clinical/guard-demo.png` | Specialist-preview fixture proving the renderer refuses non-authorized clinical assets | ⛔ Must never exist/render; renderer blocks before `<img>`. Absence is correct. |

Note: all declared assets have `contentHash: null`; `verifyStimulusAssetHash` returns false
without a registered SHA-256 (assets.ts:302). Clinical promotion requires AUTHORIZED +
license reference + hash and rejects generated assets.

## 3. Demo stimulus registry (29 items — no files, by design)

`DEMO_STIMULUS_ASSETS` (assets.ts:183): every item `path:null`, 1200×800, `#ffffff`,
DEMO_ONLY, non-clinical, `permittedUsage:["demo"]`. Drawing-kind (3, rendered as canvas):
`trail-making-b`, `cube-copy`, `clock-drawing`. Text-kind (26): naming×3, registration×3,
attention×4 (`digit-span-forward/backward`, `vigilance-tap`, `serial-seven`), language×3,
abstraction×2, delayed-recall×5, orientation×6. **No future clinical filename is declared in
code for any item** (`stimulusRef:null`, content.ts:56) — clinical filenames must come from
the licensed manifest import, never invented here.

## 4. Missing non-clinical illustrations the owner may provide (with generation prompts)

These are guidance/interface illustrations only — never scored stimuli. Suggested drops:
`public/moca-assets/interface/` (WebP preferred) + registration in `assets.ts`.

1. **Microphone guide** (`microphone-guide.webp`, ~1000×750, white bg):
   "Friendly flat illustration, a hand holding a smartphone with a large microphone icon and sound waves, soft teal and coral palette, clean white background, no text, no letters, simple shapes, suitable for elderly users, instructional UI illustration"
2. **Drawing guide** (`drawing-guide.webp`, ~1000×750):
   "Flat instructional illustration of a hand drawing a simple house with a stylus on a tablet, dotted guide lines, soft teal and coral palette, white background, no text, minimal clean vector style"
3. **Point-connection guide** (`points-guide.webp`, ~1000×750):
   "Flat illustration of numbered circles connected by a dashed path in zigzag order, a finger tapping the next circle, soft teal and coral palette, white background, numbers only, no words"
4. **Speaker/headphone check** (`speaker-guide.webp`, ~1000×750):
   "Flat illustration of over-ear headphones with sound waves and a check mark, soft teal and coral palette, white background, no text, simple friendly vector style"
5. **Cover artwork replacement** (`moca-cover.svg` successor, 1200×800):
   "Colorful friendly illustration of a human brain formed by puzzle pieces, speech bubble, clock and lightbulb motifs around it, flat vector, teal green gradient background, no text, warm and calm, homepage hero illustration"

## 5. Clinical image stimuli — BLOCKED (not missing files to invent)

When licensed content is imported, each AUTHORIZED stimulus must arrive with: filename inside
its own area folder, format/dimensions per the licensed protocol, background per protocol,
SHA-256 hash, license reference. **Do not create** clock/cube/naming pictures from AI
generation for scoring: that would be unauthorized clinical content. Status: BLOCKED on
licensing (see licensing.md).
