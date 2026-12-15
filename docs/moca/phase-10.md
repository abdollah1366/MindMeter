# MoCA — Phase 10: Multimedia Asset Integration & Visual Stimulus Engine

Owner-supplied originals inspected in `Moca/` (12 PNGs, ~1.5–2.3 MB each; cube PNG 24 KB;
**no SVG and no reference PDF were in that folder** — a Downloads PDF was not used).
Originals are never modified; optimized copies were produced by
`scripts/optimize-moca-assets.py` (Pillow; Sharp also present in node_modules but Pillow
was used for the batch pipeline). Machine inventory: `docs/moca/asset-inventory.json`.

## Classification (content-verified by reading every image)

| Source file | Content | Registered asset | Storage |
|---|---|---|---|
| Color-Coded Human Brain Anatomy.png | colorful brain, white bg | `moca-cover-webp` 1200×800 | public interface |
| Teal Studio Microphone with Sound Waves.png | studio microphone icon | `microphone-guide` | public interface |
| Teal Speaker with Radiating Sound Waves.png | speaker icon | `speaker-guide` | public interface |
| Stylus Drawing a Blue Wave.png | stylus drawing a generic wave | `drawing-guide` (no scored shape shown) | public interface |
| Tap the Teal Dot.png | finger tapping colored dots | `touch-guide` | public interface |
| Persian Attention Test Interface.png | tablet UI mock, Persian text, letter-tap target | `attention-guide` (intro/preparation only — contains sample task UI) | public interface |
| Brainpower Checklist Timer.png | checklist + stopwatch + brain | `assessment-complete` | public interface |
| Digital Cube Assessment Interface.png | tablet drawing a cube with stylus | **not integrated** (shows a solved cube mid-draw; duplicate of drawing-guide concept, would hint the scored shape) | kept unclassified in inventory |
| lion.png / rhinoceros.png / camel.png | side-profile color animals, white bg, no labels | `moca.naming.{lion,rhinoceros,camel}.color.v1` | **private** `uploads/moca-experimental/naming/` |
| moca-cube.png | wireframe cube line drawing | `moca.visuospatial.cube.v1` (+ vectorized SVG) | **private** `uploads/moca-experimental/visuospatial/` |

## Optimization results (actual)

- Interface WebPs: ~54–84 KB each (from ~1.5–1.8 MB PNGs), aspect preserved, EXIF stripped,
  white backgrounds kept. Registered names already existed in `multimedia.ts`, so the
  fallback UI now resolves to real files (`moca:assets:check`: AVAILABLE 14, MISSING 7
  non-clinical MP3s, UNAUTHORIZED 25 clinical audio identifiers).
- Animals: normalized onto a shared 1400×1050 white canvas (padding only — no crop/stretch,
  anatomy untouched), WebP q90.
- Cube: PNG → WebP q95; SVG **generated from measured geometry**: 10 corner candidates from
  the PNG were template-fitted to the best two-squares+corners partition (8 true vertices,
  12 edges, same proportions as the source PNG). No reference PDF existed to compare against,
  so cube geometry is verified against the supplied PNG only — status remains
  NOT_VALIDATED experimental.

## Integration

- **Interface**: cover WebP on the intro page (verified loading, natural 1200×800, zero
  console errors); mic/speaker guides in device checks; completion illustration in the
  flow completion step; drawing/touch/attention guides registered for practice screens.
- **Naming**: `NamingTask` shows the three experimental animals from the session-scoped
  stimulus route — default `row` mode matching the reference layout (order lion→rhino→camel),
  `sequential` mode available for research only and never claimed equivalent. Opaque tokens
  (s1/s2/s3) keep animal names out of URLs/DOM/alt text. Stimulus metadata (ids, mode,
  version) is stored with each saved response; scores stay null until specialist review;
  recording failures remain technical flags, never cognitive errors.
- **Cube**: `VisuospatialTask` shows the reference cube (SVG preferred via token `cube1`)
  above the blank canvas **only** inside an authorized session; no grid/snap/feedback.
  Existing TS cube analyzer + optional Python CV remain the specialist-review path.
- **Clock**: unchanged blank canvas (no predrawn circle/numbers/grid) — verified in code.
- **Trail Making**: BLOCKED as an official stimulus — no reference PDF/layout was supplied
  in `Moca/`, so no coordinates/labels were invented. The interactive point-connection
  component remains practice/demo-only; the scored trail item stays the existing canvas task.

## Registry & security

New experimental entries carry `sourceType`, `assetCategory`, `presentationMode`,
`clinicalApproved:false`, `researchApproved:false`, `validationStatus: NOT_VALIDATED`.
Experimental files live only under `uploads/moca-experimental/` and are served exclusively
by `GET /api/moca/stimulus/[token]?sessionId=…` (session-authorized or ADMIN preview),
with SVG sanitization (`sanitizeSvg`: scripts/handlers/external refs stripped), no-store
caching, and audit logging. Verified live: session fetch 200 (webp/svg), no-session 404.

## Database changes

None this phase (no Prisma schema changes; registry is code-versioned, files resolve via
the existing multimedia manifest/check tooling).

## Tests

moca suite **149/149** (4 new Phase-10 tests: naming order/IDs/no-leak tokens, cube
experimental gating, SVG sanitization, manifest ID uniqueness + private-path separation) ·
research 26/26 · tsc clean · build pass. Browser: intro cover loads; stimulus route
authorization matrix verified; screenshot capture was unavailable in this environment
(desktop window not visible) — DOM natural-size evidence recorded instead.

**Not deployed, not pushed (per brief: commit locally only). Clinical mode remains OFF;
experimental stimuli are never substituted for official ones.**
