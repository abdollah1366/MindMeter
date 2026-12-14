# Clinical Validation Plan (paired study design — NOT ACTIVE)

Status: **design implemented in data model; study not run; clinical mode OFF.**

## Design

- Arms: A authorized paper Persian MoCA · B authorized specialist-administered digital ·
  C AI-assisted digital scoring (same B administration, AI suggestions reviewed).
- Counterbalancing: sequence A (paper→digital) / B (digital→paper) via reproducible
  seeded allocation (`allocateSequenceStream`); assessmentOrder + intervalDays recorded.
- Forms: paperForm/digitalForm recorded (alternate forms only if protocol-approved).
- Raters: independent; `blinded` flag + workflow hides AI suggestions until independent
  rating is recorded where the protocol requires it; every modification audit-logged.
  Scores stored at item/domain/total level for paper, digital-specialist, AI-suggested,
  and adjudicated.
- Practice effects: counterbalancing + interval recording + descriptive reporting;
  no post-hoc adjustment claimed.

## Analysis (pre-registered per statistical-analysis-plan.md)

Paper vs digital-specialist: ICC(2,1)+bootstrap CI, Bland–Altman, MAE/RMSE, weighted kappa,
Pearson/Spearman (descriptive). AI vs independent specialist: same agreement set.
Domain-level paper vs digital comparisons. Test–retest: ICC, SEM, gated RCI.
Diagnostic accuracy **only** vs independent referenceStandard (POS/NEG by independent
clinical standard — never paper score alone), ROC/AUC at the protocol cutoff with Wilson CIs.

## Prerequisites before first participant

Authorized content + digital-adaptation permission, ethics approval, PI named, sample size
from sample-size-plan.md, rater training/blinding SOP, device registry minimum set tested.
None of these exist yet — recording any of them in-system does not create them.
