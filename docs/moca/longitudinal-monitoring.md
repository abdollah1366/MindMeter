# Longitudinal Monitoring (Phase 13)

Implementation: existing engine (`src/lib/moca/longitudinal.ts`) surfaced on the specialist
dashboard via `?patient=<id>` (assigned-specialist/ADMIN only, finalized sessions).

Displayed per point: date, content version, administration mode, raw total, education
adjustment, adjusted total; domain first→last with descriptive deltas
(`domainChangeSummary`). Methodological flags are computed, not interpreted:
version-changed, mode-changed, practice-effect-possible (same-version repeat <180 days).

Rules enforced in UI copy and code:
- Comparisons across versions, presentation modes (row vs sequential vs reference-above-canvas)
  or experimental stimuli are flagged; equivalence is never assumed.
- Deltas are descriptive arithmetic only; no treatment-effect or clinical-significance claims.
- RCI/SEM remain opt-in functions requiring validated reliability inputs
  (`research-analytics.ts`); the longitudinal view does not compute them.
- Patient history (`/moca/history`) and export kind `test-retest` remain the patient-side
  and research-side surfaces; all derive from the same finalized records.
