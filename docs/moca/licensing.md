# MoCA Licensing & Content Management

## Principle

No copyrighted MoCA test items exist anywhere in this repository. The shipped content is a
demo manifest (`fa-demo-1.0.0`, 29 items, `stimulusRef: null` for every item — keys only) plus
hand-authored interface/practice illustrations restricted to practice, demonstration and
interface use. Nothing generated is ever promoted to clinical use by the system itself.

## Admin surface (`/admin/moca`)

ADMIN-only panel showing, per content version: version string, language, license status and
reference, clinical-use approval, item/stimulus/session counts, active flag, operational
counters, and the clinical release checklist. Actions:

- **Import manifest** (`importMocaContentAction`): validates a versioned JSON manifest
  (domain maxima sum to 30, license consistency, required fields) and upserts the version,
  items and stimulus placeholders atomically. Invalid manifests are rejected with errors.
- **Activate version** (`setActiveMocaVersionAction`): switches the single active version.
  Activation alone never enables clinical mode — the three env gates in feature-flags still
  apply.

## License status model

`DEMO_ONLY` (shipped demo) vs `AUTHORIZED` (licensed content). Clinical administration
requires `approvedForClinicalUse` on the version **and** `MOCA_CLINICAL_CONTENT_AUTHORIZED=true`.
Protected stimuli/rubrics are never exposed through public APIs; the catalog entry stays
`IN_DEVELOPMENT` until license + flags align.

## Permitted usage flags

Manifest items carry `permittedUsage` (practice/demo/interface by default) and stimulus
assets carry background/usage metadata with SHA-256 verification helpers
(`src/lib/moca/assets.ts`). `canPromoteStimulusToClinical` returns false for demo assets;
promotion requires an authorized manifest import.

## Release gate (all required for clinical mode)

1. Authorized Persian content with verified license reference (commercial + digital-adaptation
   permissions recorded).
2. Completed clinical validation (validation.md).
3. Security & privacy sign-off recorded (`MOCA_SECURITY_REVIEW_COMPLETE=true`).
4. Specialist review workflow operational (code-true since Phase 4).

Until all four hold, `clinicalModeEnabled` is `false` by construction and the UI states the
missing requirements explicitly.
