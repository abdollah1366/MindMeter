# MoCA — Phase 3: Intelligent Persian Verbal Administration Engine

> **Renumbering note (2026-12):** a new 5-phase series superseded this numbering. The current
> **Phase 3 (Intelligent Persian verbal assessment engine)** is documented in
> [`phase-3-verbal-engine.md`](./phase-3-verbal-engine.md); the content below is kept as the
> record of the previous series' Phase 3 implementation.

**Scope:** modular Persian audio-instruction engine, microphone recording with audio-quality
monitoring, provider-independent STT interface, deterministic Persian normalization, task-specific
verbal response collection, a deterministic (non-LLM) assessment controller, memory-task
scheduling, and technical-failure flagging. Demo execution is at `/speech/moca/verbal`.

**Hard rules preserved from Phase 1:** no copyrighted stimuli/instructions in the codebase
(demo clips carry one generic non-clinical sentence), no external audio leaves the server unless
explicitly configured server-side, technical failures are never classified as cognitive
impairment, and no language model can alter questions, hints, replays, order, or time limits.

## 1. Audio instruction engine (`src/lib/moca/instructions.ts` + `MocaInstructionPlayer.tsx`)

Three clip kinds, one playback policy:

| Kind | Source | Gate |
|---|---|---|
| `prerecorded` | authorized audio file under `/moca-assets/demo/` or `/clinical/` | path/extension validated |
| `tts` | browser `speechSynthesis` (fa-IR) | `ttsApproved` must be true; text required |
| `text-only` | on-screen Persian text | text required |

- **Version-specific timing:** each clip carries `timingVersion` + `minPlayMs` (minimum listen
  time before «continue» unlocks); the policy carries `maxReplays`.
- **Playback event log:** every play/replay/failure/skip is appended via the pure
  `applyPlaybackEvent` reducer. Hard cap: `plays ≤ 1 + maxReplays`. Patient skip is rejected
  unless the policy allows it; specialist skip always allowed. Out-of-policy events are rejected
  with a deterministic Persian reason — there is no discretionary path.
- Playback failure (audio error, TTS error) records `play-failed` and notifies the controller,
  which flags the item for specialist review (see §6).

## 2. Microphone recording (`MocaRecorder.tsx` + `src/lib/moca/audio-quality.ts`)

- `getUserMedia` permission flow with explicit denied state; live RMS level meter with
  voice-activity indication (speaking vs. silence prompts the user to speak up).
- On stop, the captured level samples feed the **deterministic** `analyzeAudioLevels`:
  speech/silence durations, longest silence, peak/mean RMS → quality
  (`good | noisy | silent | low-speech`) and technical flags
  (`excessive-noise`, `no-speech-detected`, `mostly-silence`). Thresholds are configurable.
- Recording uses `MediaRecorder` (webm/opus/mp4 fallbacks); the original blob is preserved and
  playable locally. Fluency tasks pass `maxDurationMs` for an auto-stop countdown.
- **Secure storage:** when bound to a session, the blob is POSTed to
  `/api/moca/recordings`, which enforces authentication, `canAccessMocaSession`, granted
  consent, size/type sniffing (`sniffAudio`), then stores via `saveMocaAudio`
  (`Upload` kind `MOCA_AUDIO`, `scopeId = sessionId`, owner = patient) and creates a
  `MocaAudioRecording` row + audit entry. Playback is only through `/api/files/[id]`, which now
  authorizes `MOCA_AUDIO`/`MOCA_DRAWING` by session membership (patient, assigned specialist,
  admin) and audits non-owner views (`moca.file.view`).

## 3. Speech-to-text interface (`src/lib/moca/stt.ts` + `stt.server.ts`)

Provider-independent contract (`MocaSttProvider.transcribe`) returning Persian (`fa-IR`)
transcripts with **word timestamps** and confidence when the provider supplies it:

- `LocalWhisperProvider` — talks to a local Whisper-compatible endpoint
  (`MOCA_WHISPER_ENDPOINT`); no audio leaves the server.
- `ExternalApiProvider` — OpenAI-compatible transcription endpoint; key comes only from server
  env (`MOCA_STT_ENDPOINT/API_KEY/MODEL`) and never reaches the browser.
- Default (`MOCA_STT_PROVIDER` unset): a not-configured provider that fails explicitly —
  **nothing is sent anywhere by default.**
- `assessTranscription` turns low confidence (< 0.60) into a technical flag only.
  The original audio in `Upload` is never overwritten by transcription results.

## 4. Persian text normalization (`src/lib/moca/normalize-fa.ts`)

Deterministic pipeline: NFC → strip harakat/tatweel → Arabic→Persian character mapping
(ي ك ة ى ؤ ۀ ٱ) → Arabic-Indic/Persian digits to ASCII → ZWNJ/ZWJ to space → whitespace
collapse. `normalizePersianTranscript` always returns `{ original, normalized }` — the raw
transcript is preserved verbatim. Spelling-variant handling is **protocol-config only**
(`applyControlledVariants` over exact tokens); there is no fuzzy/ML matching. The verbal-task
UI shows original and normalized side by side so the specialist sees both.

## 5. Task-specific verbal collection (`src/lib/moca/verbal-tasks.ts` + `MocaVerbalTask.tsx`)

25 demo verbal tasks in manifest order: naming ×3, registration ×3, attention-verbal
(digit span fwd/back, serial-7), repetition ×2, fluency (60 s), abstraction ×2,
delayed recall ×5, orientation ×6. Visual/drawing items stay in the Phase-2 engine.
Each task: instruction player → audio recording (primary) or typed fallback → record with
`{ mode, transcriptOriginal, transcriptNormalized, recordingUploadId, durationMs, missing,
cueLevel, qualityFlags }`, validated by `validateMocaVerbalResponse`.
Excessive-noise recordings raise a technical flag instead of submitting; microphone denial
falls back to typed input without penalizing the response.

## 6. Deterministic controller (`src/lib/moca/controller.ts`)

Finite-state controller over the task plan. It accepts **only** typed events
(`INSTRUCTION_COMPLETED`, `RESPONSE_RECORDED`, `RESPONSE_MISSING`, `TECHNICAL_FAILURE`,
`REVIEW_ACKNOWLEDGED`, `ADVANCE`); unknown events are explicitly rejected. Enforced rules:

- Strict order: instruction → response → advance; item keys must match the current task.
- Replay/timing limits come from the instruction policy (§1) — no event can change them.
- `TECHNICAL_FAILURE` moves the task to `flagged-review`; advancement is blocked until a
  **specialist** acknowledges (`REVIEW_ACKNOWLEDGED`), after which the task is re-administered
  (`awaiting-response`). Flags remain in the session history permanently.
- No event carries free-form instruction/question text, so no LLM (or caller) can improvise
  prompts, hints, repetitions, or time limits.

## 7. Memory scheduling (`verbal-tasks.ts`)

`validateMocaVerbalPlan` enforces: registration before delayed recall; at least
`MOCHA_MIN_INTERVENING_TASKS` (3) intervening tasks between them (demo plan has 8);
delayed-recall specs must carry **no target text fields** (runtime-checked) and must use the
`spontaneous-then-cue` policy. In the controller, a prompted (cued) recall is accepted only
after a spontaneous recall for the same item, and is stored as a **separate record** with its
own `cueLevel` — spontaneous and prompted recall never merge.

## 8. Technical failures (`src/lib/moca/failures.ts`)

Failure kinds: `microphone-unavailable`, `excessive-noise`, `low-transcription-confidence`,
`connection-lost`, `playback-failed`, `recorder-error`. Every flag is typed
`{ …, reviewRequired: true, cognitiveInterpretation: null }` — the type system itself prevents
a technical failure from becoming a cognitive finding. UI copy mirrors this («این موضوع فنی است
و پاسخ شناختی محسوب نمی‌شود»). Connection loss surfaces from recorder upload failures and
browser `offline` paths; playback failures surface from the instruction player.

## 9. Tests & verification (Phase 3)

`npm run test:moca` — **53/53 pass** (Phase 3 adds 20: normalization incl. Arabic/Persian digits
and diacritics, controlled variants; VAD/silence/noise analytics; replay-cap and skip policy;
clip validation; plan/schedule validation; controller ordering, unknown-event rejection,
flag→review→re-administer, spontaneous-vs-cued separation; STT confidence flagging and
word-timestamp normalization with original preservation). Two defects were found by these tests
and fixed: a wrong test expectation, and the controller returning `undefined` for unknown
events (now an explicit rejection).

Also clean: `tsc --noEmit`, `npm run test:research` (26/26), `npm run build`
(routes `/speech/moca/verbal` added).

Browser verification (dev server, demo data only):
- Verbal demo walkthrough: instruction played → typed answer «كتابٌ نمونه» → UI showed original
  preserved and normalized «کتاب نمونه» → controller accepted and advanced to task 2/25.
- Secure storage: with a temporary consented demo session, an in-page generated WAV was POSTed
  to `/api/moca/recordings` → `200 { uploadId, recordingId }`; `GET /api/files/<uploadId>` →
  `200 audio/wav` for an authorized user. Temporary session/recording were removed afterwards.
- Monitor gates from Phase 2 re-verified (patient 404, admin renders).

## 10. Unresolved items (for Phase 4)

1. **Real persistence binding:** the demo walkthrough is browser-local (`sessionId` optional).
   Phase 4 wires controller transitions to `MocaSession` status + `MocaResponse` rows and
   specialist review actions on the server.
2. **STT execution:** interface + server providers exist, but no provider is configured by
   default; enabling one requires the approved privacy/consent workflow and env configuration.
3. **Authorized instructions:** demo clips use one generic non-clinical sentence; licensed
   prerecorded/TTS instruction sets plug into the same clip contract.
4. Deploy note: Phase 3 adds no schema changes. Production still needs the Phase-1 sequence
   (`db push` + seeds) if not yet applied, then pull + build + PM2 restart.
