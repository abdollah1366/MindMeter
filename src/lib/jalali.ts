import { toGregorian, toJalaali } from "jalaali-js";

export const JALALI_MONTHS = [
  "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
  "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
];

export function jalaliToDate(jy: number, jm: number, jd: number) {
  const { gy, gm, gd } = toGregorian(jy, jm, jd);
  return new Date(Date.UTC(gy, gm - 1, gd));
}

export function dateToJalali(date: Date) {
  return toJalaali(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

export function ageFrom(birth: Date, now = new Date()) {
  let age = now.getFullYear() - birth.getUTCFullYear();
  const m = now.getMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getUTCDate())) age--;
  return age;
}

export function formatJalali(date: Date) {
  return date.toLocaleDateString("fa-IR", { year: "numeric", month: "long", day: "numeric" });
}

export function currentJalaliYear() {
  return toJalaali(new Date()).jy;
}

/** تعداد روزهای یک ماه جلالی (اسفند در سال کبیسه ۳۰ است) */
export function jalaliMonthLength(jy: number, jm: number): number {
  const first = jalaliToDate(jy, jm, 1).getTime();
  const [ny, nm] = jm === 12 ? [jy + 1, 1] : [jy, jm + 1];
  const next = jalaliToDate(ny, nm, 1).getTime();
  return Math.round((next - first) / 86_400_000);
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

/**
 * تبدیل مقدار ورودی تاریخ (ISO میلادی یا جلالی با اسلش) به ISO میلادی + زمان.
 * سال زیر ۱۷۰۰ جلالی فرض می‌شود (هم‌قاعده با parseTehranDateTime).
 */
export function parseDateInputValue(raw: string): { iso: string; time: string } | null {
  const s = raw.trim();
  if (!s) return null;
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?$/.exec(s);
  if (!m) return null;
  let [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  if (y < 1700) {
    if (d > jalaliMonthLength(y, mo)) return null;
    const g = toGregorian(y, mo, d);
    [y, mo, d] = [g.gy, g.gm, g.gd];
  } else {
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  }
  const time = m[4] ? `${pad2(Number(m[4]))}:${pad2(Number(m[5]))}` : "00:00";
  return { iso: `${y}-${pad2(mo)}-${pad2(d)}`, time };
}

/** نمایش جلالی (لاتین) یک تاریخ ISO برای ورودی انتخاب‌گر: «1405/08/20» */
export function formatJalaliInput(iso: string): string {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(iso.trim());
  if (!m) return "";
  const j = dateToJalali(new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))));
  return `${j.jy}/${pad2(j.jm)}/${pad2(j.jd)}`;
}
