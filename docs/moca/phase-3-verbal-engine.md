# MoCA — Phase 3 (Intelligent Series): Persian Verbal Assessment Engine

> Renumbering note: an earlier 5-phase series shipped milestones in `phase-1.md`…`phase-5.md`.
> This new series re-plans the program; **this document is the new Phase 3**. The previous
> verbal-engine implementation (old Phase 3) is the foundation reused and hardened here;
> its doc remains at `phase-3.md` with a banner pointing here.

**Scope:** Persian voice assistant (instructions), microphone recording with quality/VAD,
provider-independent STT (local Whisper service + interface), Persian normalization,
task-specific verbal handlers, memory scheduling, verbal-fluency capture, auditory attention
tasks, a versioned deterministic task-runtime layered under the protocol controller,
specialist live-monitoring extensions, failure management, DB/API persistence for
transcription jobs, security/privacy controls, and a labeled non-clinical demonstration.
**Non-goals:** final AI scoring (next phase), clinical readiness claims, deployment.

## 1. Voice assistant & instruction engine

`src/lib/moca/instructions.ts` + `MocaInstructionPlayer.tsx`: three clip kinds —
**prerecorded** (authorized audio files under `/moca-assets/demo|clinical|authorized/`),
**TTS** (browser `speechSynthesis`, `fa-IR`, only with `ttsApproved`; server-side provider
swap is behind the same clip contract), **text-only**. One neutral Persian voice style is
enforced by fixed utterance settings (rate 0.92, no SSML, no conversational filler, no
evaluative feedback). Timing is versioned per clip (`timingVersion`, `minPlayMs`) and the
replay cap (`1 + maxReplays`) is enforced in the pure playback-log reducer — the player
cannot invent instructions, and a playback failure now falls back to displayed text so the
item can proceed **with a technical flag** instead of deadlocking (bug found in browser
testing, fixed). Every play/replay/failure/skip is an auditable event; caching is the
browser HTTP cache for prerecorded clips and the next execution item is preloaded.

## 2. Microphone, recording, VAD & quality

`MocaRecorder.tsx`: MediaDevices + MediaRecorder + Web Audio analyser. Features: permission
states, live level meter with speaking indicator, **noise-floor measurement** (min level after
800 ms → yellow warning ≥ 0.25), **track-ended disconnect detection** (physical mic unplug →
`microphone-unavailable` technical flag, never a cognitive finding), clipping detection in
the quality report (`audio-clipping` at peak ≥ 0.99), silence/speech segmentation, and
per-recording timestamps. Task-specific segments are produced per item recording call;
nothing records outside an explicit start/stop inside a task. Original audio is preserved
securely: private `uploads/` dir, `Upload` kind `MOCA_AUDIO` scoped by session, served only
through authorized `/api/files/[id]`.

## 3. Speech-to-text (`services/moca-stt/` + `src/lib/moca/stt*.ts`)

- **Python service** (`services/moca-stt/app.py`, FastAPI): lazy-loaded `faster-whisper`
  (CPU by default, `MOCA_STT_DEVICE=cuda` optional), configurable model size
  (`MOCA_STT_MODEL`), `GET /health`, `POST /transcribe` returning text, segment list, and
  **word timestamps with probabilities**. If the model/package is absent it answers
  **503 model-not-loaded** — it never fabricates a transcript (proven by its unittest suite).
- **TS interface** (`MocaSttProvider`): `LocalWhisperProvider` (Whisper-compatible endpoint),
  `ExternalApiProvider` (only when server env explicitly configures it — keys never reach the
  browser), and a default not-configured provider. No paid/external API is required by default.
- **Async job** (`stt-job.server.ts`): `runTranscriptionJob` is idempotent by
  `(responseId, audioHash)` job key, claims `PROCESSING`, stores words/segments/confidence in
  `MocaResponse.transcriptionJson`, writes normalized+original transcripts back to
  `rawResponseJson`, and records `FAILED` honestly on provider errors **without touching
  score/missing semantics**. The recordings route enqueues automatically when a linked
  response exists; `POST /api/moca/transcribe` reruns on demand (audited).

## 4. Persian normalization (`normalize-fa.ts`)

NFC → diacritic/tatweel stripping → Arabic→Persian mapping (ي ك ة ى ؤ ۀ ٱ) → Arabic-Indic and
Persian digits to ASCII → **punctuation removal** (new in this phase) → ZWNJ/ZWJ→space →
whitespace collapse. `normalizePersianTranscript` always returns `{ original, normalized }`;
word-level normalization preserves raw words + confidences (`normalizeTranscription`).
Spelling-variant correction is **protocol-config only** (exact-token map); normalization never
"corrects" a patient's actual cognitive errors — transcription cleanup and answer correction
are separate layers, and the UI shows original beside normalized.

## 5. Task-specific handlers & fluency/attention engines

Per-task collection (`MocaVerbalTask` + domain components from Phase 2) now records:
sessionId, audio reference (upload id), raw + normalized transcript, latency, duration,
quality flags, completion, and review requirement, validated by
`validateMocaVerbalResponse`. New pure engines:

- **Fluency** (`fluency.ts`): word candidates with timestamps (or text-only tokens),
  repeated candidates, silence intervals (>300 ms), total speech time, response latency —
  **no correct/incorrect classification** (Phase-4 preparation only). The verbal-task UI
  lists candidates live for fluency items.
- **Auditory attention** (`attention-audio.ts` + rewritten `AttentionTask`): deterministic
  tone sequences (standard vs. target frequencies, seeded), accurate stimulus timestamps,
  touch **and** keyboard (Space) responses, hit/miss/false-alarm raw counts, and a
  **visual-free** presentation (neutral panel only — the old visual-symbol vigilance demo
  was replaced). No visual cue ever reveals the target.

## 6. Deterministic control (two layers)

- **Protocol controller** (`controller.ts`, Phase 3-old): task order, instruction/response
  sequencing, technical-failure flagging with specialist acknowledgement, spontaneous-vs-cued
  separation. Unknown events are rejected (explicit `default` case added after a test caught
  an `undefined` return).
- **Task runtime** (`task-runtime.ts`, new): versioned per-item execution states
  `WAITING → PLAYING_INSTRUCTION → WAITING_FOR_RESPONSE → RECORDING → RESPONSE_CAPTURED →
  PROCESSING → TASK_COMPLETED`, plus `TECHNICAL_ERROR`/`SPECIALIST_REVIEW_REQUIRED` with
  specialist-ack return to `WAITING`. `MocaVerbalTask` runs on it (visible state chip,
  gated recorder/text until instruction completes, async processing state does not alter
  assessment timing). In controller-managed contexts (`requireReviewOnFailure`, default) a
  technical failure blocks until specialist acknowledgement; in the demo execution context
  (`false`) it records a flag and continues via text fallback — both paths tested.
- **Memory scheduling** (`memoryTaskSchedule`): registration trials (3) → ≥3 intervening
  tasks (8 in the demo plan) → delayed recall; specs carry no target text (runtime-checked),
  so targets cannot leak into the delayed-recall UI. Spontaneous and cued records are stored
  as separate records with distinct `cueLevel`.

## 7. Specialist live monitoring

`MocaSpecialistMonitor` snapshot extended with current task, microphone status, audio
quality, recording status, transcription status, and technical-interruption count; status
controls still offer only legal state-machine transitions, and a new **protocol-deviation
log** entry form records specialist interventions in the session log (demo-local until the
Phase-4 persistence binding; every real intervention in production paths is audited).

## 8. Failure management & security

Handled end-to-end and unit/browser-tested: mic denied (typed fallback, technical flag),
mic disconnected mid-recording (track-ended → flag), excessive noise (submit blocked in
controller context, flagged otherwise), clipping (new flag), missing recording (submit
blocked), STT failure/low-confidence (job `FAILED`, response untouched), network loss on
upload (`connection-lost`, local blob retained), playback failure (text fallback + flag).
**No technical failure is ever classified as cognitive impairment** — flags carry
`cognitiveInterpretation: null` by type. Scored tasks are never auto-repeated; re-administration
requires specialist acknowledgement. Storage: private uploads dir, sniffed audio types,
25 MB cap, consent-gated (`GRANTED` required), retention policy from the previous series,
role-based access on every new route (`/api/moca/transcribe` uses `canAccessMocaSession`),
and no external transmission unless `MOCA_STT_PROVIDER=external` is explicitly configured
server-side. Three new `MocaResponse` columns: `processingStatus`, `sttProvider`, `sttModel`,
plus `transcriptionJson` for segments/words.

## 9. Demonstration mode

`/speech/moca/verbal` (controller-driven) and `/speech/moca/demo` (domain-task execution)
are labeled non-clinical throughout; demo instructions are one generic placeholder sentence,
demo words are never MoCA targets, and no clinical score is produced. The demo exercises:
voice instruction (TTS or text fallback), recording with quality analysis, normalization
preview (original preserved), drawing (Phase 2), automatic transitions, auditory attention,
and specialist monitoring (Phase 2/3). STT in demo resolves to the honest
`stt-not-configured` failure state until a local Whisper endpoint is configured.

## 10. Testing (actual results)

- `npm run test:moca` — **99/99 pass** (9 new Phase-3-digital tests: punctuation normalization,
  clipping detection, transcription job keys, runtime happy-path/illegal-transition/
  review-ack cycle, fluency capture with/without timings, deterministic tone sequence +
  tap evaluation, memory schedule extraction). One wrong test expectation fixed during the run.
- Python service: `python -m unittest test_service` — **4/4 OK** (health shape, 503-without-model
  with no fabricated text, response builder word/segment/confidence mapping, empty-stream case).
- `tsc --noEmit` clean · `test:research` 26/26 · `npm run build` OK (route `/api/moca/transcribe` added).
- Browser: STT job end-to-end — WAV uploaded via `/api/moca/recordings` (200), transcription job
  stored `FAILED/stt-not-configured` with score/missing untouched, rerun consistent.
  Verbal demo: runtime chip transitions observed; typed «كتابٌ نمونه» normalized preview;
  headless-TTS failure exercised the flagged-review path live (also the source of the
  proceed-after-failure fix). Demo flow: items 1–3 drawing (no correction tools), naming
  verbal tasks, registration grouping (skip-next fixed a real double-run flaw), digit-span
  items, then the **auditory vigilance** task — started, 10 taps during tones, auto-advanced
  to item 13. Fixes found by testing: player fail→ended dead-end, walker-level issues
  distinguished from app bugs, registration skip-next.
- Harness limits (unchanged): no real microphone/speech in the in-app browser (denied path +
  synthetic WAV used instead); faster-whisper not installed locally (503 path proven; model
  path proven at the contract/unit level via the builder and TS provider mapping).

## 11. Configuration

See `.env.example` → “MoCA” section: release flags, STT provider selection
(`MOCA_STT_PROVIDER`, `MOCA_WHISPER_ENDPOINT`, `MOCA_STT_ENDPOINT/API_KEY/MODEL`),
`MOCA_RESEARCH_SALT`, `MOCA_RETENTION_DAYS`. Python service:
`cd services/moca-stt && pip install -r requirements.txt && python app.py`
(`MOCA_STT_MODEL/DEVICE/COMPUTE_TYPE/HOST/PORT`).

## 12. Known limitations / unresolved

1. faster-whisper is not installed in this dev environment (service code complete, 503 path
   proven; model path needs `pip install` + apydecision download on the target machine).
2. Headless Chromium TTS is unreliable (no voices) — demo relies on the new text-fallback
   path there; real Persian TTS voices work in normal browsers.
3. Verbal-demo responses persist only when a real session is bound (`sessionId`); the demo
   walkthrough remains local by design.
4. No schema rollback concerns: one additive `db push` (4 columns) — production needs the
   usual manual sequence; **not deployed** in this phase.
