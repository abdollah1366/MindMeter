# MoCA Research Protocol (template — requires external ethics approval)

Status: **NOT APPROVED**. This document describes the data structure the software enforces;
it is not an ethics approval and authorizes no recruitment.

## Study record (MocaResearchStudy)

Title (FA), principal investigator, collaborators (usernames list), ethics reference,
protocol version, recruitment window, target sample size, inclusion/exclusion criteria,
retention policy, status. ACTIVE requires ethicsRef + protocolVersion (enforced in code);
DRAFT/PAUSED/COMPLETED/CLOSED otherwise.

## Participants

Pseudonym `MOCA-R-####` per study. Identity mapping (`linkedUserId`) is internal only and
never exported. Collected variables are limited to the registered fields (demographics,
limitations, device) — see research-data-dictionary.md.

## Consent

Separate, versioned, timestamped consents: RESEARCH, AUDIO_RECORDING, DRAWING_DATA,
AI_PROCESSING, SECONDARY_RESEARCH, FOLLOWUP. Optional consents are never bundled with
mandatory participation. Withdrawal sets `withdrawnAt`, stops future collection for that
purpose, and retains prior records unless the approved protocol requires deletion.

## Speech benchmark sub-study

Non-protected original tasks only (single words, sentences, numbers, repetitions,
hesitations, rates, silence, noise). Audio stored privately with consent verified flag.
Human transcription is blinded (no AI output shown), double-rated where designed,
adjudicated; all revisions preserved. Dev/held-out split is mandatory for model selection.

## Clinical validation sub-study

Paired A (authorized paper) vs B (authorized digital specialist-administered) vs C
(AI-assisted), counterbalanced sequences A/B, recorded intervals, forms, blinded raters,
adjudicated totals. Diagnostic accuracy only against an independent reference standard.

## Retention & export

Retention policy recorded per study; recordings purge only per policy + admin action.
Exports are de-identified, ADMIN-only, audited; raw audio never exported by default.
