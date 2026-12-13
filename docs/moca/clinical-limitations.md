# MoCA Clinical Limitations

This module is **not clinically releasable** in its current state. The limitations below are
hard constraints of the implementation, not configuration choices.

## Content & licensing

- Shipped content is a **demo manifest only** (`fa-demo-1.0.0`, 29 items, no real stimuli).
  No licensed Persian MoCA content has been imported or validated.
- Interface/practice illustrations are hand-authored and restricted to demo/interface use.
- The catalog entry remains `IN_DEVELOPMENT`; clinical mode is env-gated off.

## Scoring

- Scores are only as valid as the (demo) content and the specialist's approved inputs.
  AI suggestions are rule-based heuristics with `null` for most demo items; they are decision
  support, never measurements.
- No norms, cutoffs-as-diagnosis, sensitivity/specificity claims, or severity bands exist in
  the product. Radar percentages are percent-of-domain-maximum, not population percentiles.
- Education adjustment is a simple versioned rule (config), capped so the adjusted total
  never exceeds 30; it is not a validated normative correction for the Persian version.

## Administration modes

- Remote administration is disabled by default (`MOCA_REMOTE_ENABLED`) and must not be used
  clinically until the specific mode is validated.
- Device-check failures, interruptions and STT failures are flagged (never scored as
  cognition), but a flagged administration may still be inappropriate for clinical decisions.
- Tablet/phone/browser equivalence (Chrome/Firefox/Edge/Safari, Android/iPad) has been
  verified only for the paths reachable in the in-app test browser (denied-mic and fallback
  paths, synthetic pointer events). Real-device clinical equivalence is unproven.

## Longitudinal interpretation

- Score changes are descriptive deltas only. Practice effects, version differences,
  administration conditions, education-correction differences, missing responses and technical
  interruptions can all move scores; no reliable-change index is computed because no validated
  version-specific parameters exist.

## Experimental features

- Drawing/speech/interaction features are unvalidated process descriptors. They must not be
  presented as biomarkers, combined into the 30-point score, or used for clinical decisions.

## Privacy & operations

- Transcripts/notes are protected by the DB/hosting layer, not field-level encryption.
- Research exports are de-identified (salted pseudonyms) but small samples can still be
  re-identifying; export governance (ethics approval, data-use agreements) is out of scope
  for the software.

## What must change before any clinical use

1. Licensed Persian content imported and locked as a content version.
2. A completed, protocol-approved validation study (validation.md) with adequate sample.
3. Recorded security/privacy sign-off.
4. Only then: set the three env gates and flip the catalog status — by human decision,
   never automatically.
