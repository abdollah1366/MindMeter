# MoCA Clinical Validation Tooling

## Purpose & honesty constraints

The validation module (`/speech/moca/validation`, `src/lib/moca/validation-stats.ts`) records
paired comparisons — authorized paper-based MoCA vs specialist-administered digital MoCA vs
AI-assisted digital MoCA — and computes agreement/reliability statistics. It **does not**
contain validation data: no records are fabricated, seeded results do not exist, and clinical
mode stays disabled until a real study is run and `MOCA_CLINICAL_VALIDATION_COMPLETE=true` is
recorded by an authorized operator.

## Records (`MocaValidationRecord`)

Participant code (anonymous), timepoint, administration order (`assessmentOrder`), interval
days, content version, blinded flag, inclusion/exclusion criteria, `observationStatus`
(`included | missing | excluded` — statistics use included only), paper/digital/AI totals and
per-domain JSON. Paper/domain details are stored as recorded; missing observations are tracked
explicitly.

## Statistics implemented (exact methods)

| Analysis | Method | Notes |
|---|---|---|
| Descriptive | mean/SD (sample), median, Q1/Q3/IQR (linear-interpolation quantiles) | `descriptiveStats` |
| Pearson | product-moment; Fisher-z 95% CI (n>3) | `pearson`, `pearsonWithCI` |
| Spearman | ranks with tie-averaged ranks → Pearson | `spearman` |
| ICC | ICC(2,1) two-way random, absolute agreement, single rater | `icc21`; subject-bootstrap CI with seeded RNG (`iccBootstrapCI`, 300 reps default) |
| Weighted kappa | quadratic weights over observed categories | `weightedKappaQuadratic` |
| Bland–Altman | bias + 95% limits of agreement | `blandAltman` |
| MAE / RMSE | paper vs digital totals | `meanAbsoluteError`, `rootMeanSquareError` |
| Cutoff classification | sensitivity/specificity/accuracy at a chosen cutoff vs paper reference | `classifyAtCutoff` |
| ROC/AUC | trapezoidal AUC; score sign handled (lower = positive) | `rocCurve` |
| Test–retest | Pearson + ICC over baseline/retest pairs | page-level |
| SUS | standard 10-item scoring (0–100) | `susScore` |

Correlation is never presented as evidence of agreement or clinical equivalence. Diagnostic
accuracy (sensitivity/specificity/PPV/NPV/AUC) is computed only against the paper reference
standard at a cutoff — never from AI-vs-specialist score agreement alone.

## What a real validation requires (release gate)

1. Licensed Persian content (see licensing.md) and a locked content version.
2. An approved protocol: sample size, inclusion/exclusion criteria, administration modes and
   order counterbalancing, blinding, interval, primary endpoints (agreement + reliability),
   pre-registered cutoffs.
3. Independent paper-based reference scoring, blinded where the design requires it.
4. Analysis with the functions above on `included` observations; report CIs and missing/
   excluded counts alongside every estimate.
5. Only then may an operator set `MOCA_CLINICAL_VALIDATION_COMPLETE=true`.

## Usability

SUS responses are collected in the same module (10 Persian statements, 1–5), stored with the
standard score. SUS describes usability only; it is not clinical evidence.
