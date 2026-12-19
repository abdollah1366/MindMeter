/** کلاس‌های ظاهری و قالب‌بندی مشترک صفحات پنل مدیریت همکاری (خالص). */

export const ADMIN_INPUT =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
export const ADMIN_LABEL = "block text-xs font-bold text-slate-700";
export const ADMIN_CARD = "rounded-2xl border border-slate-200 bg-white p-4 sm:p-5";
export const ADMIN_BTN =
  "rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-brand-700 disabled:opacity-60";
export const ADMIN_BTN_GHOST =
  "rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition hover:border-brand-300";

export function fa(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

export function faDateTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (!Number.isFinite(d.getTime())) return "—";
  try {
    return d.toLocaleString("fa-IR", { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return "—";
  }
}

export function faDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (!Number.isFinite(d.getTime())) return "—";
  try {
    return d.toLocaleDateString("fa-IR", { dateStyle: "medium" });
  } catch {
    return "—";
  }
}

export function faDateInput(date: Date): string {
  // قالب YYYY-MM-DD برای input[type=date] (میلادی؛ مرورگر خودش نمایش محلی می‌دهد)
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseStoredJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function isHttpUrl(value: string | null | undefined): value is string {
  return Boolean(value && /^https?:\/\/[^\s<>"']+$/i.test(value) && value.length <= 300);
}

export function formatToman(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${fa(value.toLocaleString("en-US"))} تومان`;
}
