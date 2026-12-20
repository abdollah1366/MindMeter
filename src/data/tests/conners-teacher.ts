import type { AnswerOption, PsychTest, ResultRange } from "@/lib/types";
import { CONNERS_META } from "@/lib/conners/types";

/**
 * ⚠️ تعریف نمایشی کانرز معلمان (CTRS-R:S) — DEMO_ONLY.
 * کلید نمره‌گذاری فرم معلمان مستقل از فرم والدین است؛ نگاشت زیر نمایشی و ساختگی است
 * و پس از تأمین راهنمای رسمی MHS و مجوز دیجیتال جایگزین می‌شود.
 */

const OPTIONS: AnswerOption[] = [
  { label: "هرگز", value: 0 },
  { label: "گاهی", value: 1 },
  { label: "اغلب", value: 2 },
  { label: "همیشه", value: 3 },
];

function demoBands(maxRaw: number): ResultRange[] {
  const labels: [string, string][] = [
    ["محدوده پایین (نمایشی)", "باند نمایشی"],
    ["محدوده متوسط (نمایشی)", "باند نمایشی"],
    ["بالاتر از متوسط (نمایشی)", "باند نمایشی"],
    ["افزایش‌یافته (نمایشی)", "باند نمایشی"],
    ["بسیار افزایش‌یافته (نمایشی)", "باند نمایشی"],
  ];
  const bounds = Array.from({ length: labels.length + 1 }, (_, i) => Math.round((i * (maxRaw + 1)) / labels.length));
  return labels.map(([title, description], i) => ({
    min: bounds[i],
    max: i === labels.length - 1 ? maxRaw : bounds[i + 1] - 1,
    title,
    description,
  }));
}

const meta = CONNERS_META["conners-teacher"];
const primaryScaleOf = new Map<string, string>();
for (const plan of meta.scales) for (const id of plan.itemIds) if (!primaryScaleOf.has(id)) primaryScaleOf.set(id, plan.key);

const connersTeacher: PsychTest = {
  slug: "conners-teacher",
  code: "CTRS-R:S",
  title: "مقیاس کانرز معلمان — فرم کوتاه",
  englishTitle: "Conners' Teacher Rating Scale – Revised: Short Form",
  shortDescription: "فرم کوتاه کانرز معلمان برای ارزیابی نشانه‌های نقص توجه و بیش‌فعالی در محیط آموزشی.",
  about:
    "مقیاس کانرز معلمان (فرم کوتاه بازنگری‌شده) رفتار کودک را از دیدگاه معلم در محیط آموزشی در چهار شاخص رفتار مقابله‌ای، مشکلات شناختی/نقص توجه، بیش‌فعالی و شاخص ADHD کانرز ارزیابی می‌کند. این فرم ابزار غربالگری و کمک‌تشخیصی است و جایگزین مصاحبه و قضاوت بالینی نیست.",
  instructions:
    "لطفاً بر اساس مشاهده‌ی رفتار کودک در محیط آموزشی به هر گویه پاسخ دهید. پاسخ درست یا غلطی وجود ندارد؛ اولین برداشت خود را ثبت کنید.",
  category: "children",
  alsoIn: ["mental-health", "adhd"],
  audience: "معلمان کودکان و نوجوانان",
  estimatedMinutes: 10,
  options: OPTIONS,
  questions: Array.from({ length: 28 }, (_, i) => ({
    id: `q${i + 1}`,
    text: `گویهٔ شمارهٔ ${i + 1}`,
    scale: primaryScaleOf.get(`q${i + 1}`),
  })),
  scales: meta.scales.map((plan) => ({
    key: plan.key,
    title: plan.title,
    description: "یکی از شاخص‌های اصلی این مقیاس.",
    items: plan.itemIds.map((id) => ({ id })),
    results: demoBands(plan.itemIds.length * 3),
  })),
  source: {
    citation: "Conners, C. K. (1997). Conners' Rating Scales–Revised. Multi-Health Systems. (DEMO placeholder)",
    license: "BLOCKED_REFERENCE_REQUIRED — مجوز دیجیتال اخذ نشده است",
    persianNote: "نسخه نمایشی؛ متن فارسی معتبر، کلید رسمی و هنجار پس از تأمین منابع درج می‌شود.",
  },
  restricted: true,
  normMetric: "T",
};

export default connersTeacher;
