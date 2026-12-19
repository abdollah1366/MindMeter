/**
 * ثابت‌ها و انواع مشترک پنل مدیریت همکاری (خالص؛ بدون وابستگی به دیتابیس).
 */

export type AdminActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
};

export const CAREERS_ADMIN_NAV: { href: string; label: string }[] = [
  { href: "/admin/careers", label: "داشبورد" },
  { href: "/admin/careers/applications", label: "درخواست‌ها" },
  { href: "/admin/careers/positions", label: "موقعیت‌ها" },
  { href: "/admin/careers/categories", label: "دسته‌بندی‌ها" },
  { href: "/admin/careers/forms", label: "فرم‌ها و نسخه‌ها" },
  { href: "/admin/careers/talent-pool", label: "بانک استعدادها" },
  { href: "/admin/careers/notifications", label: "صف اعلان‌ها" },
  { href: "/admin/careers/data-requests", label: "درخواست‌های داده" },
];

export const APPLICATION_SOURCE_LABEL: Record<string, string> = {
  CAREERS: "سامانه‌ی جدید همکاری",
  LEGACY: "فرم قدیمی (۳۸ سؤالی)",
};

export const INTERVIEW_CRITERIA: { key: string; label: string }[] = [
  { key: "communication", label: "ارتباط مؤثر و شنونده‌ی فعال" },
  { key: "expertise", label: "دانش تخصصی و تسلط بر نقش" },
  { key: "reliability", label: "نظم، مسئولیت‌پذیری و پیگیری" },
  { key: "motivation", label: "انگیزه و تناسب با ارزش‌های همکاری" },
  { key: "problem_solving", label: "حل مسئله و تفکر تحلیلی" },
];

export const INTERVIEW_TYPE_LABEL: Record<string, string> = {
  ONLINE: "آنلاین",
  PHONE: "تلفنی",
  IN_PERSON: "حضوری",
};

export const INTERVIEW_STATUS_LABEL: Record<string, string> = {
  SCHEDULED: "زمان‌بندی‌شده",
  COMPLETED: "برگزارشده",
  NO_SHOW: "عدم حضور",
  CANCELLED: "لغو‌شده",
};

export const INTERVIEW_OUTCOME_LABEL: Record<string, string> = {
  CONTINUE: "ادامه‌ی فرایند",
  HOLD: "نگه‌داشت برای بررسی بیشتر",
  NOT_CONTINUE: "عدم ادامه از این مرحله",
};

export const PRACTICAL_STATUS_LABEL: Record<string, string> = {
  INVITED: "دعوت‌شده",
  SCHEDULED: "زمان‌بندی‌شده",
  COMPLETED: "انجام‌شده",
  CANCELLED: "لغو‌شده",
};

export const TRIAL_STATUS_LABEL: Record<string, string> = {
  PLANNED: "برنامه‌ریزی‌شده",
  ACTIVE: "در حال انجام",
  COMPLETED: "پایان‌یافته",
  CANCELLED: "لغو‌شده",
};

export const TRIAL_OUTCOME_LABEL: Record<string, string> = {
  PASS: "موفق — ادامه به مرحله‌ی قرارداد",
  EXTEND: "نیاز به تمدید/بازبینی",
  END: "پایان دوره بدون ادامه",
};

export const DATA_REQUEST_STATUS_LABEL: Record<string, string> = {
  PENDING: "در انتظار بررسی",
  IN_REVIEW: "در حال بررسی",
  DONE: "انجام‌شده",
  REJECTED: "رد‌شده / قابل انجام نبود",
};

export const NOTIFICATION_STATUS_LABEL: Record<string, string> = {
  QUEUED: "در صف",
  SENDING: "در حال ارسال",
  SENT: "ارسال‌شده",
  FAILED: "ناموفق",
  SKIPPED: "رد‌شده (بدون ارسال)",
};

export const AI_STATUS_LABEL: Record<string, string> = {
  PENDING: "در صف تحلیل",
  PROCESSING: "در حال تحلیل",
  COMPLETED: "تحلیل‌شده (پیشنهادی)",
  NEEDS_REVIEW: "نیازمند بازبینی",
  FAILED: "ناموفق",
};

export const NOTIFICATION_TEMPLATE_LABEL: Record<string, string> = {
  SUBMISSION_RECEIVED: "تأیید دریافت درخواست (متقاضی)",
  ADMIN_NEW_APPLICATION: "اطلاع درخواست جدید (مدیر)",
  DOCUMENTS_NEEDED: "درخواست مدارک",
  INTERVIEW_INVITATION: "دعوت به مصاحبه",
  INTERVIEW_REMINDER: "یادآوری مصاحبه",
  PRACTICAL_INVITATION: "دعوت به ارزیابی عملی",
  TRIAL_INVITATION: "دعوت به دوره‌ی آزمایشی",
  STATUS_CHANGE: "تغییر وضعیت",
  FINAL_OUTCOME: "نتیجه‌ی نهایی",
  TALENT_POOL: "بانک استعدادها",
  TALENT_INVITATION: "دعوت همکاری از بانک استعدادها",
  DATA_REQUEST: "درخواست اصلاح/حذف داده",
};

export const TRIAL_DEFAULT_DAYS_SETTING_KEY = "careersTrialDefaultDays";
export const DEFAULT_TRIAL_DAYS = 7;
export const MIN_TRIAL_DAYS = 1;
export const MAX_TRIAL_DAYS = 30;

export function clampTrialDays(raw: unknown, fallback = DEFAULT_TRIAL_DAYS): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < MIN_TRIAL_DAYS || n > MAX_TRIAL_DAYS) return fallback;
  return n;
}

export const TALENT_POOL_RETENTION_SETTING_KEY = "careersTalentPoolRetentionDays";
export const DEFAULT_TALENT_POOL_RETENTION_DAYS = 180;

export function clampRetentionDays(raw: unknown, fallback = DEFAULT_TALENT_POOL_RETENTION_DAYS): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 30 || n > 730) return fallback;
  return n;
}

/** متن اخلاقی/حقوقی ثابت درباره‌ی تصمیم‌گیری */
export const HUMAN_DECISION_NOTE =
  "امتیازها و تحلیل‌های این صفحه پیشنهادی و محرمانه‌اند؛ تصمیم نهایی درباره‌ی درخواست باید انسانی، مستند و مبتنی بر شواهد چندگانه باشد و هیچ امتیازی به‌تنهایی مبنای رد یا پذیرش نیست.";
