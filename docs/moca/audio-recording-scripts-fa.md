# Persian Audio Recording Scripts (non-clinical) + Clinical Identifiers

Source of truth in code: `NONCLINICAL_AUDIO_SCRIPTS` (`src/lib/moca/multimedia.ts`),
mirrored in `scripts/prepare-moca-audio.py`. Voice used for generated deliveries:
Piper `fa_IR-amir-medium` (adult male, local synthesis, duration-scaled calm delivery).
Master WAVs: `uploads/moca-audio-masters/` (private). Deliveries: MP3 mono 44.1 kHz
128 kbps, loudnorm −16 LUFS / −1.5 dBTP (`docs/moca/audio-inventory.json` for hashes).

| # | scriptId | file | playback conditions | classification |
|---|---|---|---|---|
| 1 | welcome-message | `/moca-assets/interface/welcome-message.mp3` | intro, before consent; ≤2 plays | nonclinical interface |
| 2 | microphone-setup | `/moca-assets/interface/microphone-setup.mp3` | mic-check step; ≤2 plays | nonclinical preparation |
| 3 | speaker-setup | `/moca-assets/interface/speaker-setup.mp3` | speaker-check step; ≤2 plays | nonclinical preparation |
| 4 | drawing-practice | `/moca-assets/practice/drawing-practice.mp3` | practice step only | nonclinical practice |
| 5 | touchscreen-practice | `/moca-assets/practice/touchscreen-practice.mp3` | practice step only | nonclinical practice |
| 6 | technical-error-notification | `/moca-assets/interface/technical-error-notification.mp3` | only on playback/recording failure | nonclinical interface |
| 7 | assessment-completion | `/moca-assets/interface/assessment-completion.mp3` | completion step, once | nonclinical interface |

## Exact scripts (as recorded)

1. **welcome-message** — «به ارزیابی شناختی مونترال خوش آمدید. در این آزمون کوتاه، چند تمرین ساده برای بررسی توجه، حافظه، زبان و جهت‌یابی انجام می‌شود. لازم نیست نگران باشید؛ اگر خسته شدید، می‌توانید کمی استراحت کنید و بعد ادامه دهید.»
2. **microphone-setup** — «حالا میکروفون را بررسی می‌کنیم. لطفاً چند کلمه با صدای معمولی صحبت کنید تا مطمئن شویم صدای شما به‌خوبی شنیده می‌شود. اگر صدایی شنیده نشد، می‌توانید پاسخ‌ها را تایپ کنید.»
3. **speaker-setup** — «یک صدای نمونه پخش می‌شود. اگر آن را شنیدید، دکمه‌ی شنیدم را بزنید. اگر صدایی نشنیدید، صدای دستگاه را بیشتر کنید یا هدفون وصل کنید.»
4. **drawing-practice** — «در این تمرین کوتاه، یک شکل ساده روی صفحه بکشید؛ مثلاً یک خانه یا یک ستاره. نگران درست بودن آن نباشید؛ فقط تمرین است تا با صفحه آشنا شوید.»
5. **touchscreen-practice** — «حالا نقاط روی صفحه را به ترتیب شماره لمس کنید و آن‌ها را به هم وصل کنید. نقطه‌ی درست بعدی مشخص نمی‌شود؛ فقط به ترتیب شماره‌ها پیش بروید.»
6. **technical-error-notification** — «متأسفانه در پخش یا ضبط صدا مشکلی پیش آمد. متن دستور روی صفحه نمایش داده می‌شود و می‌توانید پاسخ را تایپ کنید. این مشکل هیچ اثری بر نتیجه‌ی شما ندارد و متخصص آن را بررسی می‌کند.»
7. **assessment-completion** — «ارزیابی امروز به پایان رسید. از همکاری شما سپاسگزاریم. نتیجه پس از بررسی متخصص در پرونده‌ی شما ثبت می‌شود و متخصص آن را با شما در میان می‌گذارد.»

## Clinical instruction audio (identifiers only)

25 required recordings `instr-<itemKey>.mp3` (naming×3, registration×3, digit spans,
serial-seven, repetition×2, fluency, abstraction×2, delayed-recall×5, orientation×6) →
private `uploads/moca-authorized/audio/`. Scripts, pauses and replay rules must come from
the authorized protocol verbatim — **none are reproduced, paraphrased, or synthesized here**.
TTS is never silently substituted for an official standardized recording.
