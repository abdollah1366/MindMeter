/**
 * انواع مربوط به ثبت ارزیابی تأثیر لکنت بر زندگی (OASES).
 *
 * OASES یک ابزار استاندارد دارای حق نشر است. این ماژول گویه‌های رسمی را
 * بازتولید نمی‌کند و نمره‌ای محاسبه نمی‌کند؛ فقط نمره‌های بخش‌ها و نمره‌ی کل را
 * که متخصص از فرم رسمی استخراج کرده است ثبت و نمایش می‌دهد. بنابراین هیچ
 * آستانه، برچسب شدت یا تفسیر بالینی در این ماژول ارائه نمی‌شود.
 */

export const OASES_FORMS = [
  { id: "A", label: "OASES-A — بزرگسال (۱۸ سال و بالاتر)", itemCount: 100 },
  { id: "T", label: "OASES-T — نوجوان (۱۳ تا ۱۷ سال)", itemCount: 80 },
  { id: "S", label: "OASES-S — کودک مدرسه‌ای (۷ تا ۱۲ سال)", itemCount: 60 },
] as const;

export const OASES_SECTIONS = [
  { id: "I", label: "بخش I: اطلاعات کلی" },
  { id: "II", label: "بخش II: واکنش‌ها به لکنت" },
  { id: "III", label: "بخش III: ارتباط در موقعیت‌های روزمره" },
  { id: "IV", label: "بخش IV: کیفیت زندگی" },
] as const;

/** نمره‌های نسخه‌های جدید OASES روی مقیاس ۱ تا ۵ گزارش می‌شوند. */
export const OASES_SCORE_MIN = 1;
export const OASES_SCORE_MAX = 5;

export type OasesStoredResult = {
  key: "oases";
  version: 1;
  form: { id: string; label: string; itemCount: number };
  sections: { id: string; label: string; score: number }[];
  overallScore: number;
  notes: string | null;
  evaluator: {
    clinicianProfileId: string;
    clinicianUserId: string;
    kind: "PSYCHOLOGIST" | "PHYSICIAN";
  };
  assessedAt: string;
};
