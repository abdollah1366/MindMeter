/**
 * نرمال‌سازی متن فارسی MoCA (فاز ۳) — قطعی و قابل تست.
 *
 * قواعد (کنترل‌شده و مستند):
 *  - Unicode NFC.
 *  - حذف اعراب (حرکت‌ها) و کشیدن (تطویل).
 *  - نگاشت نویسه‌های عربی به فارسی: ي→ی، ك→ک، ة→ه، ى→ی، ؤ→و، ۀ→ه، ٱ→ا.
 *  - ارقام عربی/فارسی به ASCII.
 *  - نیم‌فاصله و ZWJ به فاصله تبدیل می‌شوند (برای مقایسه‌ی واژه‌به‌واژه).
 *  - فاصله‌های پیاپی یکی و ابتدا/انتها حذف می‌شود.
 * متن اصلی (original) همیشه دست‌نخورده کنار نسخه‌ی نرمال نگه داشته می‌شود.
 * جایگزینی املایی فقط از نقشه‌ی کنترل‌شده‌ی پروتکل (variants) انجام می‌شود،
 * هرگز با حدس یا مدل زبانی.
 */

const ARABIC_TO_PERSIAN: Record<string, string> = {
  "ي": "ی",
  "ك": "ک",
  "ة": "ه",
  "ى": "ی",
  "ؤ": "و",
  "ۀ": "ه",
  "ٱ": "ا",
};

const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

export function normalizePersianText(input: string): string {
  let result = input.normalize("NFC");
  result = result.replace(/[ً-ٰٟ]/g, "");
  result = result.replace(/ـ/g, "");
  result = [...result].map((char) => ARABIC_TO_PERSIAN[char] ?? char).join("");
  result = result.replace(/[٠-٩]/g, (digit) => String(ARABIC_INDIC_DIGITS.indexOf(digit)));
  result = result.replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)));
  // نشانه‌گذاری: حذف می‌شود تا توکن‌ها پاک بمانند (معنای پاسخ تغییر نمی‌کند).
  result = result.replace(/[،;:؟!«»"'()[\]{}<>.…]/g, " ");
  result = result.replace(/[‌‍]/g, " ");
  result = result.replace(/\s+/g, " ").trim();
  return result;
}

export type MocaNormalizedTranscript = {
  /** متن خام رونویسی — همیشه حفظ می‌شود. */
  original: string;
  normalized: string;
};

export function normalizePersianTranscript(raw: string): MocaNormalizedTranscript {
  return { original: raw, normalized: normalizePersianText(raw) };
}

export function tokenizePersian(normalizedText: string): string[] {
  return normalizedText.split(" ").filter(Boolean);
}

/**
 * جایگزینی کنترل‌شده‌ی گونه‌های املایی: نقشه فقط از پیکربندی پروتکل می‌آید
 * و روی واژه‌های کامل (پس از نرمال‌سازی) اعمال می‌شود.
 */
export function applyControlledVariants(normalizedText: string, variants: Record<string, string> = {}): string {
  if (!Object.keys(variants).length) return normalizedText;
  return tokenizePersian(normalizedText)
    .map((token) => variants[token] ?? token)
    .join(" ");
}

/** متن مقایسه‌ای نهایی: نرمال‌سازی + گونه‌های کنترل‌شده + کوچک‌کردن لاتین. */
export function normalizeForComparison(raw: string, variants: Record<string, string> = {}): string {
  return applyControlledVariants(normalizePersianText(raw), variants).toLowerCase();
}
