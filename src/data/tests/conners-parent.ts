import type { AnswerOption, PsychTest, ResultRange } from "@/lib/types";
import { CONNERS_META } from "@/lib/conners/types";

/**
 * ⚠️ تعریف نمایشی کانرز والدین (CPRS-R:S) — DEMO_ONLY.
 * گویه‌ها، نگاشت شاخص‌ها و باندها ساختگی و صرفاً برای توسعه‌ی زیرساخت‌اند؛
 * متن واقعی، کلید رسمی و هنجار پس از تأمین راهنمای MHS و مجوز دیجیتال جایگزین می‌شوند.
 * آزمون restricted و در کاتالوگ‌ها نمایش داده نمی‌شود و در وضعیت BLOCKED_REFERENCE_REQUIRED است.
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

const meta = CONNERS_META["conners-parent"];
const primaryScaleOf = new Map<string, string>();
for (const plan of meta.scales) for (const id of plan.itemIds) if (!primaryScaleOf.has(id)) primaryScaleOf.set(id, plan.key);

const connersParent: PsychTest = {
  slug: "conners-parent",
  code: "CPRS-R:S",
  title: "مقیاس کانرز والدین — فرم کوتاه",
  englishTitle: "Conners' Parent Rating Scale – Revised: Short Form",
  shortDescription: "فرم کوتاه کانرز والدین برای ارزیابی نشانه‌های نقص توجه و بیش‌فعالی کودکان و نوجوانان.",
  about:
    "مقیاس کانرز والدین (فرم کوتاه بازنگری‌شده) رفتار کودک را از دیدگاه والد یا سرپرست در چهار شاخص رفتار مقابله‌ای، مشکلات شناختی/نقص توجه، بیش‌فعالی و شاخص ADHD کانرز ارزیابی می‌کند. این فرم ابزار غربالگری و کمک‌تشخیصی است و جایگزین مصاحبه و قضاوت بالینی نیست.",
  instructions:
    "لطفاً بر اساس مشاهده‌ی رفتار کودک به هر گویه پاسخ دهید. پاسخ درست یا غلطی وجود ندارد؛ اولین برداشت خود را ثبت کنید.",
  category: "children",
  alsoIn: ["mental-health", "adhd"],
  audience: "والدین کودکان ۳ تا ۱۷ سال",
  estimatedMinutes: 10,
  options: OPTIONS,
  questions: Array.from({ length: 27 }, (_, i) => ({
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

export default connersParent;
