import { toPersianDigits } from "@/lib/scoring";
import { formatJalali } from "@/lib/jalali";

export function faNum(n: number | string | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return toPersianDigits(String(n));
}

export function faDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (!Number.isFinite(date.getTime())) return "—";
  return formatJalali(date);
}

export function faDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (!Number.isFinite(date.getTime())) return "—";
  return date.toLocaleString("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "medium", timeStyle: "short" });
}

export const RESPONDENT_LABEL: Record<string, string> = {
  PARENT: "والد/سرپرست",
  TEACHER: "معلم",
  SELF: "خود فرد",
};

export const SESSION_STATUS_LABEL: Record<string, string> = {
  PENDING: "در انتظار پاسخ",
  IN_PROGRESS: "در حال پاسخ‌دهی",
  COMPLETED: "تکمیل‌شده",
  CANCELLED: "لغو‌شده",
};

export const SEX_LABEL: Record<string, string> = {
  MALE: "مرد/پسر",
  FEMALE: "زن/دختر",
  OTHER: "سایر",
  UNKNOWN: "نامشخص",
};

export const MODE_LABEL: Record<string, string> = {
  IN_PERSON: "حضوری در مرکز",
  REMOTE_LINK: "غیرحضوری (لینک)",
  SELF: "خوداجرایی",
};
