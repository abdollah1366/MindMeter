# MoCA — Phase 9: Pilot Study Infrastructure, Persian Speech Validation, Clinical Validation and Research Analytics

Baseline `ee3e793` preserved (140→145 moca tests). Research participation remains disabled
until a study is ACTIVE with ethics reference + protocol version recorded. No participants
were recruited by the system, no clinical mode was enabled, and no data were fabricated —
the dashboard below verified live against an empty database and one temporary fixture
(created, verified, and deleted in the same session).

## Implemented

1. **Study management** (`MocaResearchStudy`, `/speech/moca/research`): title, PI,
   collaborators, ethics reference, protocol version, recruitment window, target N,
   inclusion/exclusion, status (DRAFT→ACTIVE requires ethics+protocol), retention policy.
2. **Participants**: pseudonymous codes `MOCA-R-####` auto-sequenced per study; identity
   link (`linkedUserId`) stored separately and never exported. Protocol variables: age, sex,
   education years/level, language, accent, clinical history, hearing/visual/motor/speech
   limitations, digital literacy, device type.
3. **Consent**: six separate versioned consent types (RESEARCH, AUDIO_RECORDING,
   DRAWING_DATA, AI_PROCESSING, SECONDARY_RESEARCH, FOLLOWUP) with timestamps and
   withdrawal (stops future collection; records retained per protocol).
4. **Human speech benchmark**: private audio samples (upload-sniffed, consent-verified flag),
   categories incl. silence/noise, dev/held-out split, blinded human transcription with
   marks (unintelligible/pauses/repetitions/uncertain), versioned revisions, adjudication.
   AI runs stored separately with model/params/flags; raters never see AI output.
5. **Clinical validation design**: records gained study link, counterbalanced sequence A/B
   (reproducible seeded allocation in `research-analytics.ts`), paper/digital forms,
   adjudicated total, and an **independent** reference standard (POS/NEG) used only for
   diagnostic accuracy — never derived from the paper score.
6. **Statistics** (`research-analytics.ts` + existing validation-stats): Pearson/Spearman,
   ICC(2,1) + bootstrap CI, weighted kappa, Bland–Altman, MAE/RMSE, bias; new: SEM,
   gated RCI (only with validated reliability), Wilson-CI sensitivity/specificity/PPV/NPV,
   WER/CER with ins/del/sub breakdown and subgroup aggregation.
7. **Data quality**: duplicate pseudonyms, missing consent, out-of-range scores, invalid
   intervals, included-but-empty ratings — surfaced on the dashboard; nothing imputed.
8. **Exports**: new de-identified kinds participants, speech-samples (metadata only),
   human-transcripts, speech-runs (with WER/CER vs adjudicated reference), usability,
   devices, test-retest; validation kind extended; dictionary updated. CSV/XLSX/JSON,
   ADMIN-only, audited. Raw audio is never exported.
9. **Dashboard** (`/speech/moca/research`): studies, participants+consents, speech bench
   (upload/transcribe/adjudicate/run + WER summary), usability, device registry, quality
   issues — all from stored data, empty states labelled empty.
10. **Reproducibility**: `scripts/moca_speech_stats.py` (stdlib WER, `--selftest` with
    known synthetic answers — passing; synthetic checks are arithmetic validation only).

## Verified live (this session)

Study create (DRAFT) → activate (ACTIVE, ethics+protocol) → participant auto-code
`MOCA-R-0001` → AUDIO_RECORDING consent recorded. Fixture then deleted. Dashboard renders
with correct empty states and zero console errors.

## Test results

140→**145 moca tests pass** (new: WER breakdown, SEM/RCI gating, Wilson/diagnostic,
sequence determinism, pseudonym sequencing, data-quality rules) · research 26/26 ·
tsc clean · build pass · Python suites unchanged-green (Phase 8).

## Honest blockers

No ethics approval exists yet (only the mechanism to record it), no human recordings
(benchmark BLOCKED), no authorized MoCA content, no validation data. Every analysis surface
therefore shows empty/`—` today. See clinical-release-gates.md.
