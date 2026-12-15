# Trail Making Validation (Phase 11)

Status: **BLOCKED — reference geometry unavailable.**

Evidence:
- Rescanned `Moca/` (2026-12-15): the same 12 PNGs as Phase 10; **no PDF, no SVG, no new files**.
- Downloads contains only duplicate cube PNGs; the Desktop PDF is a user guide, not the
  Persian MoCA form. No authorized Persian MoCA 7.1 reference document exists in the
  supplied materials, so exact node coordinates, circle sizes, demonstration connections,
  start/end nodes and Persian letter sequence cannot be extracted or verified.
- Per brief, no coordinates were invented. The scored trail item therefore remains the
  existing blank drawing canvas (demo), and the interactive point-connection component
  remains practice-only (already used for touch practice).

What exists today:
- `MocaPointConnection` interactive component (pointer events, order recording) — used in
  practice; geometry in `PRACTICE_POINT_ASSET` is practice data, not the assessment trail.
- TS trail analyzer (experimental metrics) for specialist review of freehand attempts.

Unblock condition: supply the authorized Persian MoCA reference page (PDF or print scan)
with legible layout; then extract (vector where available) positions/labels, verify against
the document, version the geometry in the manifest, and only then wire the scored task.
Until then `trail-making-b` stays EXPERIMENTAL/INCOMPLETE with no geometry claims.
