/**
 * خرابی‌های فنی اجرای کلامی MoCA (فاز ۳).
 *
 * اصل قاطع: خطای فنی (میکروفون، نویز، رونویسی، اتصال، پخش) هرگز به‌عنوان
 * نقص شناختی تفسیر نمی‌شود. هر پرچم فنی صراحتاً `cognitiveInterpretation: null`
 * دارد و قلم را برای بازبینی متخصص علامت می‌زند.
 */

export const TECHNICAL_FAILURE_KINDS = [
  "microphone-unavailable",
  "excessive-noise",
  "audio-clipping",
  "low-transcription-confidence",
  "connection-lost",
  "playback-failed",
  "recorder-error",
] as const;

export type MocaTechnicalFailureKind = (typeof TECHNICAL_FAILURE_KINDS)[number];

export type MocaTechnicalFlag = {
  kind: MocaTechnicalFailureKind;
  itemKey: string | null;
  /** همیشه true: قلم نیازمند بازبینی متخصص است. */
  reviewRequired: true;
  /** همیشه null (قفل تایپی): خرابی فنی معادل ارزیابی شناختی نیست. */
  cognitiveInterpretation: null;
  messageFa: string;
};

export const TECHNICAL_FAILURE_MESSAGES: Record<MocaTechnicalFailureKind, string> = {
  "microphone-unavailable": "میکروفون در دسترس نیست؛ این قلم نیازمند بررسی متخصص است و به‌عنوان پاسخ شناختی شمرده نمی‌شود.",
  "excessive-noise": "نویز محیط بیش از حد تشخیص داده شد؛ کیفیت ضبط برای قضاوت شناختی کافی نیست و قلم نیازمند بازبینی متخصص است.",
  "audio-clipping": "صدای ضبط‌شده دچار بریدگی (clipping) است؛ قلم نیازمند بازبینی متخصص است و به‌عنوان پاسخ شناختی شمرده نمی‌شود.",
  "low-transcription-confidence": "اعتماد رونویسی خودکار پایین است؛ متن شنیده‌شده باید توسط متخصص بازبینی شود.",
  "connection-lost": "ارتباط در میانه‌ی ضبط قطع شد؛ قلم نیازمند بررسی متخصص است.",
  "playback-failed": "پخش دستور صوتی انجام نشد؛ قلم نیازمند بررسی متخصص است.",
  "recorder-error": "ضبط صدا با خطا مواجه شد؛ قلم نیازمند بررسی متخصص است.",
};

export function technicalFlag(kind: MocaTechnicalFailureKind, itemKey: string | null): MocaTechnicalFlag {
  return {
    kind,
    itemKey,
    reviewRequired: true,
    cognitiveInterpretation: null,
    messageFa: TECHNICAL_FAILURE_MESSAGES[kind],
  };
}
