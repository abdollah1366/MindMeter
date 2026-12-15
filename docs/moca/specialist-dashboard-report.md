# Specialist Dashboard Report (Phase 13)

Surfaces (all behind existing auth; ADMIN or APPROVED clinician, session-scoped):

| Surface | Route | Content |
|---|---|---|
| Dashboard list | `/speech/moca/dashboard` | assigned sessions, pagination (25), derived review state, approved total or «—», pending-AI + failed-STT counts, interruption flags |
| Item review | `/speech/moca/review?session=` | per-item response/audio/transcript/drawing replay, AI evidence, approve/reject/modify with reason-required overrides, transcript correction (original preserved), clinical notes |
| Domain profile | review page top | raw/max bars + % of domain maximum (descriptive, labelled) |
| Memory profile | review page | 3 learning trials, spontaneous/cued recall, measured delay, deviations |
| Experimental metrics | review page | 10 dictionary metrics from captured data only (see cognitive-metrics-dictionary.md) |
| Audio review | per item | play/pause, speed, seek, lazy waveform, STT confidence, VAD ms, quality flags |
| Drawing review | per item | stroke replay; trail sequence + incorrect count; cube/clock evidence in evaluation rationale |
| Live monitor | `/speech/moca/monitor?session=` | real aggregates (Phase 7), read-only |
| Longitudinal | dashboard `?patient=` | dated totals/domains with version/mode/practice flags |

Score separation is visual and structural: AI-suggested (violet) vs specialist-approved
(badge) vs experimental (own titled section) vs missing («—», never 0) vs technical
failure (FAILED status + flags, score stays null). Finalization remains blocked while
required items lack approved/recorded scores (Phase 4 engine behavior, unchanged);
every override writes review log + audit with the previous suggestion preserved.
