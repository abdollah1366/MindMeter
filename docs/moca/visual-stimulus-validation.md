# Visual Stimulus Validation (Phase 10)

| Stimulus | Validation performed | Result | Status |
|---|---|---|---|
| Naming lion/rhino/camel (color) | visual content read: correct animal, side profile, white bg, no labels/text; normalized canvas 1400×1050 same for all three | anatomically recognizable, consistent scale/padding | EXPERIMENTAL — NOT_VALIDATED clinically |
| Cube (PNG source) | 10 corner candidates detected; template fit selected 8 true vertices (fitScore 0.1128); SVG rebuilt as 2 squares + 4 connectors = 12 edges | matches supplied PNG geometry | RECONSTRUCTED — NOT_VALIDATED (no reference document to compare) |
| Cube (generated SVG) | sanitized (no script/handlers/external refs); served via session route | renders, correct topology | EXPERIMENTAL |
| Trail Making | searched supplied materials | no reference PDF/layout in `Moca/`; Downloads PDF was not the MoCA form | **BLOCKED** — nothing invented; interactive practice only |
| Clock drawing | code inspection: blank canvas, no predrawn circle/numbers/grid/hands | compliant with brief | unchanged, specialist-review path intact |
| Interface illustrations | each image read and classified; answer-hint screen (cube-interface mock) excluded from scored screens | no scored-item hints | PASS (non-clinical) |

Known limits: animal recognizability was judged visually by the implementing model, not by
human raters or patients; cube geometry is verified only against the supplied PNG entailing
the same drawing, not against the official MoCA form; no clinical equivalence between
`row` and `sequential` naming presentation is claimed. All experimental stimuli default to
`clinicalApproved:false, researchApproved:false, validationStatus:NOT_VALIDATED` and require
the explicit approval workflow before any research/clinical use.
