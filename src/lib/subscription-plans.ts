/**
 * منطق خالص پلن‌های اشتراک متخصصان.
 *
 * این فایل هیچ وابستگی‌ای به دیتابیس یا React ندارد تا در تست‌های Node هم
 * قابل استفاده باشد. عملیات دیتابیسی در `src/lib/subscriptions.ts` است.
 */
export const DAY = 24 * 60 * 60 * 1000;

/** دوره‌ی آزمایشی رایگان برای هر متخصص تأییدشده */
export const TRIAL_DAYS = 14;
/** سقف تمدید دوره‌ی آزمایشی در صورت فعالیت واقعی */
export const TRIAL_ACTIVE_DAYS = 30;
/** تعداد اجرای تست هدیه در دوره‌ی آزمایشی */
export const TRIAL_TEST_QUOTA = 5;

export type PlanSeed = {
  code: string;
  name: string;
  days: number;
  price: number;
  /** تعداد اجرای تست برای مراجع در هر دوره */
  testQuota: number;
  description: string;
  features: string[];
  sort: number;
};

/** پلن‌های پیش‌فرض؛ مدیر می‌تواند قیمت، مدت و سهمیه‌ی تست را از پنل مدیریت تغییر دهد. */
export const DEFAULT_PLANS: PlanSeed[] = [
  {
    code: "monthly",
    name: "اشتراک ماهانه",
    days: 30,
    price: 290_000,
    testQuota: 20,
    description: "مناسب شروع فعالیت و پذیرش مراجعان تازه",
    features: [
      "نمایش پروفایل در فهرست متخصصان",
      "پذیرش نوبت و ویزیت صوتی/تصویری",
      "دسترسی به پرونده و یادداشت بالینی مراجعان",
      "۲۰ اجرای تست برای مراجعان در هر ماه",
      "فروش دوره و دریافت تسویه",
    ],
    sort: 10,
  },
  {
    code: "quarterly",
    name: "اشتراک سه‌ماهه",
    days: 90,
    price: 790_000,
    testQuota: 75,
    description: "برای فعالیت پیوسته و پذیرش مراجعان بیشتر",
    features: [
      "همه‌ی امکانات اشتراک ماهانه",
      "۷۵ اجرای تست برای مراجعان در سه ماه",
      "حدود ۹٪ صرفه‌جویی نسبت به پرداخت ماهانه",
    ],
    sort: 20,
  },
  {
    code: "yearly",
    name: "اشتراک سالانه",
    days: 365,
    price: 2_900_000,
    testQuota: 365,
    description: "برای متخصصانی که بلندمدت فعالیت می‌کنند",
    features: [
      "همه‌ی امکانات اشتراک سه‌ماهه",
      "۳۶۵ اجرای تست برای مراجعان در سال",
      "حدود ۱۸٪ صرفه‌جویی نسبت به پرداخت ماهانه",
    ],
    sort: 30,
  },
];

export function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * DAY);
}

export function planFeatures(plan: { features: string }): string[] {
  try {
    const value: unknown = JSON.parse(plan.features);
    if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  } catch {
    // داده‌ی قدیمی یا نامعتبر؛ فهرست خالی برگردانده می‌شود.
  }
  return [];
}

/** تعداد روز باقی‌مانده تا پایان اشتراک (بدون منفی). */
export function daysLeft(endsAt: Date, now = new Date()) {
  return endsAt > now ? Math.max(0, Math.ceil((endsAt.getTime() - now.getTime()) / DAY)) : 0;
}

/**
 * آیا دوره‌ی آزمایشی باید تا سقف ۳۰ روز تمدید شود؟
 * فقط وقتی فعالیت وجود دارد، هنوز تمدید نشده و سقف نگذشته است.
 */
export function shouldExtendTrial(
  trial: { kind: string; startsAt: Date; endsAt: Date; extendedAt: Date | null },
  activityTotal: number,
  now = new Date(),
) {
  if (trial.kind !== "TRIAL" || trial.extendedAt) return false;
  if (activityTotal <= 0) return false;
  const cap = addDays(trial.startsAt, TRIAL_ACTIVE_DAYS);
  return now < cap && trial.endsAt < cap;
}
