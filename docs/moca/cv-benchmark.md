# MoCA CV Benchmark (Phase 7 — measured)

Service: `services/moca-cv` (FastAPI, OpenCV 5 + NumPy), measured via TestClient in-process
plus one live HTTP call from the Next.js server during E2E.

## Stroke path (`POST /analyze/clock-strokes`, Kasa fit)

| Input | Result | Time |
|---|---|---|
| Full synthetic circle (50 pts) | cx 0.500, cy 0.500, r 0.300, circularity 1.000, completeness 1.000 | ~6 ms |
| Half circle | completeness 0.583, circle recovered | ~5 ms |
| 3 points / empty | `{"circle": null, "error": "circle-fit-failed"}` (honest null) | ~4 ms |

## Image path (`POST /analyze/clock-image`, HoughCircles, param2=50 after Phase-6 fix)

| Input | Candidates | Time |
|---|---|---|
| Complete synthetic clock 400×400 | 1 (r≈138px) | 12–31 ms |
| Half clock | 0 | ~7 ms |
| Blank | 0 (correct) | ~8 ms |
| Extra lines / smaller clock | 1 each | 7–10 ms |

Thin 1 px strokes remain undetected by the image path (documented limitation; the stroke
path is primary and always available).

## Live integration verification

During the browser E2E, evaluating the saved clock-drawing called the real CV service and
stored `cvService.circle = {cx≈0.5, cy≈0.5, radius≈0.3, residualRms≈0, circularity≈1.0,
completeness=1}` in the evaluation rationale (DB-verified). Response validation
(`parseCvClockStrokesResponse`) rejects malformed/out-of-range payloads; service failure
degrades to `{error}` evidence without invalidating the TS analysis.

## Limits & safety

Max image payload 25 MB-equivalent base64 (413 beyond), `/ready` 503 until OpenCV+NumPy
present, 10 s node-side timeout. No clinical scoring accuracy is claimed from synthetic
drawings; uncertain geometry stays unresolved for specialist review.
