import type { AnswerOption, PsychTest, ResultRange } from "@/lib/types";
import { CONNERS_META } from "@/lib/conners/types";

/**
 * مقیاس درجه‌بندی کانرز — فرم معلم (CTRS) بلند ۳۸ گویه‌ای.
 * ساختار و کلید سه‌حیطه‌ای + نمره کل مطابق دفترچه ارائه‌شده توسط مالک سایت
 * (ترجمه فارسی شهیم، یوسفی و شهائیان، ۱۳۸۶) پیاده‌سازی شده است.
 * متن گویه‌ها هنگام اجرا از فایل دارای مجوز روی سرور
 * (licensed-tests/conners-items/conners-teacher-items.json) خوانده می‌شود.
 */

const OPTIONS: AnswerOption[] = [
  { label: "به هیچ وجه", value: 0 },
  { label: "کم", value: 1 },
  { label: "متوسط", value: 2 },
  { label: "زیاد", value: 3 },
];

function demoBands(maxRaw: number): ResultRange[] {
  const labels: [string, string][] = [
    ["محدوده پایین", "بر اساس نمره خام این حیطه"],
    ["محدوده متوسط", "بر اساس نمره خام این حیطه"],
    ["بالاتر از متوسط", "بر اساس نمره خام این حیطه"],
    ["افزایش‌یافته", "بر اساس نمره خام این حیطه"],
    ["بسیار افزایش‌یافته", "بر اساس نمره خام این حیطه"],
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
  code: "CTRS",
  title: "مقیاس درجه‌بندی کانرز — فرم معلم",
  englishTitle: "Conners' Teacher Rating Scale (CTRS)",
  shortDescription: "سنجش مشکلات رفتاری کودک در مدرسه از نگاه معلم در ۳۸ گویه و سه حیطه رفتار در کلاس، مشارکت گروهی و نگرش به مراجع قدرت.",
  about:
    "مقیاس درجه‌بندی کانرز — فرم معلم (CTRS) رفتار کودک را در کلاس و مدرسه از دیدگاه معلم درجه‌بندی می‌کند و سه حیطه رفتار در کلاس، مشارکت گروهی و نگرش به مراجع قدرت را به‌همراه نمره کل گزارش می‌دهد. این مقیاس ابزار غربالگری است و به‌تنهایی مبنای تشخیص قرار نمی‌گیرد. برای این فرم نقطه برش معتبری در دسترس نیست و نمرات خام هر حیطه و کل گزارش می‌شوند. جامعه هنجاریابی نسخه فارسی (شهیم و همکاران، ۱۳۸۶) دانش‌آموزان ۶ تا ۱۱ سال دبستان‌های شیراز بوده است.",
  instructions:
    "لطفاً بر اساس رفتار کودک در چند ماه گذشته، برای هر گویه مشخص کنید کودک آن رفتار را تا چه میزان از خود نشان می‌دهد. برای هر کودک یک برگه جداگانه تکمیل کنید و هیچ گویه‌ای را خالی نگذارید.",
  category: "children",
  alsoIn: ["mental-health", "adhd"],
  audience: "معلمان دانش‌آموزان ۶ تا ۱۱ سال",
  estimatedMinutes: 15,
  options: OPTIONS,
  questions: Array.from({ length: 38 }, (_, i) => ({
    id: `q${i + 1}`,
    text: `گویهٔ شمارهٔ ${i + 1}`,
    scale: primaryScaleOf.get(`q${i + 1}`),
  })),
  scales: meta.scales.map((plan) => ({
    key: plan.key,
    title: plan.title,
    description: "یکی از حیطه‌های اصلی این مقیاس.",
    items: plan.itemIds.map((id) => ({ id })),
    results: demoBands(plan.itemIds.length * 3),
  })),
  source: {
    citation: "Conners, C. K. (1969). A teacher rating scale for use in drug studies with children. American Journal of Psychiatry, 126(6), 884–888. نسخه فارسی: شهیم، یوسفی و شهائیان (۱۳۸۶).",
    license: "مجوز انتشار دیجیتال: ثبت توسط مالک سایت در پنل مدیریت",
    persianNote: "متن گویه‌ها از فایل دارای مجوز روی سرور بارگذاری می‌شود.",
  },
  restricted: true,
  normMetric: "T",
};

export default connersTeacher;
