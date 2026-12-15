# Asset Integration Report (Phase 10)

Total discovered files in `Moca/`: **12 PNGs** (no SVG, no PDF, no WebP/JPG).
Machine-readable detail: `docs/moca/asset-inventory.json` (13 rows incl. generated cube SVG).

## Integrated successfully

| Registered asset | Optimized file | Where served | Verified |
|---|---|---|---|
| moca-cover-webp | public/.../moca-cover.webp (68 KB) | intro page hero | DOM natural 1200×800, 0 console errors |
| microphone-guide / speaker-guide | public interface WebPs (81/54 KB) | device-check steps (fallback box if missing) | assets:check AVAILABLE |
| touch-guide / drawing-guide / attention-guide / assessment-complete | public interface WebPs (54–84 KB) | completion step + practice-ready registry | assets:check AVAILABLE |
| moca.naming.lion/rhinoceros/camel.color.v1 | private WebPs 1400×1050 normalized canvas (~116–140 KB) | session route tokens s1/s2/s3 | live 200 via session; 404 without |
| moca.visuospatial.cube.v1 | private SVG (measured geometry) + WebP fallback | session route token cube1/cube2 | live 200 image/svg+xml |

## Missing assets

- 7 non-clinical MP3s (welcome/mic/speaker/drawing/touch/technical-error/completion) —
  scripts in audio-production-list.md; browser TTS/text fallback remains active.
- 25 authorized clinical instruction recordings — BLOCKED on licensed content.
- Official cube SVG source — none supplied; ours is vectorized from the supplied PNG
  (geometry-verified vs PNG only, NOT_VALIDATED).
- Trail Making reference layout — BLOCKED (no reference document supplied).

## Duplicate / unsuitable

- `Digital Cube Assessment Interface.png`: stylus mid-draw of a cube — would hint the
  scored cube shape; deliberately **not** integrated (kept in inventory as unclassified).
- `Persian Attention Test Interface.png`: integrated only as attention-guide for
  intro/preparation screens; it depicts a sample tap-letter UI, so it is never shown
  during scored items.
- Existing `moca-cover.svg` / `practice-shapes.svg` retained as fallbacks (not duplicates
  of the WebPs; different artwork).

## Optimization summary

Originals ~1.5–2.3 MB PNG → interface WebPs 54–84 KB (q82, max-width 1200, EXIF stripped);
animals → 1400×1050 white-canvas WebP q90 (padding only); cube PNG → WebP q95 (24 KB → ~8 KB)
plus reconstructed SVG (~1.1 KB, 12 edges/8 vertices measured from the PNG).

## Security improvements this phase

Session-scoped stimulus delivery with opaque tokens (no answer names in URLs/DOM/alt),
SVG sanitizer (script/handlers/external refs removed, geometry preserved), private-only
storage for experimental stimuli, audit-logged stimulus views, manifest validation that
rejects clinicalApproval on experimental assets.
