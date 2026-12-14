# MoCA — Phase 7: Real AI Integration and Multimedia Completion

Baseline preserved: Phase-6 commit `1201a79` fixes intact (132→138 moca tests, 26 research).
This phase connects the real Whisper STT service and the Python CV service into the
assessment lifecycle, completes specialist live monitoring with real session data, finishes
the multimedia registry/manifest/admin tooling from the earlier Phase-7 draft, and verifies
everything end-to-end with real services. **No mocked STT/CV results are used anywhere.**

## 1. Real Whisper (installed and measured)

- `faster-whisper 1.2.1` + `CTranslate2 4.9.3` installed on Python 3.14 (disk check first:
  9.6 GB free, 8 GB RAM). Model `small` (multilingual, CPU int8) downloaded and **loaded**
  (health `ready:true`); model sizes tiny/base/small/medium/large-v3 are config-selectable
  via `MOCA_STT_MODEL`, default `small`.
- Install/start tooling: `services/moca-stt/install.sh` / `install.ps1` (deps + weight
  pre-download), cache via `HF_HOME`, readiness via `GET /ready` (503 until actually loaded).
- Compatibility fix: faster-whisper's internal decoder passes a kwarg newer PyAV removed;
  the service now decodes audio itself with PyAV to mono float32 16 kHz (all containers).
- Honest warm-up finding: first inference in a cold process took 41–48 s in measurement;
  warm calls are ~2–3 s per short utterance. Degenerate inputs are pathological: 2 s silence
  took ~41 s and a repeated-word sample ~26 s (Whisper repetition loops). The Node side now
  applies `MOCA_STT_TIMEOUT_MS` (default 120 s) so jobs fail honestly instead of hanging.

## 2. Automatic transcription pipeline

Recorder upload → `MocaAudioRecording` (linked to response when present) → STT job queued →
transcript + normalized text stored on the response → AI evaluation reads transcript.
Triggers: (a) recordings route enqueues when a linked response exists;
(b) `saveMocaExecutionResultsAction` links recordings uploaded during the run and enqueues
jobs for every saved answered response. Jobs are idempotent (jobKey = responseId + audio
SHA-256), de-duplicated in-process, statuses PENDING/PROCESSING/COMPLETED/FAILED, and a
specialist can retry via the existing transcribe route. Assessment timing never blocks on STT.
Verified live: browser-uploaded Persian «سلام» → COMPLETED, confidence 0.77, exact text.

## 3. CV service connected

`MOCA_CV_ENDPOINT` (optional): during clock-drawing AI evaluation the Node server calls
`POST /analyze/clock-strokes` (10 s timeout), validates the structured response
(`parseCvClockStrokesResponse`), and stores it as evidence in the evaluation rationale.
TS stroke analysis remains primary; CV failure never invalidates the evaluation and
uncertain drawings stay unresolved for the specialist. Service gained `/ready`, input size
bounds, and honest numpy reporting. Verified live: synthetic circle → cx≈0.5, cy≈0.5,
r≈0.3, completeness 1.0 stored in rationale.

## 4. Specialist live monitoring (real)

`/speech/moca/monitor?session=<id>` now renders real DB state for the assigned approved
specialist (or ADMIN): session status, progress from saved responses, current item
(key only — no answers/stimuli), recording counts, transcription status aggregates,
pending-review count, interruptions. Refreshes every 5 s. Read-only in real mode
(no fake transitions). Without `?session=` the labelled demo snapshot remains, plus a
list of own sessions. Revoked-specialist protection from Phase 6 applies
(`resolveMocaActor` + `canReviewMocaSession`).

## 5. Multimedia completion

Registry `src/lib/moca/multimedia.ts`: 7 required interface WebPs (registered, missing,
fallback-rendered), 2 existing SVGs, 7 nonclinical audio scripts, 25 clinical-audio
requirements (identifiers only). `MocaGuideImage` (aspect-preserved, alt text, error
fallback) wired into mic/speaker checks and completion step. Prerecorded-clip player gained
`preload=auto` and `onPlaybackEvent` logging hook. Admin panel (`/admin/moca`) gained the
multimedia manager: disk-verified status table with previews and an upload form restricted
to registered asset IDs with real-byte format sniffing (authorized uploads go only to the
private `uploads/moca-authorized/`), all audit-logged — verified live with an SVG upload.
Commands: `npm run moca:assets:check`, `npm run moca:assets:import` (regenerates
`assets/moca/manifests/moca-multimedia-manifest.json` + `docs/moca/image-assets.json`).

## 6. Actual test results

| Suite | Result |
|---|---|
| `npm run test:moca` | **138/138** |
| `npm run test:research` | 26/26 |
| Python STT | 4 passed, 1 skipped (503-path test skips when model loaded — correct) |
| Python CV | 6 passed, 1 skipped |
| `tsc --noEmit` / `npm run build` | clean / pass |
| Live E2E (real Whisper + CV + browser) | upload→transcript «سلام» COMPLETED; clock eval→CV circle stored; session→PENDING_SPECIALIST_REVIEW; monitor real data; admin upload audited (sha256 c342b6c7…) |

## 7. Blockers (unchanged, honest)

Licensed Persian content + authorized instruction recordings (25 identifiers awaiting
import), clinical validation study, security sign-off, Persian human-speech validation
(benchmark used Piper TTS voice fa_IR-amir — synthetic, WER 0.74–1.17, **not** clinical
evidence), real-device/browser matrix, owner-supplied WebP illustrations (7 missing,
fallback active), monitor deviation-entry still demo-only, UI still does not auto-invoke
transcription from the recorder itself (pipeline triggers on upload/save — the same
user-visible outcome without blocking the assessment).

**Verdict: real AI pipeline operational for demo/research beta. Clinical mode remains OFF;
nothing deployed.**
