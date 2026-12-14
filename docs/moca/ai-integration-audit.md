# MoCA AI Integration Audit (Phase 7)

Scope: real Whisper STT, Python CV service, automatic transcription orchestration, specialist
live monitoring, multimedia registry/admin, regression of all Phase-6 fixes.
Baseline preserved: commit `1201a79` (132 moca + 26 research tests green before changes;
138 + 26 after).

## Integration matrix

| Capability | Status | Evidence |
|---|---|---|
| Whisper small int8 actually loads (never faked) | PASS | `/health ready:true`, modelLoaded in 1.6 s cached; RSS 486 MB |
| /ready honesty (503 until loaded) | PASS | unit test + live probe |
| Audio decode across containers (av-version independent) | PASS | own PyAV decoder; wav live; service tests |
| Recorder→upload→auto-transcribe→store→normalize | PASS | live browser upload of «سلام» → COMPLETED transcript in DB (confidence 0.77) |
| Idempotency / dedupe / retry | PASS | jobKey(responseId+audioHash); transcribe route retry path exists |
| Timeout handling | PASS | `MOCA_STT_TIMEOUT_MS` abort → honest FAILED (code-inspected; timeout path not triggered live) |
| CV service connected to saved clock drawings | PASS | live evaluate stored cvService circle (r=0.3, completeness 1.0) |
| CV structured-output validation + timeouts + caps | PASS | `parseCvClockStrokesResponse` tests; 10 s abort; 413 caps |
| Processing lifecycle COMPLETED→AI_PROCESSING→PENDING_SPECIALIST_REVIEW | PASS | DB-verified during E2E (evaluations: 2, status PENDING_SPECIALIST_REVIEW) |
| AI failure honesty (no fabricated scores) | PASS | failed jobs leave scores null/unresolved; CV failure stores error evidence only |
| Specialist live monitoring (real session) | PASS | monitor?session= renders DB aggregates, 5 s refresh, no answers/stimuli; unauthorized roles 404 (code + live admin) |
| Revoked-specialist protection preserved | PASS | Phase-6 `resolveMocaActor` regression tests green |
| Cross-patient isolation | PASS | unchanged predicates; metrics scoping from Phase 6 retained |
| Prompt injection | N/A→PASS | no LLM anywhere; deterministic engines only |
| Upload validation (admin assets + recordings) | PASS | byte-sniffing both paths; live SVG admin upload audited (sha256 recorded) |
| Multimedia manifest + check/import commands | PASS | `moca:assets:check` → 2 AVAILABLE / 14 MISSING / 25 UNAUTHORIZED (actual disk state) |
| Human Persian speech accuracy | **NOT_TESTED** | benchmark used Piper TTS (WER 0.74–1.17 synthetic); no human samples available |
| Real-device mic/touch/stylus, Safari/Firefox | NOT_TESTED | headless desktop Chromium only |
| Medium/large-v3 models, GPU | NOT_TESTED | not installed/measured |
| Full 29-item browser run with real services | PARTIAL | Phase-6 full run persisted 27 responses; Phase-7 E2E verified STT+CV+monitor on fixture session (upload via API from browser, evaluate via UI) |

## New defects found during integration (fixed in this phase)

1. faster-whisper/av version incompatibility broke all decoding → own PyAV decoder.
2. Recordings uploaded mid-run weren't linked to responses created at save time → linking
   added in both the recordings route and the save action (+ auto-enqueue).
3. STT fetch had no timeout → `AbortSignal.timeout` (default 120 s).
4. Blob filename lost real extension for non-webm audio → MIME-derived extension.
5. Monitor snapshot type included `registration` domain → scored-domain mapping fixed.

## Known residual risks

- Cold-start first inference 41–48 s; silence/repetition inputs 26–42 s (see STT benchmark);
  mitigated by timeouts, not eliminated.
- CV image path misses thin (1 px) strokes; stroke path covers the product flow.
- Combined `pytest services/moca-stt services/moca-cv` in one process collides on module
  name `app` (pre-existing harness limitation) — run per-service.
- `remoteEnabled`/`researchEnabled`/`pdfReportEnabled` flags remain display-only (Phase 6 F8).

**Verdict: real STT+CV pipeline operational and verified for demo/research beta.
Clinical use remains blocked (licensed content, validation, human-speech evidence).**
