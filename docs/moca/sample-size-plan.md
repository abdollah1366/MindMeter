# Sample-Size Plan (planning formulas — not findings)

Computed 2026-12-14 with the formulas below (Python, stdlib). These are planning aids for a
future protocol; the approved protocol must fix one primary endpoint and inflate for
dropout/missing data (suggested ≥15%).

## Correlation (Fisher z, α=.05 two-sided, power .80)

| True r | 0.70 | 0.80 | 0.85 | 0.90 |
|---|---|---|---|---|
| n | 14 | 10 | 8 | 7 |

Use the **lower confidence bound** of the expected r, not the point estimate, or the study
will be underpowered.

## ICC precision (Bonett approximation, k=2 ratings)

n = 8·z²·(1−ICC)²·(1+(k−1)·ICC)² / (k·(k−1)·w²) + 1, w = total CI width.

| Expected ICC | w=0.20 | w=0.15 |
|---|---|---|
| 0.75 | 75 | — |
| 0.80 | 51 | 90 |
| 0.85 | 31 | — |

## Diagnostic accuracy (per-class precision, Wilson half-width ≈0.10)

| Expected sens/spec | 0.80 | 0.85 | 0.90 |
|---|---|---|---|
| n in that class | 62 | 49 | 35 |

Total N must satisfy both classes simultaneously (prevalence-dependent).

## Speech benchmark planning

No defensible fixed N without a pilot variance estimate: plan a two-stage design
(pilot n≈15–20 speakers across age/accent strata to estimate WER variance and subgroup
effects, then size the held-out set). Stratify by age group, accent, device, speech rate,
and audio quality from the start — post-hoc subgroup sizing is unreliable.

## Assumptions to state in the protocol

Missing-data mechanism and handling (excluded observations counted, never imputed),
practice-effect control (counterbalancing + interval), rater blinding, and the exact
primary endpoint. Deviations require a protocol amendment, not a silent re-analysis.
