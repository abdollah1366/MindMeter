/**
 * مجوزهای ریزدانه‌ی پنل مدیریت (فاز ۱۴) — نقش «منشی» زیرمجموعه‌ی ادمین است.
 *
 * مدل: کاربر با نقش SECRETARY یا ADMIN می‌تواند ماژول‌های مجاز را در ستون
 * `adminPermissions` (JSON آرایه‌ای از کلیدهای ماژول) داشته باشد.
 * برای ADMIN ستون خالی/null یعنی دسترسی کامل؛ برای SECRETARY خالی یعنی هیچ ماژولی.
 * این فایل خالص است؛ لایه‌ی سرور آن را با requireAdmin ترکیب می‌کند.
 */

export const ADMIN_MODULES = {
  dashboard: "داشبورد",
  users: "کاربران و مراجعان",
  clinicians: "متخصصان",
  applications: "درخواست‌های همکاری (قدیمی)",
  careers: "فرصت‌های همکاری",
  conners: "ارزیابی کانرز",
  subscriptions: "اشتراک متخصصان",
  appointments: "نوبت‌ها و پرداخت‌ها",
  referrals: "ارجاع‌ها",
  tickets: "تیکت‌های پشتیبانی",
  payouts: "تسویه با متخصصان",
  blog: "وبلاگ",
  team: "تیم و همراهان",
  tests: "تست‌ها",
  norms: "هنجارها",
  courses: "آکادمی",
  coupons: "کدهای تخفیف",
  moca: "موکا",
  audit: "سوابق دسترسی",
  analytics: "آمار بازدید",
  credits: "اعتبار و کیف پول",
} as const;

export type AdminModuleKey = keyof typeof ADMIN_MODULES;

/** ماژول‌های پیش‌فرض منشی: عملیات روزمره‌ی پذیرش (بدون مالی/تنظیمات حساس). */
export const SECRETARY_DEFAULT_MODULES: AdminModuleKey[] = [
  "dashboard",
  "users",
  "appointments",
  "tickets",
  "referrals",
  "courses",
];

export function parseAdminPermissions(raw: string | null | undefined): AdminModuleKey[] | null {
  if (!raw?.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((v): v is AdminModuleKey => typeof v === "string" && v in ADMIN_MODULES);
  } catch {
    return null;
  }
}

/** دسترسی کامل وقتی ستون مجوز خالی است (ادمین‌های قبلی بدون تغییر رفتار باقی می‌مانند). */
export function canAccessAdminModule(
  user: { role: string; adminPermissions?: string | null },
  module: AdminModuleKey,
): boolean {
  if (user.role === "ADMIN") {
    const perms = parseAdminPermissions(user.adminPermissions);
    return perms === null || perms.includes(module);
  }
  if (user.role === "SECRETARY") {
    const perms = parseAdminPermissions(user.adminPermissions);
    return perms !== null && perms.includes(module);
  }
  return false;
}

export function serializeAdminPermissions(modules: readonly string[]): string | null {
  const valid = modules.filter((m): m is AdminModuleKey => m in ADMIN_MODULES);
  if (!valid.length) return null;
  return JSON.stringify([...new Set(valid)]);
}
