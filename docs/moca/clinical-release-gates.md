# Clinical Release Gates (all required — none auto-satisfied by metrics)

Clinical mode (`clinicalModeEnabled`) stays **false** until every gate below is documented
with evidence *outside* a single passing metric. Env flags are set by a named human only.

| # | Gate | Evidence required | Current status |
|---|---|---|---|
| 1 | Authorized Persian MoCA content | licensed manifest imported (AUTHORIZED), `stimulusRef` non-null, hashes registered | ❌ BLOCKED — demo content only |
| 2 | Digital adaptation permission | license reference covering digital administration | ❌ BLOCKED |
| 3 | Commercial permission (where applicable) | license reference | ❌ BLOCKED |
| 4 | Approved research protocol | protocol version + ethics ref recorded on an ACTIVE study | ❌ BLOCKED — mechanism exists, no approval exists |
| 5 | Ethics approval | ethicsRef on the study | ❌ BLOCKED |
| 6 | Human speech validation | held-out human benchmark report (WER by subgroup) | ❌ BLOCKED — no recordings |
| 7 | Clinical agreement evidence | paired paper-vs-digital study report (ICC/BA/MAE with CIs) + test–retest | ❌ BLOCKED — no data |
| 8 | Device compatibility | physical-device PASS rows in registry (minimum set) | ❌ BLOCKED — simulated only |
| 9 | Independent security review | signed-off review recorded (env flag) | ❌ BLOCKED |
| 10 | Specialist approval workflow | operational + regression-tested | ✅ PASS (Phase 4–8, continuous) |

Env mapping (only after all gates pass): `MOCA_CLINICAL_CONTENT_AUTHORIZED`,
`MOCA_CLINICAL_VALIDATION_COMPLETE`, `MOCA_SECURITY_REVIEW_COMPLETE` → all `true`, plus
catalog status change from `IN_DEVELOPMENT`. A single metric (e.g. correlation) passing
never enables clinical mode — documented evidence per gate is required.
