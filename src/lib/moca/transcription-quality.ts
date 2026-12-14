/**
 * پرچم‌های کیفیت رونویسی (فاز ۸) — تشخیص خالص الگوهای مشکوک، هرگز حذف یا اصلاح متن.
 *
 * تکرارهای قانونی بیمار (مثل پاسخ‌های روانی/تکراری) هرگز خودکار حذف نمی‌شوند؛
 * فقط برای بازبینی متخصص پرچم می‌خورند. هیچ پاسخ موردانتظاری در این منطق وجود ندارد.
 */

import { normalizePersianText } from "./normalize-fa";

export type TranscriptionQualityInput = {
  text: string;
  durationMs: number;
  wordConfidences?: (number | null)[];
  detectedLanguage?: string | null;
  vadSpeechMs?: number | null;
};

function tokensOf(text: string): string[] {
  return normalizePersianText(text)
    .replace(/[^\u0600-\u06FFa-zA-Z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/** تکرار متوالی یک توکن یا دوبیته (حلقه‌ی توهم) — با آستانه‌ی محافظه‌کارانه. */
export function hasRepeatedLoop(text: string): boolean {
  const tokens = tokensOf(text);
  if (tokens.length < 4) return false;
  let run = 1;
  for (let i = 1; i < tokens.length; i++) {
    run = tokens[i] === tokens[i - 1] ? run + 1 : 1;
    if (run >= 4) return true;
  }
  // حلقه‌ی دوتوکنی: ababab…
  let phraseRun = 1;
  for (let i = 2; i + 1 < tokens.length + 1 && i + 1 <= tokens.length - 1; i++) {
    const same = tokens[i] === tokens[i - 2] && tokens[i + 1] === tokens[i - 1];
    phraseRun = same ? phraseRun + 1 : 1;
    if (phraseRun >= 3) return true;
  }
  return false;
}

export function detectTranscriptionFlags(input: TranscriptionQualityInput): string[] {
  const flags: string[] = [];
  const text = input.text.trim();
  const tokens = tokensOf(text);

  if (text.length > 0 && hasRepeatedLoop(text)) flags.push("repeated-loop-suspected");
  if (input.durationMs > 0 && text.length > 0) {
    const charsPerSecond = text.length / (input.durationMs / 1000);
    if (charsPerSecond > 40) flags.push("transcript-too-long-for-audio");
  }
  if ((input.vadSpeechMs ?? 0) > 800 && text.length === 0) flags.push("empty-transcript-with-speech");
  const confidences = (input.wordConfidences ?? []).filter((c): c is number => typeof c === "number");
  if (confidences.length >= 3) {
    const avg = confidences.reduce((s, c) => s + c, 0) / confidences.length;
    if (avg < 0.35) flags.push("low-word-confidence");
  }
  if (input.detectedLanguage && input.detectedLanguage !== "fa") flags.push("language-mismatch");
  if (tokens.length > 0 && tokens.length < 2 && input.durationMs > 8000) {
    flags.push("very-short-transcript-for-long-audio");
  }
  return flags;
}

/** آیا دو متن (خروجی دو مدل) به‌طور معنادار اختلاف دارند؟ */
export function transcriptsDisagree(a: string, b: string): boolean {
  const na = tokensOf(a).join(" ");
  const nb = tokensOf(b).join(" ");
  return na !== nb;
}
