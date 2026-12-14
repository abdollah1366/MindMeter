# Usability Study (Phase 9)

Implemented surfaces:
- SUS questionnaire (existing, `/speech/moca/validation`): 10-item Persian statements,
  standard 0–100 scoring (`susScore`), stored per user/session.
- Structured assessment (`MocaUsabilityAssessment`, research dashboard): completion/
  abandonment, technical-assistance count, microphone failures, playback failures,
  drawing-interaction problems, participant & specialist satisfaction (1–5), device type.
- Aggregates on the dashboard: mean SUS, completed/abandoned counts (from stored rows only).

Rules: usability is tracked separately from cognitive performance (different table,
different exports: `usability` kind excludes scores). Questionnaire content is the
existing authorized-style SUS items already in the app; no new clinical claims are made
from usability data. Empty states are shown as empty — no usability results exist yet.
