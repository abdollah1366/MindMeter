/**
 * روبریک ارزیابی MoCA (فاز ۴) — تنها منبع مجاز قواعد پیشنهاد نمره.
 *
 * موتور فقط قواعدی را اعمال می‌کند که در همین پیکربندی نسخه‌دار تعریف شده‌اند؛
 * هیچ قاعده‌ی بالینی دیگری اختراع نمی‌شود. روبریک نمایشی عمداً برای اغلب
 * قلم‌ها هدف ندارد (قاعده‌ی none) تا پیشنهاد ساخته نشود؛ نسخه‌ی مجاز فارسی
 * با جایگزینی همین پیکربندی (اهداف، کلیدواژه‌ها، آستانه‌ها) وارد سیستم می‌شود.
 * آستانه‌ی روانی کلامی و قواعد جهت‌یابی زمانی، مقادیر چارچوب استانداردند و
 * هنگام واردات نسخه‌ی مجاز باید با آن تأیید شوند.
 */

import type { OrientationKind } from "./matching";

export type MocaRubricItemRule =
  | { kind: "none" }
  | { kind: "memory-match" }
  | { kind: "keyword-match"; keywords: string[] }
  | { kind: "numeric-sequence" }
  | { kind: "unique-count-threshold"; threshold: number }
  | { kind: "orientation"; orientationKind: OrientationKind };

export type MocaRubricItem = {
  maxScore: number;
  rule: MocaRubricItemRule;
  /** اهداف حافظه/توالی عددی (فقط در نسخه‌ی مجاز پر می‌شود؛ نمایشی خالی است). */
  expectedTokens?: string[];
  expectedNumeric?: number[];
};

export type MocaRubric = {
  rubricVersion: string;
  items: Record<string, MocaRubricItem>;
};

export const DEMO_RUBRIC_VERSION = "fa-demo-rubric-0.1.0";

function none(maxScore: number): MocaRubricItem {
  return { maxScore, rule: { kind: "none" } };
}

export const DEMO_MOKA_RUBRIC: MocaRubric = {
  rubricVersion: DEMO_RUBRIC_VERSION,
  items: {
    // دیداری‌ـ‌فضایی/اجرایی — نمایشی: بدون هدف روبریک، پیشنهاد ساخته نمی‌شود.
    "trail-making-b": none(1),
    "cube-copy": none(1),
    "clock-drawing": none(3),
    // نام‌گذاری — نمایشی بدون کلیدواژه‌ی مجاز
    "naming-1": none(1),
    "naming-2": none(1),
    "naming-3": none(1),
    // ثبت فوری بدون نمره است
    "registration-trial-1": none(0),
    "registration-trial-2": none(0),
    "registration-trial-3": none(0),
    // توجه کلامی — اهداف عددی فقط در نسخه‌ی مجاز
    "digit-span-forward": none(1),
    "digit-span-backward": none(1),
    "vigilance-tap": none(1),
    "serial-seven": none(3),
    // زبان
    "sentence-repetition-1": none(1),
    "sentence-repetition-2": none(1),
    "verbal-fluency": { maxScore: 1, rule: { kind: "unique-count-threshold", threshold: 11 } },
    // انتزاع — کلیدواژه‌ها فقط در نسخه‌ی مجاز
    "abstraction-similarity-1": none(1),
    "abstraction-similarity-2": none(1),
    // یادآوری با تأخیر — واژه‌های هدف هرگز در کد نمایشی نیستند
    "delayed-recall-word-1": none(1),
    "delayed-recall-word-2": none(1),
    "delayed-recall-word-3": none(1),
    "delayed-recall-word-4": none(1),
    "delayed-recall-word-5": none(1),
    // جهت‌یابی زمانی از تاریخ اجرا محاسبه می‌شود؛ مکان/شهر نیازمند روبریک مجاز است.
    "orientation-date": { maxScore: 1, rule: { kind: "orientation", orientationKind: "date" } },
    "orientation-month": { maxScore: 1, rule: { kind: "orientation", orientationKind: "month" } },
    "orientation-year": { maxScore: 1, rule: { kind: "orientation", orientationKind: "year" } },
    "orientation-day": { maxScore: 1, rule: { kind: "orientation", orientationKind: "day" } },
    "orientation-place": none(1),
    "orientation-city": none(1),
  },
};

export function rubricItemFor(rubric: MocaRubric, itemKey: string): MocaRubricItem | null {
  return rubric.items[itemKey] ?? null;
}
