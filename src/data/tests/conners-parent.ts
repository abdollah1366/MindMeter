import type { AnswerOption, PsychTest, ResultRange } from "@/lib/types";
import { CONNERS_META } from "@/lib/conners/types";

/**
 * کانرز والدین — فرم کوتاه (۲۶ گویه).
 * ساختار و کلید چهارشاخصی مطابق فرم ارائه‌شده توسط مالک سایت پیاده‌سازی شده است.
 * متن گویه‌ها هنگام اجرا از فایل دارای مجوز روی سرور (licensed-tests/conners-parent-items.json)
 * خوانده می‌شود؛ تا زمان قرارگرفتن آن فایل، آزمون فعال نمی‌شود.
 */

const OPTIONS: AnswerOption[] = [
  { label: "اصلاً درست نیست (هرگز)", value: 0 },
  { label: "فقط کمی درست است (گاهگاهی)", value: 1 },
  { label: "نسبتاً درست است (اغلب اوقات)", value: 2 },
  { label: "کاملاً درست است (خیلی زیاد / همیشه)", value: 3 },
];

function demoBands(maxRaw: number): ResultRange[] {
  const labels: [string, string][] = [
    ["محدوده پایین", "بر اساس نمره خام این شاخص"],
    ["محدوده متوسط", "بر اساس نمره خام این شاخص"],
    ["بالاتر از متوسط", "بر اساس نمره خام این شاخص"],
    ["افزایش‌یافته", "بر اساس نمره خام این شاخص"],
    ["بسیار افزایش‌یافته", "بر اساس نمره خام این شاخص"],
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
    "لطفاً هر عبارت را بر اساس رفتار فرزندتان در طول یک ماه گذشته درجه‌بندی کنید. برای هر عبارت از خود بپرسید طی یک ماه گذشته این مشکل در چه حدی وجود داشته است و گزینه مناسب را علامت بزنید. لطفاً به تمام عبارت‌ها پاسخ دهید و هیچ سؤالی را بدون پاسخ نگذارید.",
  category: "children",
  alsoIn: ["mental-health", "adhd"],
  audience: "والدین کودکان ۶ تا ۱۸ سال",
  estimatedMinutes: 10,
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
    citation: "Conners, C. K. (1997). Conners' Rating Scales–Revised. Multi-Health Systems.",
    license: "مجوز انتشار دیجیتال: ثبت توسط مالک سایت در پنل مدیریت",
    persianNote: "متن گویه‌ها از فایل دارای مجوز روی سرور بارگذاری می‌شود.",
  },
  restricted: true,
  normMetric: "T",
};

export default connersParent;
