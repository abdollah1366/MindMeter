import { toPersianDigits } from "./scoring";

export const CLINICIAN_KIND: Record<string, string> = {
  PSYCHOLOGIST: "روانشناس",
  PHYSICIAN: "پزشک / روانپزشک",
};

export const CLINICIAN_STATUS: Record<string, { label: string; style: string }> = {
  PENDING: { label: "در انتظار بررسی", style: "bg-amber-50 text-amber-700" },
  APPROVED: { label: "تأییدشده", style: "bg-emerald-50 text-emerald-700" },
  REJECTED: { label: "ردشده", style: "bg-rose-50 text-rose-700" },
};

export function displayName(u: { firstName: string | null; lastName: string | null; phone?: string | null }) {
  const n = [u.firstName, u.lastName].filter(Boolean).join(" ");
  return n || (u.phone ? toPersianDigits(u.phone) : "بدون نام");
}

/**
 * نام کامل نمایشی متخصص: عنوان + نام، بدون تکرار.
 * اگر عنوان خودش نام کامل را داشته باشد (مثلاً «دکتر علی رضایی») یا نام با عنوان شروع شود
 * (مثلاً نام «دکتر علی» با عنوان «دکتر»)، نام فقط یک بار می‌آید.
 */
export function clinicianFullName(
  profile: { title?: string | null },
  user: { firstName: string | null; lastName: string | null; phone?: string | null },
): string {
  const name = displayName(user).trim();
  const title = (profile.title ?? "").trim().replace(/\s+/g, " ");
  if (!title) return name;
  const bareName = name.startsWith(`${title} `) ? name.slice(title.length + 1).trim() : name;
  if (!bareName || bareName === "بدون نام") return title;
  if (title.includes(bareName)) return title;
  return `${title} ${bareName}`;
}
