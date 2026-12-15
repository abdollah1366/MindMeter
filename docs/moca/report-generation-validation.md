# Report Generation Validation (Phase 13)

Verified surfaces (production build):

| Check | Result |
|---|---|
| Specialist report renders (RTL, participant, dates incl. Jalali via existing formatters, version, mode) | PASS (Phase 12 browser run; unchanged structure) |
| Domain table + radar (% of domain maximum, labelled non-normative) | PASS |
| Administration/stimulus summary (presentation modes from stored stimulus metadata) | PASS (added Phase 13; unit-verified data path) |
| Memory profile section (trials, recall stages, measured delay) | PASS (added Phase 13) |
| Technical limitations (deviations, quality flags, interruption) | PASS (existing section) |
| Approval status + report id/revision | PASS (Phase 5 revisioning; finalized reports immutable) |
| Print/PDF (A4, page numbers, confidentiality footer) | PASS (existing print engine; Phase 12 DOM check) |
| Patient view restrictions | PASS (owner-only; specialist view redirects patients) |
| Research view de-identification | PASS (pseudonym only; salt fail-closed in production) |
| No diagnosis/severity language | PASS (interpretation tests ban diagnostic terms; reports carry demo/non-clinical banners where applicable) |
| Experimental-vs-clinical labelling | PASS (DEMO_ONLY banner + experimental sections titled separately) |

AI drafting: deterministic template drafts (Phase 5) now include reviewed/unreviewed item
counts; drafts remain separate records requiring explicit specialist approval before any
text enters clinical notes. No external AI is involved at any point.
