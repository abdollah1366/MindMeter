/**
 * توابع خالص ایمنی و ورودی سامانه‌ی همکاری (قابل استفاده در کلاینت، سرور و تست‌ها).
 */
import { isValidOpenScore } from "./analysis";
import type { CareerAnswerValue, CareerAnswers } from "./types";

/** مسیر بازگشت امن فقط داخل بخش /careers؛ جلوگیری از open redirect */
export function safeCareersNext(raw: unknown, fallback = "/careers"): string {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return fallback;
  if (!value.startsWith("/careers")) return fallback;
  if (value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) return fallback;
  if (value === "/careers" || value.startsWith("/careers/") || value.startsWith("/careers?")) return value;
  return fallback;
}

/** خواندن امن JSON پاسخ‌های فرم از FormData */
export function parseAnswersJson(raw: unknown): CareerAnswers {
  if (typeof raw !== "string" || !raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: CareerAnswers = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof key !== "string" || key.length > 80) continue;
      const clean = sanitizeAnswerValue(value);
      if (clean !== undefined) out[key] = clean;
    }
    return out;
  } catch {
    return {};
  }
}

export function sanitizeAnswerValue(value: unknown, depth = 0): CareerAnswerValue | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.slice(0, 5000);
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    if (depth > 0) return undefined;
    return value.filter((v): v is string => typeof v === "string").map((v) => v.slice(0, 80)).slice(0, 30);
  }
  if (typeof value === "object" && depth === 0) {
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const n = typeof v === "number" ? v : v === "" || v === null || v === undefined ? NaN : Number(v);
      if (k.length <= 60 && Number.isFinite(n)) out[k] = n;
    }
    return out;
  }
  return undefined;
}

/**
 * آیا تحلیل قابل اعمال در محاسبه‌ی ارزیابی است؟ (فقط پاسخ‌های تشریحی و امتیاز معتبر ۰ تا ۵)
 * audio و تحلیل ناموفق هرگز وارد امتیاز نمی‌شوند.
 */
export function usableOpenScore(
  kind: string,
  status: string,
  finalScore: number | null | undefined,
  suggestedScore: number | null | undefined,
): number | null {
  if (kind !== "OPEN_ANSWER") return null;
  if (finalScore !== null && finalScore !== undefined && Number.isFinite(finalScore)) return finalScore;
  if (status !== "COMPLETED") return null;
  if (isValidOpenScore(suggestedScore)) return suggestedScore;
  return null;
}
