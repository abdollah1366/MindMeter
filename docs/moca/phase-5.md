# MoCA — Phase 5: Clinical Workflow, Reporting, Validation and Release

> **Superseded-series banner:** this document belongs to the earlier 5-phase series and is
> preserved for history. The current program's Phase 5 lives in
> [`phase-5-release.md`](phase-5-release.md); the consolidated final documentation set
> (`architecture.md` … `final-audit.md`) supersedes §9 of this file.

**Scope:** integration into the specialist panel, patient management, verbal category,
history and longitudinal dashboard; professional Persian RTL report with print/PDF export;
longitudinal comparisons; de-identified research export (CSV/XLSX); clinical-validation
tooling; security review; E2E verification; feature flags keeping clinical mode disabled.

**Release status: NOT clinically releasable.** Clinical mode is hard-gated off (see §7)
until content authorization, clinical validation, and security sign-off are recorded in env.
Everything below is fully operational in demo/research mode. **Nothing was deployed**
automatically in this phase (see §9 runbook for the manual sequence).

## 1. Clinical workflow integration

| Surface | Route | Who | What |
|---|---|---|---|
| Specialist panel | `/panel/moca` (nav link «موکا») | approved clinician | create sessions for patients with active grants (clinical modes disabled with reasons while flags are off), session list, links to review/report |
| Specialist review | `/speech/moca/review` (Phase 4) | assigned specialist/admin | AI evaluation, score review, finalize |
| Patient history | `/moca/history` | patient (own) | own sessions; finalized totals only after specialist finalization; report links |
| Longitudinal | `/moca/longitudinal` | patient (self) / assigned specialist / admin | chart + version/mode/practice-effect flags + domain deltas |
| Report | `/speech/moca/report/[sessionId]` | session participants | professional RTL report (§2), print/PDF |
| Validation tools | `/speech/moca/validation` | approved specialist/admin | §4 |
| Global quick link | header «سوابق موکا» | users with any MoCA session | appears only when a session exists for that user |

Session creation (`createMocaSessionAction`) enforces: approved clinician (or admin),
active patient grant, consent requirement for clinical modes, feature-flag gate for
clinical modes, age snapshot from birth date, state-machine-consistent initial status
(`READY` when consented, else `CONSENT_PENDING`), review-log entry, and audit.

## 2. Professional report (`/speech/moca/report/[sessionId]`)

Persian RTL, print-optimized (existing `PrintButton` + `print:` utilities = the project's
existing report engine; the browser's "Save as PDF" is the PDF path — no PDF library exists
in this repo and none was added):

- Patient demographics (name, age, sex, education years snapshot)
- Assessment version + license banner (`DEMO_ONLY` sessions are watermarked non-clinical)
- Administration conditions (mode, consent, start/completion times, supervisor)
- Raw total, education adjustment, adjusted total (finalized only; otherwise a clearly
  labeled preview from approved/recorded scores with totals withheld)
- Domain scores with per-domain bars vs. maxima (descriptive profile, explicitly
  non-diagnostic)
- Specialist interpretation = the specialist's own `clinicalNotes` text (never generated)
- Protocol deviations + aggregated technical quality flags (never presented as findings)
- Approval status + finalizer name/date (specialist signature block)
- Mandatory disclaimer: screening instrument, not a standalone diagnosis

Access: `canAccessMocaSession` (patient own / assigned specialist / admin), 404 otherwise;
every view writes `moca.report.view` audit.

## 3. Longitudinal comparisons

Finalized sessions only, ordered by completion. The chart (pure SVG, no chart library) plots
raw (dashed) and adjusted totals; the table shows dates, content versions, and administration
modes. Deterministic methodological flags (`buildLongitudinalSeries`): **version-changed**,
**mode-changed**, and **practice-effect-possible** (same version repeated within 180 days).
Domain first→last deltas are tabulated with an explicit non-diagnostic caveat.

## 4. Research export (`GET /api/moca/export`, admin-only, audited)

De-identified by construction: patient IDs are replaced with salted SHA-256 pseudonyms
(`P-<12 hex>`, salt from `MOCA_RESEARCH_SALT`); no names, phones, transcripts, or file refs
are exported. Kinds: `summary` (session totals + domain scores), `items` (per-item scores,
missing/cue/flags), `biomarkers` (long-format experimental features, explicitly labeled
`experimental-biomarker-not-a-score` — never mixed with standard scores). Formats: CSV
(BOM, Excel-safe via the shared `buildCsv`) and XLSX (minimal stored-zip OpenXML writer,
`src/lib/moca/xlsx.server.ts`, no new dependency). Gated by `MOCA_RESEARCH_EXPORT_ENABLED`.

## 5. Clinical validation tools (`/speech/moca/validation`)

Records compare, per de-identified subject code: authorized **paper** total, **digital
specialist-administered** total, and **AI-assisted** total (plus optional per-domain JSON),
with baseline/retest timepoints. Server-computed statistics (`validation-stats.ts`, unit-tested
against hand-computed values):

- **Inter-rater / mode agreement:** ICC(2,1) absolute agreement (paper↔digital, paper↔AI)
- **Bland–Altman:** bias + 95% limits of agreement with per-subject pairs
- **Pearson** correlation; **test-retest** Pearson + ICC from baseline/retest pairs
- **Sensitivity/specificity/accuracy** at a configurable MoCA cutoff (default 26, positive = ≤ cutoff)
- **ROC AUC** (Mann–Whitney with ties) for digital-vs-paper classification
- **Usability:** 10-item SUS questionnaire (standard alternating polarity), stored per user,
  mean SUS displayed

## 6. Security review (performed in Phase 5)

| Area | Finding / control |
|---|---|
| Authorization | Session access via `canAccessMocaSession` (patient own / assigned specialist / admin); review/finalize via `canReviewMocaSession`; export admin-only; validation admin/approved-clinician. Verified in browser (patient → other patient's report = 404; export unauthenticated = 401) |
| IDOR | All MoCA pages resolve sessions by cuid then check access before rendering any data; longitudinal `?patient=` re-checks relationship. No patient identifier is accepted from the client as proof of access |
| Injection | Prisma parameterized queries throughout; raw SQL: none. CSV/XLSX export escapes formula-leading text (`=cmd` → `'=cmd`, unit-tested) |
| XSS | No `dangerouslySetInnerHTML` in MoCA components (grep-verified); React escaping everywhere; transcripts rendered as text nodes |
| Secure media | Audio in private `uploads/` via `Upload` rows; served only through `/api/files/[id]` with kind-based + session-based authorization and view auditing. Clinical stimulus area stays empty until authorized import (then serve via the same authenticated route — see Phase-2 note) |
| Audit logging | `moca.session.create/revoke`, `moca.ai.evaluate/review`, `moca.result.finalize`, `moca.recording.upload`, `moca.file.view`, `moca.report.view`, `moca.export`, `moca.validation.create`, `moca.usability.create`, `moca.retention.*` |
| Retention | `findPurgeCandidates` (365-day default, `MOCA_RETENTION_DAYS`, `retentionHold` exemption) + admin-only purge action with audit; verified by unit tests and the validation-page control |
| Consent | Recording upload requires `consentStatus = GRANTED`; revocation cancels the session and blocks further uploads; clinical-mode creation requires attested consent |

## 7. Feature flags & release gate (`src/lib/moca/feature-flags.ts`)

`clinicalModeEnabled` requires **all** of: `MOCA_CLINICAL_CONTENT_AUTHORIZED=true`,
`MOCA_CLINICAL_VALIDATION_COMPLETE=true`, `MOCA_SECURITY_REVIEW_COMPLETE=true`, and the
operational specialist workflow (Phase 4, code-present). The specialist panel, landing page,
and session-creation action all surface the missing requirements verbatim. Demo/research
mode, AI demo scoring, research export (admin), and print/PDF remain available behind their
own kill-switch env flags. The catalog status stays `IN_DEVELOPMENT` until the gate flips —
MoCA is **not advertised as diagnostic** anywhere (landing, panel, report, and history copy
all state screening-only language).

## 8. End-to-end testing performed

Automated: `npm run test:moca` **82/82** (Phase 5 adds 14: flag-gate combinations,
longitudinal flags/deltas, ICC/Bland–Altman/Pearson/classification/ROC/SUS against
hand-computed values, retention candidate selection, pseudonym stability + no-direct-ID
export + formula-injection escaping). `test:research` 26/26. `tsc --noEmit` clean.
`npm run build` OK with all MoCA routes.

Browser (desktop Chromium, mouse/keyboard): specialist panel session creation for a granted
patient (demo mode → `READY`, consent granted, redirect to review); validation records
submitted via the real form → ICC/paper-digital 0.973, Bland–Altman bias 0 (±1.96), AUC 1 at
cutoff 26; research export summary CSV (200, pseudonymized) and XLSX (200, PK magic) as admin,
401 unauthenticated; patient history (2 finalized sessions), longitudinal chart + practice-effect
flag (45-day same-version repeat), full report rendering (totals 24/+1/25, domain bars,
interpretation, signature), patient→other-patient report = 404. Touch/pointer drawing and
microphone-denied paths were exercised in Phases 2–3 via synthetic PointerEvents and the
denied-permission path; the in-app browser harness has no device/viewport emulation or network
throttling, so tablet/phone layouts are verified by responsive CSS construction + build, and
slow-network resilience by the Phase-3 interruption/flag/recovery unit tests — recorded here
as a harness limitation, not silently skipped.

## 9. Deployment (manual — not executed in this phase)

Phase 5 adds two tables + one column. On the server (after explicit approval):

```bash
cd /var/www/mindmeter
git pull --ff-only
npm install
npx prisma db push
npx prisma generate
npm run seed:moca        # if Phase 1 was never seeded on this server
npm run build
pm2 restart mindmeter --update-env
```

Clinical mode stays off after deploy until the three env flags in §7 are deliberately set.

## 10. Release readiness

- **Ready:** demo/research operation end-to-end (consent → checks → practice → execution →
  verbal engine → AI suggestions → specialist review → finalize → report → longitudinal →
  de-identified export), security controls above, full audit trail.
- **Not ready for clinical use:** authorized Persian content/licenses absent; clinical
  validation (§5 tooling exists, study not run); security sign-off not recorded in env;
  AI/rule suggestions unvalidated (§8 of phase-4.md). The feature-flag gate enforces this
  in code, not just policy.
