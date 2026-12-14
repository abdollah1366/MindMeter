# MoCA Required Audio Assets — Inventory (Phase 6 Audit)

Verified against `src/lib/moca/instructions.ts`, `verbal-tasks.ts`, components, and disk
(`public/` contains **zero** audio files) on 2026-12-14.

## Playback contract (all clips)

Clip model `MocaInstructionClip` (instructions.ts:14): kind `prerecorded | tts | text-only`.
Validation: TTS needs `textFa` + `ttsApproved:true` + `path:null`; prerecorded needs a path
under `/moca-assets/demo/` or `/moca-assets/clinical/` ending `.mp3|.wav|.ogg|.m4a|.webm`;
text-only needs `textFa` + `path:null`. Language fixed `fa-IR`.
Demo policy: max 1 replay (≤2 plays total), no patient skip, continue gated until
`minPlayMs` (1200 ms demo) elapsed, instruction text always visible for TTS/text modes.
Player: `src/components/moca/MocaInstructionPlayer.tsx` (TTS `lang=fa-IR`, rate 0.92;
prerecorded branch with fail-to-text fallback; errors are flagged technically, never scored).

## 1. Demo instruction clips — 25, all runtime TTS (no files exist or are required)

Factory `demoInstructionClipFor` (instructions.ts:74): id `instr-<itemKey>`, kind `tts`,
`path:null`, one generic non-clinical sentence (no real instruction text, no target words —
validators reject stimulus text on specs, verbal-tasks.ts:124). Classification: demo /
DEMO_ONLY. **Existing file status: runtime-only by design; pronunciation depends on the
browser's fa-IR voice — there is no standardized recording to audit.**

| Audio ID | Filename | Task / itemKeys | Format (required) | Playback conditions |
|---|---|---|---|---|
| `instr-naming-1..3` | none (TTS) | naming-1/2/3 | browser TTS fa-IR | ≤2 plays, minPlay 1200 ms, text shown |
| `instr-registration-trial-1..3` | none (TTS) | registration trials 1–3 | browser TTS fa-IR | same, per-trial clip |
| `instr-digit-span-forward`, `instr-digit-span-backward`, `instr-serial-seven` | none (TTS) | attention verbal items | browser TTS fa-IR | same |
| `instr-sentence-repetition-1..2` | none (TTS) | sentence repetition | browser TTS fa-IR | same |
| `instr-verbal-fluency` | none (TTS) | verbal fluency (60 s response window separate) | browser TTS fa-IR | same |
| `instr-abstraction-similarity-1..2` | none (TTS) | abstraction | browser TTS fa-IR | same |
| `instr-delayed-recall-word-1..5` | none (TTS) | delayed recall (spontaneous + cued stages, separate players) | browser TTS fa-IR | same per stage |
| `instr-orientation-date/month/year/day/place/city` | none (TTS) | orientation ×6 | browser TTS fa-IR | same |

No clip exists for `trail-making-b`, `cube-copy`, `clock-drawing` (drawing canvas) or
`vigilance-tap` (runtime tones below).

## 2. Runtime-generated sounds (no files)

| Sound | Source | Parameters | Classification |
|---|---|---|---|
| Vigilance tones | `attention-audio.ts:30` via `AttentionTask.tsx` | 24 WebAudio sine tones, 950 ms interval, 220 ms, 660 Hz standard / 990 Hz target (~20%), seeded order, audio-only | Demo technical stimulus, unscored beyond hit/miss counts |
| Speaker-check tone | `MocaDeviceChecks.tsx` (MocaSpeakerCheck) | 880 Hz sine ~0.9 s; user must confirm hearing | Device check only |

User microphone recordings are responses (private `Upload` storage), not instruction assets.

## 3. Prerecorded clinical instructions — BLOCKED (do not invent scripts)

No prerecorded clip is instantiated anywhere in `src/`; the `<audio>` branch and validator are
ready but unused. For a licensed release, each item needs, from the **authorized script
reference**: filename (`/moca-assets/clinical/instr-<itemKey>.mp3` suggested), format
(MP3 44.1 kHz mono ≥128 kbps recommended; mono WAV acceptable), consistent loudness
(normalized, e.g. −16 LUFS), verified fa-IR pronunciation by a native speaker, timingVersion
matching the licensed protocol, and replay policy per protocol. **This project must not
invent standardized clinical scripts, word lists, or sentences.** Status: BLOCKED on licensed
content (see licensing.md / clinical-limitations.md).

## 4. Defects found

- None in playback paths: missing/failed audio falls back to text + technical flag (tested).
- Environment caveat: browser fa-IR TTS voices vary by device; headless test browser has none
  (fallback paths verified instead) — standardized voice quality is unverifiable until
  prerecorded assets exist.
