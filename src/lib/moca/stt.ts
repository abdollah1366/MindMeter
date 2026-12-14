/**
 * رابط مستقل از ارائه‌دهنده برای ضبط‌به‌متن فارسی (فاز ۳).
 *
 * این فایل فقط قرارداد و ارزیابی کیفیت است؛ پیاده‌سازی‌های واقعی در
 * stt.server.ts (سرور) هستند و هرگز از مرورگر صدا را به ارائه‌دهنده‌ی خارجی
 * نمی‌فرستند مگر با پیکربندی صریح سرور و گردش رضایت تأییدشده.
 * فایل صوتی اصلی همیشه حفظ می‌شود؛ رونویسی روی آن نوشته نمی‌شود.
 */

import { technicalFlag, type MocaTechnicalFlag } from "./failures";
import { normalizePersianText } from "./normalize-fa";

export const MOCHA_STT_LANGUAGE = "fa-IR" as const;

export type MocaTranscriptionWord = {
  text: string;
  startMs: number;
  endMs: number;
  /** ۰ تا ۱؛ در صورت نبود پشتیبانی ارائه‌دهنده null است. */
  confidence: number | null;
};

export type MocaTranscriptionResult = {
  /** متن خام رونویسی — بدون تغییر حفظ می‌شود. */
  text: string;
  words: MocaTranscriptionWord[];
  /** اطمینان کلی ۰ تا ۱ یا null اگر ارائه‌دهنده برنگرداند. */
  confidence: number | null;
  provider: string;
  model: string | null;
  durationMs: number;
  language: typeof MOCHA_STT_LANGUAGE;
  /** زبان تشخیص‌داده‌شده توسط مدل (فاز ۸)؛ برای پرچم language-mismatch. */
  detectedLanguage?: string | null;
  /** خلاصه‌ی VAD سرویس (حجم گفتار/سکوت) — فایل اصلی دست‌نخورده می‌ماند. */
  vad?: { speechMs: number; speechSegments: number; peak: number; rms: number; clearlyEmpty: boolean } | null;
  /** خروجی مدل دوم (routing) در صورت اجرا؛ اختلاف برای بازبینی متخصص حفظ می‌شود. */
  secondary?: { model: string; text: string | null; confidence: number | null; error?: string } | null;
  /** پرچم‌های کیفیت برگشتی از سرویس (مثلاً no-speech-detected). */
  qualityFlags?: string[];
};

/** تأخیر تلاش مجدد با backoff نمایی (فاز ۸) — خالص و تست‌پذیر. */
export function sttRetryDelayMs(attempt: number): number {
  const exponent = Math.max(0, attempt - 1);
  return Math.min(30_000, 2000 * 4 ** exponent);
}

/** فقط خطاهای گذرای شبکه/سرور ارزش تلاش مجدد دارند؛ خطای مدل/اعتبارسنجی تکرار نمی‌شود. */
export function isTransientSttError(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes("stt-http-5") ||
    m.includes("fetch failed") ||
    m.includes("econnreset") ||
    m.includes("econnrefused") ||
    m.includes("etimedout") ||
    m.includes("timeout") ||
    m.includes("abort") ||
    m.includes("network")
  );
}

export type MocaSttRequest = {
  audio: Blob | ArrayBuffer;
  mimeType: string;
  language: typeof MOCHA_STT_LANGUAGE;
};

export interface MocaSttProvider {
  readonly id: string;
  transcribe(request: MocaSttRequest): Promise<MocaTranscriptionResult>;
}

export const MOCHA_LOW_CONFIDENCE_THRESHOLD = 0.6;

export type MocaTranscriptionAssessment = {
  lowConfidence: boolean;
  emptyTranscript: boolean;
  flags: MocaTechnicalFlag[];
};

/**
 * ارزیابی کیفیت رونویسی: اعتماد پایین فقط پرچم فنی می‌سازد.
 * این تابع هرگز نتیجه‌ی شناختی استنتاج نمی‌کند.
 */
export function assessTranscription(
  result: MocaTranscriptionResult,
  itemKey: string | null,
  threshold: number = MOCHA_LOW_CONFIDENCE_THRESHOLD,
): MocaTranscriptionAssessment {
  const lowConfidence = result.confidence !== null && result.confidence < threshold;
  const emptyTranscript = result.text.trim().length === 0;
  const flags: MocaTechnicalFlag[] = [];
  if (lowConfidence) flags.push(technicalFlag("low-transcription-confidence", itemKey));
  return { lowConfidence, emptyTranscript, flags };
}

export type MocaNormalizedWord = MocaTranscriptionWord & { normalizedText: string };

export type MocaNormalizedTranscription = MocaTranscriptionResult & {
  normalizedText: string;
  normalizedWords: MocaNormalizedWord[];
};

/** نسخه‌ی نرمال‌شده‌ی رونویسی در کنار متن و واژه‌های خام (با دست‌نخورده ماندن آن‌ها). */
export function normalizeTranscription(result: MocaTranscriptionResult): MocaNormalizedTranscription {
  return {
    ...result,
    normalizedText: normalizePersianText(result.text),
    normalizedWords: result.words.map((word) => ({ ...word, normalizedText: normalizePersianText(word.text) })),
  };
}

/** کلید ایدمپوتنسی کار رونویسی: هر (پاسخ، هش صوت) حداکثر یک‌بار پردازش می‌شود. */
export function transcriptionJobKey(responseId: string, audioHashHex: string): string {
  return `moca-stt:${responseId}:${audioHashHex.slice(0, 16)}`;
}
