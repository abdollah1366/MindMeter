/**
 * تعریف‌ها و ثابت‌های مجموعه آزمون‌های کانرز (نسخه‌های بازنگری‌شده و CAARS کوتاه).
 *
 * ⚠️ وضعیت حقوقی/علمی: BLOCKED_REFERENCE_REQUIRED
 * متن گویه‌ها، کلید رسمی، جداول هنجار و نقاط برش در این فایل‌ها «نمایشی» و ساختگی‌اند
 * و صرفاً برای توسعه و تست زیرساخت استفاده می‌شوند. هیچ‌کدام نسخه‌ی استاندارد یا
 * اعتبارسنجی‌شده نیستند و آزمون‌ها تا تأمین راهنمای رسمی MHS و مجوز دیجیتال
 * منتشر یا فعال نمی‌شوند. (رجوع: docs/conners/phase-1-2-architecture-and-references.md)
 */

export const CONNERS_ENGINE_VERSION = "conners-engine-v1";
export const CONNERS_DEFINITION_VERSION = "demo-0.1.0";
export const CONNERS_KEY_VERSION = "demo-key-v1";
export const CONNERS_LICENSE_STATUS = "DEMO_ONLY" as const;

export const CONNERS_SLUGS = ["conners-parent", "conners-teacher", "conners-adult"] as const;
export type ConnersSlug = (typeof CONNERS_SLUGS)[number];
export type ConnersRespondentType = "PARENT" | "TEACHER" | "SELF";
export type ConnersSex = "MALE" | "FEMALE" | "OTHER" | "UNKNOWN";

export type ConnersScalePlan = {
  key: string;
  title: string;
  itemIds: string[];
};

export type ConnersDefinitionMeta = {
  slug: ConnersSlug;
  respondentType: ConnersRespondentType;
  /** محدوده سنی نمایشی مجاز برای اعمال هنجار (پس از تأمین راهنما با مقادیر رسمی جایگزین می‌شود) */
  ageMin: number;
  ageMax: number;
  definitionVersion: string;
  scoringKeyVersion: string;
  scales: ConnersScalePlan[];
  /** ضرایب پایایی برای RCI؛ تا منبع رسمی تأمین نشود null است و RCI محاسبه نمی‌شود */
  reliability: Record<string, { sd: number; coefficient: number } | null> | null;
};

const qRange = (from: number, to: number): string[] =>
  Array.from({ length: to - from + 1 }, (_, i) => `q${from + i}`);

export const CONNERS_META: Record<ConnersSlug, ConnersDefinitionMeta> = {
  "conners-parent": {
    slug: "conners-parent",
    respondentType: "PARENT",
    ageMin: 6,
    ageMax: 18,
    definitionVersion: "owner-parent-v1",
    scoringKeyVersion: "owner-parent-key-v1",
    reliability: null,
    // کلید چهارشاخصی فرم والدین ارائه‌شده توسط مالک سایت (فرم کوتاه ۲۶ گویه‌ای)
    scales: [
      { key: "oppositional", title: "رفتار مقابله‌ای و نافرمانی", itemIds: ["q2", "q6", "q11", "q16", "q20", "q24"] },
      { key: "cognitive_problems", title: "مشکلات شناختی و نقص توجه", itemIds: ["q3", "q8", "q12", "q17", "q21", "q25"] },
      { key: "hyperactivity", title: "بیش‌فعالی", itemIds: ["q4", "q7", "q9", "q14", "q18", "q22", "q23"] },
      { key: "adhd_index", title: "شاخص بیش‌فعالی و نقص توجه کانرز", itemIds: ["q1", "q5", "q10", "q11", "q13", "q15", "q18", "q19", "q21", "q23", "q25", "q26"] },
    ],
  },
  "conners-teacher": {
    slug: "conners-teacher",
    respondentType: "TEACHER",
    // جامعه هنجاریابی فارسی (شهیم و همکاران، ۱۳۸۶): دانش‌آموزان ۶ تا ۱۱ سال دبستان‌های شیراز
    ageMin: 6,
    ageMax: 11,
    definitionVersion: "owner-ctrs-v1",
    scoringKeyVersion: "owner-ctrs-key-v1",
    reliability: null,
    // مقیاس درجه‌بندی کانرز — فرم معلم (CTRS) بلند ۳۸ گویه‌ای، ترجمه فارسی شهیم و همکاران (۱۳۸۶)
    // به روایت فایل ارائه‌شده توسط مالک سایت: سه حیطه چاپی فرم + نمره کل؛ بدون گویه معکوس (۰ تا ۳ برای همه گویه‌ها).
    scales: [
      { key: "classroom_behavior", title: "رفتار در کلاس", itemIds: qRange(1, 21) },
      { key: "group_participation", title: "مشارکت گروهی", itemIds: qRange(22, 28) },
      { key: "attitude_to_authority", title: "نگرش به مراجع قدرت", itemIds: qRange(29, 38) },
      { key: "total_score", title: "نمره کل مقیاس درجه‌بندی کانرز", itemIds: qRange(1, 38) },
    ],
  },
  "conners-adult": {
    slug: "conners-adult",
    respondentType: "SELF",
    ageMin: 18,
    ageMax: 99,
    definitionVersion: "owner-sv-v1",
    scoringKeyVersion: "caars-sv-key-v1.0.0",
    reliability: null,
    // CAARS-S:SV (غربالگری خودگزارشی ۳۰ گویه‌ای) — کلید چهارشاخصی:
    // کمبود توجه ۹، بیش‌فعالی/تکانشگری ۹، شاخص ADHD ‏۱۲، نشانگان کلی = مجموع دو شاخص اول (۱۸).
    scales: [
      { key: "inattention", title: "کمبود توجه", itemIds: ["q1", "q9", "q13", "q14", "q15", "q19", "q21", "q29", "q30"] },
      { key: "hyperactivity_impulsivity", title: "بیش‌فعالی و تکانشگری", itemIds: ["q2", "q3", "q4", "q6", "q8", "q11", "q18", "q20", "q25"] },
      { key: "adhd_index", title: "شاخص ADHD", itemIds: ["q5", "q7", "q10", "q12", "q16", "q17", "q22", "q23", "q24", "q26", "q27", "q28"] },
      { key: "adhd_total_symptoms", title: "نشانگان کلی ADHD", itemIds: ["q1", "q2", "q3", "q4", "q6", "q8", "q9", "q11", "q13", "q14", "q15", "q18", "q19", "q20", "q21", "q25", "q29", "q30"] },
    ],
  },
};

/** کلیدهای مشترک والد/معلم برای مقایسه (فقط روی نمره استاندارد) */
export const CONNERS_COMMON_COMPARE_KEYS = ["oppositional", "cognitive_problems", "hyperactivity", "adhd_index"] as const;

/**
 * طبقه‌بندی شدت نمایشی روی نمره T.
 * ⚠️ این مرزها placeholder زیرساختی‌اند و نقاط برش رسمی نسخه‌ها نیستند.
 */
export const DEMO_SEVERITY_BANDS: { key: string; label: string; maxT: number }[] = [
  { key: "LOW", label: "محدوده پایین", maxT: 54 },
  { key: "AVERAGE", label: "محدوده متوسط", maxT: 59 },
  { key: "ABOVE_AVERAGE", label: "بالاتر از متوسط", maxT: 64 },
  { key: "ELEVATED", label: "افزایش‌یافته", maxT: 69 },
  { key: "VERY_ELEVATED", label: "بسیار افزایش‌یافته", maxT: Number.POSITIVE_INFINITY },
];
export const DEMO_BAND_SOURCE = "DEMO_PLACEHOLDER_BANDS_NOT_OFFICIAL";

export function bandForT(t: number): { key: string; label: string } {
  for (const b of DEMO_SEVERITY_BANDS) if (t <= b.maxT) return { key: b.key, label: b.label };
  const last = DEMO_SEVERITY_BANDS[DEMO_SEVERITY_BANDS.length - 1];
  return { key: last.key, label: last.label };
}

export const CONNERS_TIMEPOINTS: { key: string; label: string }[] = [
  { key: "BASELINE", label: "پیش‌آزمون (خط پایه)" },
  { key: "MID", label: "میان‌آزمون" },
  { key: "POST", label: "پس‌آزمون" },
  { key: "FOLLOWUP_1M", label: "پیگیری یک‌ماهه" },
  { key: "FOLLOWUP_3M", label: "پیگیری سه‌ماهه" },
  { key: "FOLLOWUP_6M", label: "پیگیری شش‌ماهه" },
  { key: "CUSTOM", label: "سایر (با عنوان آزاد)" },
];

export function connersTimepointLabel(key: string, custom?: string | null): string {
  if (key === "CUSTOM") return custom?.trim() || "سایر";
  return CONNERS_TIMEPOINTS.find((t) => t.key === key)?.label ?? key;
}

export const DEMO_DISCLAIMER =
  "نسخه‌ی نمایشی (DEMO_ONLY): گویه‌ها، کلید نمره‌گذاری و هنجارهای این اجرا مصنوعی و صرفاً برای توسعه و تست زیرساخت‌اند و فاقد اعتبار بالینی‌اند. نتیجه‌ی این اجرا مبنای تشخیص نیست.";

export function isConnersSlug(slug: string): slug is ConnersSlug {
  return (CONNERS_SLUGS as readonly string[]).includes(slug);
}
