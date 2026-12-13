/**
 * MoCA (Montreal Cognitive Assessment) — قراردادهای پایه‌ی فاز ۱.
 *
 * این فایل فقط ساختار استاندارد نمره‌دهی (۸ حوزه، مجموع ۳۰) و انواع داده را نگه می‌دارد؛
 * هیچ محتوای آزمون (محرک/کلمه/دستورالعمل رسمی) در کد وجود ندارد. محتوای مجاز فارسی
 * از طریق Content Manifest نسخه‌دار وارد می‌شود (src/lib/moca/content.ts).
 */

export const MOCHA_ASSESSMENT_SLUG = "moca";
export const MOCHA_TITLE_FA = "ارزیابی شناختی مونترال (موکا)";
export const MOCHA_TITLE_EN = "Montreal Cognitive Assessment (MoCA)";
export const MOCHA_CATEGORY_SLUG = "language";
export const MOCHA_LANGUAGE = "fa-IR" as const;
/** طبقه‌بندی بالینی ثابت آزمون: غربالگری شناختی چندحوزه‌ای */
export const MOCHA_CLINICAL_CLASSIFICATION = "Multidomain Cognitive Screening Assessment";
export const MOCHA_ESTIMATED_MINUTES = "10-15 دقیقه (طبق پروتکل مجاز)";

/** حوزه‌های نمره‌دار به ترتیب اجرای استاندارد؛ مجموع سقف‌ها ۳۰ است. */
export const MOCHA_SCORED_DOMAINS = [
  { key: "visuospatialExecutive", titleFa: "دیداری‌ـ‌فضایی / اجرایی", titleEn: "Visuospatial / Executive", maxScore: 5 },
  { key: "naming", titleFa: "نام‌گذاری", titleEn: "Naming", maxScore: 3 },
  { key: "attention", titleFa: "توجه", titleEn: "Attention", maxScore: 6 },
  { key: "language", titleFa: "زبان", titleEn: "Language", maxScore: 3 },
  { key: "abstraction", titleFa: "انتزاع", titleEn: "Abstraction", maxScore: 2 },
  { key: "delayedRecall", titleFa: "یادآوری با تأخیر", titleEn: "Delayed Recall", maxScore: 5 },
  { key: "orientation", titleFa: "جهت‌یابی", titleEn: "Orientation", maxScore: 6 },
] as const;

export type MocaScoredDomainKey = (typeof MOCHA_SCORED_DOMAINS)[number]["key"];

/** ثبت فوری (Immediate Registration): بدون نمره؛ پاسخ تلاش‌های یادگیری جدا ذخیره می‌شود. */
export const MOCHA_REGISTRATION_DOMAIN = {
  key: "registration",
  titleFa: "ثبت فوری",
  titleEn: "Immediate Memory Registration",
  maxScore: 0,
} as const;

export type MocaDomainKey = MocaScoredDomainKey | typeof MOCHA_REGISTRATION_DOMAIN.key;

export const MOCHA_TOTAL_MAX_SCORE = MOCHA_SCORED_DOMAINS.reduce((sum, domain) => sum + domain.maxScore, 0);

/** وضعیت‌های ماشین حالت جلسه (فاز ۱). */
export const MOCHA_SESSION_STATUSES = [
  "CREATED",
  "CONSENT_PENDING",
  "READY",
  "IN_PROGRESS",
  "PAUSED",
  "TECHNICAL_INTERRUPTION",
  "COMPLETED",
  "AI_PROCESSING",
  "PENDING_SPECIALIST_REVIEW",
  "FINALIZED",
  "CANCELLED",
] as const;
export type MocaSessionStatus = (typeof MOCHA_SESSION_STATUSES)[number];

/** شیوه‌های اجرای مجاز آزمون. */
export const MOCHA_ADMINISTRATION_MODES = ["SPECIALIST", "AI_SUPERVISED", "RESEARCH_DEMO"] as const;
export type MocaAdministrationMode = (typeof MOCHA_ADMINISTRATION_MODES)[number];

export const MOCHA_CONSENT_STATUSES = ["PENDING", "GRANTED", "DECLINED", "WITHDRAWN"] as const;
export type MocaConsentStatus = (typeof MOCHA_CONSENT_STATUSES)[number];

/* ---------- DTOهای آماده‌ی فاز ۲ (رابط‌های اجرایی آینده) ---------- */

/** پاسخ یک قلم نمره‌دار. نبود پاسخ (missing) با پاسخ غلط متفاوت است و نباید صفر شود. */
export type MocaItemResponseInput = {
  itemKey: string;
  score: number | null;
  missing: boolean;
  /** فقط برای یادآوری با تأخیر: پاسخ با راهنمایی (نشانه) داده شده است. */
  cueAssisted?: boolean;
  cueLevel?: "none" | "category" | "multipleChoice" | null;
  rawResponse?: unknown;
  responseTimeMs?: number | null;
};

/** تلاش‌های یادگیری ثبت فوری: آرایه‌ای از تلاش‌ها، هر تلاش آرایه‌ای از واژه‌های بازگو‌شده. */
export type MocaRegistrationInput = {
  trials: string[][];
};

/** یک خط ترسیمی (برای trail/cube/clock) جهت ذخیره‌ی خام نقاشی. */
export type MocaDrawingStroke = {
  points: { x: number; y: number; t?: number }[];
  color?: string;
};

/** زمینه‌ی ثابت جلسه هنگام ایجاد (اسنپ‌شات سن/تحصیلات از پرونده گرفته می‌شود). */
export type MocaSessionContextInput = {
  patientId: string;
  specialistId: string | null;
  age: number | null;
  educationYears: number | null;
  language?: typeof MOCHA_LANGUAGE;
  administrationMode: MocaAdministrationMode;
  consentStatus: MocaConsentStatus;
};
