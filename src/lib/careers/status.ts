/**
 * وضعیت‌های درخواست همکاری، وضعیت موقعیت‌ها و نمایش ساده‌شده برای متقاضی.
 * این فایل خالص است و در سرور، کلاینت و تست‌ها مشترک است.
 */

export const APPLICATION_STATUS_KEYS = [
  "DRAFT",
  "SUBMITTED",
  "AWAITING_ANALYSIS",
  "ANALYZED",
  "AWAITING_REVIEW",
  "DOCUMENTS_NEEDED",
  "INTERVIEW_INVITED",
  "AWAITING_INTERVIEW",
  "INTERVIEW_COMPLETED",
  "PRACTICAL_INVITED",
  "TRIAL_PERIOD",
  "CONTRACT_NEGOTIATION",
  "ACCEPTED",
  "TALENT_BANK",
  "REJECTED",
  "APPLICANT_WITHDRAWN",
  "ARCHIVED",
] as const;

export type CareerApplicationStatus = (typeof APPLICATION_STATUS_KEYS)[number];

export const APPLICATION_STATUS_LABEL: Record<CareerApplicationStatus, string> = {
  DRAFT: "پیش‌نویس",
  SUBMITTED: "ثبت‌شده",
  AWAITING_ANALYSIS: "در انتظار تحلیل",
  ANALYZED: "تحلیل‌شده",
  AWAITING_REVIEW: "در انتظار بررسی مدیر",
  DOCUMENTS_NEEDED: "نیاز به مدارک",
  INTERVIEW_INVITED: "دعوت به مصاحبه",
  AWAITING_INTERVIEW: "در انتظار مصاحبه",
  INTERVIEW_COMPLETED: "مصاحبه انجام‌شده",
  PRACTICAL_INVITED: "دعوت به ارزیابی عملی",
  TRIAL_PERIOD: "دوره‌ی آزمایشی",
  CONTRACT_NEGOTIATION: "مذاکره‌ی قرارداد",
  ACCEPTED: "پذیرفته‌شده",
  TALENT_BANK: "بانک استعدادها",
  REJECTED: "ردشده",
  APPLICANT_WITHDRAWN: "انصراف متقاضی",
  ARCHIVED: "بایگانی‌شده",
};

export const LEGACY_STATUS_MAP: Record<string, CareerApplicationStatus> = {
  NEW: "SUBMITTED",
  REVIEWED: "AWAITING_REVIEW",
  SHORTLISTED: "INTERVIEW_INVITED",
  REJECTED: "REJECTED",
};

/** وضعیت‌هایی که درخواست را «فعال» نگه می‌دارند و مانع درخواست تکراری در همان موقعیت می‌شوند. */
export const ACTIVE_APPLICATION_STATUSES: CareerApplicationStatus[] = [
  "SUBMITTED",
  "AWAITING_ANALYSIS",
  "ANALYZED",
  "AWAITING_REVIEW",
  "DOCUMENTS_NEEDED",
  "INTERVIEW_INVITED",
  "AWAITING_INTERVIEW",
  "INTERVIEW_COMPLETED",
  "PRACTICAL_INVITED",
  "TRIAL_PERIOD",
  "CONTRACT_NEGOTIATION",
];

export const TERMINAL_APPLICATION_STATUSES: CareerApplicationStatus[] = [
  "DRAFT",
  "ACCEPTED",
  "TALENT_BANK",
  "REJECTED",
  "APPLICANT_WITHDRAWN",
  "ARCHIVED",
];

export function isCareerApplicationStatus(value: string): value is CareerApplicationStatus {
  return (APPLICATION_STATUS_KEYS as readonly string[]).includes(value);
}

/** نگاشت وضعیت‌های قدیمی (NEW/REVIEWED/SHORTLISTED/REJECTED) به وضعیت جدید. */
export function normalizeApplicationStatus(status: string | null | undefined): CareerApplicationStatus {
  const s = (status ?? "").trim().toUpperCase();
  if (isCareerApplicationStatus(s)) return s;
  if (LEGACY_STATUS_MAP[s]) return LEGACY_STATUS_MAP[s];
  return "SUBMITTED";
}

export function isActiveApplicationStatus(status: string | null | undefined): boolean {
  return ACTIVE_APPLICATION_STATUSES.includes(normalizeApplicationStatus(status));
}

export function isTerminalApplicationStatus(status: string | null | undefined): boolean {
  return TERMINAL_APPLICATION_STATUSES.includes(normalizeApplicationStatus(status));
}

export type PublicStatusTone = "brand" | "sky" | "amber" | "violet" | "emerald" | "slate" | "rose";

export type PublicStatusView = {
  key: string;
  label: string;
  description: string;
  tone: PublicStatusTone;
  order: number;
};

const PUBLIC_BY_STATUS: Record<CareerApplicationStatus, PublicStatusView> = {
  DRAFT: {
    key: "DRAFT",
    label: "پیش‌نویس",
    description: "این درخواست هنوز ارسال نشده است.",
    tone: "slate",
    order: 0,
  },
  SUBMITTED: {
    key: "UNDER_REVIEW",
    label: "ثبت‌شده — در صف بررسی",
    description: "درخواست شما با موفقیت دریافت شد و در نوبت بررسی است.",
    tone: "brand",
    order: 1,
  },
  AWAITING_ANALYSIS: {
    key: "UNDER_REVIEW",
    label: "در حال بررسی اولیه",
    description: "پاسخ‌های شما در حال آماده‌سازی برای بررسی است.",
    tone: "brand",
    order: 2,
  },
  ANALYZED: {
    key: "UNDER_REVIEW",
    label: "در حال بررسی",
    description: "درخواست شما بررسی اولیه را پشت سر گذاشته و در انتظار بازبینی انسانی است.",
    tone: "sky",
    order: 3,
  },
  AWAITING_REVIEW: {
    key: "UNDER_REVIEW",
    label: "در حال بررسی",
    description: "تیم مایندمتر در حال بررسی درخواست شماست.",
    tone: "sky",
    order: 4,
  },
  DOCUMENTS_NEEDED: {
    key: "DOCUMENTS_NEEDED",
    label: "نیاز به تکمیل مدارک",
    description: "برای ادامه‌ی بررسی، مدرک یا توضیح تکمیلی از طریق پرتال بارگذاری کنید.",
    tone: "amber",
    order: 5,
  },
  INTERVIEW_INVITED: {
    key: "INTERVIEW",
    label: "دعوت به مصاحبه",
    description: "جزئیات مصاحبه در پرتال شما آمده است؛ لطفاً آن را بررسی کنید.",
    tone: "violet",
    order: 6,
  },
  AWAITING_INTERVIEW: {
    key: "INTERVIEW",
    label: "در انتظار مصاحبه",
    description: "زمان مصاحبه‌ی شما هماهنگ شده است.",
    tone: "violet",
    order: 7,
  },
  INTERVIEW_COMPLETED: {
    key: "INTERVIEW",
    label: "مصاحبه انجام شد — در حال جمع‌بندی",
    description: "نتیجه‌ی مصاحبه در حال بررسی است.",
    tone: "violet",
    order: 8,
  },
  PRACTICAL_INVITED: {
    key: "PRACTICAL",
    label: "ارزیابی عملی / مهارتی",
    description: "برای مرحله‌ی بعدی یک ارزیابی عملی در نظر گرفته شده است.",
    tone: "sky",
    order: 9,
  },
  TRIAL_PERIOD: {
    key: "TRIAL",
    label: "دوره‌ی آزمایشی",
    description: "شرایط و زمان‌بندی دوره‌ی آزمایشی با شما هماهنگ می‌شود.",
    tone: "brand",
    order: 10,
  },
  CONTRACT_NEGOTIATION: {
    key: "FINAL",
    label: "مرحله‌ی نهایی و قرارداد",
    description: "درخواست شما به مرحله‌ی هماهنگی نهایی رسیده است.",
    tone: "emerald",
    order: 11,
  },
  ACCEPTED: {
    key: "ACCEPTED",
    label: "پذیرفته‌شده",
    description: "نتیجه‌ی نهایی اعلام شده است؛ جزئیات از طریق تیم مایندمتر ارسال می‌شود.",
    tone: "emerald",
    order: 12,
  },
  TALENT_BANK: {
    key: "TALENT_BANK",
    label: "بانک استعدادها",
    description: "اطلاعات شما با رضایت خودتان برای فرصت‌های آینده نگهداری می‌شود.",
    tone: "brand",
    order: 13,
  },
  REJECTED: {
    key: "CLOSED",
    label: "پایان بررسی",
    description: "بررسی این درخواست در این مرحله به پایان رسیده است.",
    tone: "rose",
    order: 14,
  },
  APPLICANT_WITHDRAWN: {
    key: "WITHDRAWN",
    label: "انصراف شما",
    description: "شما این درخواست را پس گرفته‌اید.",
    tone: "slate",
    order: 15,
  },
  ARCHIVED: {
    key: "ARCHIVED",
    label: "بایگانی‌شده",
    description: "این درخواست بایگانی شده است.",
    tone: "slate",
    order: 16,
  },
};

/** نمایش ساده‌شده و امن برای متقاضی؛ هیچ امتیاز، تحلیل یا یادداشت داخلی در آن نیست. */
export function publicStatusFor(status: string | null | undefined): PublicStatusView {
  return PUBLIC_BY_STATUS[normalizeApplicationStatus(status)];
}

export function publicStatusToneClass(tone: PublicStatusTone): string {
  switch (tone) {
    case "brand":
      return "bg-brand-50 text-brand-700 border-brand-100";
    case "sky":
      return "bg-sky-50 text-sky-700 border-sky-100";
    case "amber":
      return "bg-amber-50 text-amber-800 border-amber-100";
    case "violet":
      return "bg-violet-50 text-violet-700 border-violet-100";
    case "emerald":
      return "bg-emerald-50 text-emerald-700 border-emerald-100";
    case "rose":
      return "bg-rose-50 text-rose-700 border-rose-100";
    default:
      return "bg-slate-100 text-slate-600 border-slate-200";
  }
}

// ─────────────────────────── وضعیت موقعیت شغلی ───────────────────────────

export const POSITION_STATUSES = ["RECRUITING", "LIMITED", "TALENT_BANK", "COMING_SOON", "FULL", "INACTIVE"] as const;
export type CareerPositionStatus = (typeof POSITION_STATUSES)[number];

export const POSITION_STATUS_META: Record<
  CareerPositionStatus,
  { label: string; description: string; accepting: boolean; tone: PublicStatusTone; style: string }
> = {
  RECRUITING: {
    label: "در حال جذب",
    description: "درخواست همکاری برای این موقعیت باز است.",
    accepting: true,
    tone: "emerald",
    style: "bg-emerald-50 text-emerald-700 border-emerald-100",
  },
  LIMITED: {
    label: "ظرفیت محدود",
    description: "برای تعداد محدودی همکار در حال بررسی درخواست هستیم.",
    accepting: true,
    tone: "amber",
    style: "bg-amber-50 text-amber-800 border-amber-100",
  },
  TALENT_BANK: {
    label: "بانک استعدادها",
    description: "در حال حاضر جذب فعال نیست؛ می‌توانید با رضایت جداگانه در بانک استعدادها ثبت کنید.",
    accepting: true,
    tone: "brand",
    style: "bg-brand-50 text-brand-700 border-brand-100",
  },
  COMING_SOON: {
    label: "به‌زودی",
    description: "این موقعیت هنوز برای دریافت درخواست فعال نشده است.",
    accepting: false,
    tone: "slate",
    style: "bg-slate-100 text-slate-600 border-slate-200",
  },
  FULL: {
    label: "تکمیل ظرفیت",
    description: "ظرفیت این موقعیت تکمیل شده است.",
    accepting: false,
    tone: "slate",
    style: "bg-slate-100 text-slate-600 border-slate-200",
  },
  INACTIVE: {
    label: "غیرفعال",
    description: "این موقعیت در حال حاضر غیرفعال است.",
    accepting: false,
    tone: "slate",
    style: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

export function isPositionStatus(value: string): value is CareerPositionStatus {
  return (POSITION_STATUSES as readonly string[]).includes(value);
}

export function positionStatusMeta(value: string) {
  return POSITION_STATUS_META[isPositionStatus(value) ? value : "INACTIVE"];
}

/** آیا موقعیت اجازه‌ی دریافت درخواست دارد؟ */
export function isPositionAccepting(position: { status: string; active: boolean }): boolean {
  return position.active && isPositionStatus(position.status) && POSITION_STATUS_META[position.status].accepting;
}

export const COOPERATION_TYPE_OPTIONS = [
  "تمام‌وقت",
  "پاره‌وقت",
  "پروژه‌ای / قراردادی",
  "ساعتی",
  "کارمزد / پورسانتی",
  "کارآموزی",
  "همکاری پژوهشی",
  "همکاری آموزشی",
] as const;

export const PAYMENT_MODEL_OPTIONS = [
  "حقوق ماهانه",
  "دستمزد ساعتی",
  "مبلغ پروژه‌ای",
  "پورسانت / کمیسیون",
  "سهم از درآمد",
  "کمک‌هزینه / بورسیه",
  "توافقی بر اساس شرایط",
] as const;

export const DEFAULT_TRIAL_DAYS = 7;

/** برچسب فارسی برای متقاضی از مدل‌های همکاری/پرداخت (ذخیره‌شده به‌صورت JSON رشته‌ای). */
export function parseStringList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
  } catch {
    return [];
  }
}

export function safeJsonList(raw: string | null | undefined): string[] {
  return parseStringList(raw);
}
