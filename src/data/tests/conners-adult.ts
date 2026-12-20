import type { AnswerOption, PsychTest, ResultRange } from "@/lib/types";
import { CONNERS_META } from "@/lib/conners/types";

/**
 * ⚠️ تعریف نمایشی کانرز بزرگسالان — فرم کوتاه خودگزارشی (CAARS-S:S) — DEMO_ONLY.
 * شاخص‌های نسخه‌ی بلند و غربالگری به این فرم اضافه نشده‌اند؛ نگاشت زیر نمایشی
 * و ساختگی است و پس از تأمین راهنمای رسمی MHS و مجوز دیجیتال جایگزین می‌شود.
 * توجه: فرم کوتاه ۲۶ گویه‌ای با فرم غربالگری ۳۰ گویه‌ای (CAARS-S:SV) متفاوت است.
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

const meta = CONNERS_META["conners-adult"];
const primaryScaleOf = new Map<string, string>();
for (const plan of meta.scales) for (const id of plan.itemIds) if (!primaryScaleOf.has(id)) primaryScaleOf.set(id, plan.key);

const connersAdult: PsychTest = {
  slug: "conners-adult",
  code: "CAARS-S:S",
  title: "مقیاس کانرز بزرگسالان — خودگزارشی کوتاه",
  englishTitle: "Conners' Adult ADHD Rating Scales – Self-Report: Short Version",
  shortDescription: "فرم کوتاه خودگزارشی کانرز بزرگسالان برای ارزیابی نشانه‌های نقص توجه و بیش‌فعالی در بزرگسالان.",
  about:
    "مقیاس کانرز بزرگسالان (خودگزارشی کوتاه) نشانه‌های نقص توجه/حافظه، بیش‌فعالی/بی‌قراری، تکانشگری/ناپایداری هیجانی و مشکلات خودپنداره را به‌همراه شاخص ADHD ارزیابی می‌کند. این فرم ابزار غربالگری و کمک‌تشخیصی است و جایگزین مصاحبه و قضاوت بالینی نیست.",
  instructions:
    "لطفاً وضعیت خود را صادقانه ارزیابی کنید. پاسخ درست یا غلطی وجود ندارد؛ اولین برداشت خود را ثبت کنید.",
  category: "mental-health",
  audience: "بزرگسالان ۱۸ سال به بالا",
  estimatedMinutes: 5,
  options: OPTIONS,
  questions: Array.from({ length: 26 }, (_, i) => ({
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
    citation: "Conners, C. K., Erhardt, D., & Sparrow, E. (1999). Conners' Adult ADHD Rating Scales. Multi-Health Systems. (DEMO placeholder)",
    license: "BLOCKED_REFERENCE_REQUIRED — مجوز دیجیتال اخذ نشده است",
    persianNote: "نسخه نمایشی؛ متن فارسی معتبر، کلید رسمی و هنجار پس از تأمین منابع درج می‌شود.",
  },
  restricted: true,
  normMetric: "T",
};

export default connersAdult;
