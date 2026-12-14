# Research Data Dictionary (Phase 9)

Canonical machine-readable dictionary: export kind `dictionary`
(`/api/moca/export?kind=dictionary&format=csv`). Datasets below are ADMIN-only, audited,
de-identified, CSV/XLSX/JSON (SPSS/R-friendly plain CSV). Raw audio is never exported.

| Dataset (`kind`) | Key fields | Notes |
|---|---|---|
| `summary` | subject_pseudonym, content_version, administration_mode, totals (raw/adjustment/adjusted), domain_* | finalized sessions only for scores |
| `items` | pseudonym, item_key, domain, max_score, score, missing, cue_level, quality flags | missing ≠ 0 |
| `biomarkers` | experimental features (kind always `experimental-biomarker-not-a-score`) | separate from scores |
| `validation` | subject_code, timepoint, order, interval, blinded, paper/digital/ai totals, sequence, forms, adjudicated, reference_standard, study protocol version | paired study records |
| `participants` | pseudonym_code (MOCA-R-####), protocol version, age, sex, education, language, accent, limitations (0/1), digital literacy, device | **no direct identifiers, no linkedUserId** |
| `speech-samples` | sample_id (short), category, dataset_split, prompt_text, duration, age group, accent, device, speech rate | metadata only, no audio file |
| `human-transcripts` | sample_id, rater_pseudonym (salted hash), version, transcript, marks JSON, adjudicated flag | spoken content; admin export only |
| `speech-runs` | sample_id, model_id, raw/normalized transcript, quality flags, processing ms, WER/CER vs adjudicated human reference (null when no reference) | computed at export |
| `usability` | pseudonym_code, sus_score, completed/abandoned, assistance/mic/playback/drawing counts, satisfactions, device | separate from cognition |
| `devices` | device_class, browser, per-capability PASS/FAIL/NOT_TESTED, tested_at | registry export |
| `test-retest` | subject_code, baseline/retest digital totals, interval days, content version, sequence | paired by subject |
| `dictionary` | column, section, description_fa, unit_or_codes | this file's machine form |

Missing values are empty/null — never zero-filled, never imputed. Consent state is not
exported per-person beyond protocol variables; exports require the study's own governance.
