# Statistical Analysis Plan (SAP) — MoCA pilot/validation

Implementation: `src/lib/moca/validation-stats.ts`, `src/lib/moca/research-analytics.ts`,
Python mirror `scripts/moca_speech_stats.py` (WER). All functions are pure and unit-tested
with synthetic known-answer data (arithmetic checks only — never reported as findings).

## Endpoints & methods

| Question | Method | Implementation notes |
|---|---|---|
| Paper vs digital agreement | ICC(2,1) absolute agreement + bootstrap CI (seeded, 300 reps), Bland–Altman bias/LoA | correlation alone never claimed as equivalence |
| Association | Pearson (+Fisher-z CI), Spearman (tie-averaged ranks) | descriptive only |
| Ordinal agreement | quadratic weighted kappa | categories = observed values |
| Error magnitude | MAE, RMSE, mean difference | paper−digital signed bias reported |
| Test–retest | ICC + SEM = SD·√(1−r); RCI only with valid reliability | RCI descriptive; practice effects discussed, not adjusted post-hoc |
| Diagnostic accuracy | ROC/AUC, sens/spec/PPV/NPV + Wilson CIs | **only** vs independent referenceStandard POS/NEG; never from paper score alone; no invented thresholds (cutoff is a study input) |
| Speech recognition | WER/CER with ins/del/sub, exact-match, subgroup aggregates | vs adjudicated human reference; synthetic tests are arithmetic checks |

## Missing-equa handling

`observationStatus` ∈ included|missing|excluded; statistics use included only.
Exclusion reasons are recorded (criteria fields); missing data are never imputed.
Data-quality monitor flags included-but-empty ratings and out-of-range scores.

## Reproducibility

Seeded RNG for ICC bootstrap and sequence allocation (`createResearchRng`, study seed
recorded in protocol). Analysis dataset = export kind + export date + audit entry;
re-running the same export through the same functions yields identical results.
Software versions for the Phase-9 run: Node test suite (node:test via tsx), Python 3.14
stdlib for the stats script; faster-whisper 1.2.1 / CTranslate2 4.9.3 for STT runs
(recorded per benchmark run in paramsJson).

## Multiplicity & reporting

Primary endpoint and subgroup analyses must be pre-registered in the protocol;
exploratory digital features are labelled exploratory and excluded from the 30-point score.
Report CIs and missing/excluded counts with every estimate.
