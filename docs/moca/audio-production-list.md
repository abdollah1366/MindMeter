# MoCA Audio Production List

Source of truth: `NONCLINICAL_AUDIO_SCRIPTS` in `src/lib/moca/multimedia.ts`.
Recording spec: mono, 44.1/48 kHz WAV master → MP3 delivery (≥128 kbps), consistent loudness,
native fa-IR speaker, neutral professional tone. While files are missing, the app uses
browser TTS/text fallback with the same words (demo clips), never a different script.

## Non-clinical files (owner/studio to record)

| # | filename → target path | usage | playback conditions | classification |
|---|---|---|---|---|
| 1 | `welcome-message.mp3` → `/moca-assets/interface/welcome-message.mp3` | Intro welcome | once, before consent; replay ≤2 per instruction policy | nonclinical |
| 2 | `microphone-setup.mp3` → `/moca-assets/interface/microphone-setup.mp3` | Mic check step | at mic-check step; replay ≤2 | nonclinical |
| 3 | `speaker-setup.mp3` → `/moca-assets/interface/speaker-setup.mp3` | Speaker check step | at speaker-check step; replay ≤2 | nonclinical |
| 4 | `drawing-practice.mp3` → `/moca-assets/practice/drawing-practice.mp3` | Practice drawing | practice step only | nonclinical |
| 5 | `touchscreen-practice.mp3` → `/moca-assets/practice/touchscreen-practice.mp3` | Practice touch/points | practice step only | nonclinical |
| 6 | `technical-error-notification.mp3` → `/moca-assets/interface/technical-error-notification.mp3` | Any playback/recording failure | on technical failure only; never scored | nonclinical |
| 7 | `assessment-completion.mp3` → `/moca-assets/interface/assessment-completion.mp3` | Completion step | once at end | nonclinical |

### Exact Persian scripts

1. **welcome-message** — «به ارزیابی شناختی مونترال خوش آمدید. در این آزمون کوتاه، چند تمرین ساده برای بررسی توجه، حافظه، زبان و جهت‌یابی انجام می‌شود. لازم نیست نگران باشید؛ اگر خسته شدید، می‌توانید کمی استراحت کنید و بعد ادامه دهید.»
2. **microphone-setup** — «حالا میکروفون را بررسی می‌کنیم. لطفاً چند کلمه با صدای معمولی صحبت کنید تا مطمئن شویم صدای شما به‌خوبی شنیده می‌شود. اگر صدایی شنیده نشد، می‌توانید پاسخ‌ها را تایپ کنید.»
3. **speaker-setup** — «یک صدای نمونه پخش می‌شود. اگر آن را شنیدید، دکمه‌ی شنیدم را بزنید. اگر صدایی نشنیدید، صدای دستگاه را بیشتر کنید یا هدفون وصل کنید.»
4. **drawing-practice** — «در این تمرین کوتاه، یک شکل ساده روی صفحه بکشید؛ مثلاً یک خانه یا یک ستاره. نگران درست بودن آن نباشید؛ فقط تمرین است تا با صفحه آشنا شوید.»
5. **touchscreen-practice** — «حالا نقاط روی صفحه را به ترتیب شماره لمس کنید و آن‌ها را به هم وصل کنید. نقطه‌ی درست بعدی مشخص نمی‌شود؛ فقط به ترتیب شماره‌ها پیش بروید.»
6. **technical-error-notification** — «متأسفانه در پخش یا ضبط صدا مشکلی پیش آمد. متن دستور روی صفحه نمایش داده می‌شود و می‌توانید پاسخ را تایپ کنید. این مشکل هیچ اثری بر نتیجه‌ی شما ندارد و متخصص آن را بررسی می‌کند.»
7. **assessment-completion** — «ارزیابی امروز به پایان رسید. از همکاری شما سپاسگزاریم. نتیجه پس از بررسی متخصص در پرونده‌ی شما ثبت می‌شود و متخصص آن را با شما در میان می‌گذارد.»

## Authorized clinical instruction audio (identifiers only — BLOCKED)

25 required recordings `instr-<itemKey>.mp3` for the verbal demo items (naming-1..3,
registration-trial-1..3, digit-span-forward/backward, serial-seven, sentence-repetition-1..2,
verbal-fluency, abstraction-similarity-1..2, delayed-recall-word-1..5, orientation-date/
month/year/day/place/city), target `uploads/moca-authorized/audio/` (private, never public).
Exact scripts, pauses, replay rules and order must come from the authorized protocol —
**none are reproduced or paraphrased here**, and clinical mode rejects their absence.
`npm run moca:assets:check` reports all 25 as UNAUTHORIZED until imported with license
reference + SHA-256 via the admin panel.
