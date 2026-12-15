# Cognitive Metrics Dictionary (experimental — NOT validated)

Machine source: `COGNITIVE_METRIC_DEFINITIONS` in `src/lib/moca/cognitive-metrics.ts`.
All rows: validationStatus `exploratory-not-validated`; missing data renders «—» (null),
never 0; none feed the standard 30-point total; no composite index is produced.

| id | شاخص | تعریف | واحد | روش محاسبه | منبع داده |
|---|---|---|---|---|---|
| speech-duration | مدت گفتار | مدت ضبط پاسخ | s | durationMs فایل | MocaAudioRecording |
| speech-rate | سرعت گفتار | واژه/دقیقه | واژه/دقیقه | شمار واژه متن ÷ مدت | transcript + duration |
| repetition-frequency | بسامد تکرار واژه | بیشترین تکرار پیاپی یک واژه | بار | اسکن توالی نرمال‌شده | transcriptNormalized |
| drawing-duration | مدت نقاشی | بازه اولین تا آخرین نقطه | s | max(t)−min(t) | strokesJson |
| stroke-count | تعداد ضربه‌ها | شمار سکته‌های قلم | عدد | شمار strokes | strokesJson |
| pen-lifts | بلندکردن قلم | سکته‌ها منهای یک | عدد | strokeCount−1 | strokesJson |
| drawing-path-length | طول مسیر نقاشی | مجموع سگمنت‌های درون سکته | نسبی ۰..۱ | فاصله اقلیدسی متوالی | strokesJson |
| trail-completion-time | زمان تکمیل Trail | اولین انتخاب تا گره پایانی | s | completionMs ذخیره‌شده | raw.trail |
| trail-incorrect-connections | اتصال نادرست Trail | ضربه روی گره نادرست | عدد | شمار رویداد ناموفق | raw.trail |
| task-completion-time | مدت کل اجرا | شروع تا پایان جلسه | s | completedAt−startedAt | MocaSession |

Previously captured items intentionally **not** offered as metrics (not stored):
response latency per item (no per-item presentedAt stamp), pause durations from audio
(no VAD segment storage), correction latency. Speech-rate uses the normalized transcript
word count over recording duration (STT-dependent; flagged experimental).
