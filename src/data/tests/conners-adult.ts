import type { AnswerOption, PsychTest, ResultRange } from "@/lib/types";
import { CONNERS_META } from "@/lib/conners/types";

/**
 * کانرز بزرگسالان — نسخه غربالگری خودگزارشی (CAARS-S:SV، ۳۰ گویه).
 * ساختار، گزینه‌ها و کلید چهارشاخصی مطابق مشخصات فنی پیاده‌سازی شده است.
 * متن گویه‌ها هنگام اجرا از فایل دارای مجوز روی سرور (licensed-tests/caars-sv-items.json)
 * خوانده می‌شود؛ تا زمان قرارگرفتن آن فایل، آزمون فعال نمی‌شود.
 */

const OPTIONS: AnswerOption[] = [
  { label: "هرگز (اصلاً)", value: 0 },
  { label: "کمی (هر از چندگاهی)", value: 1 },
  { label: "تقریباً بیشتر اوقات (اغلب اوقات)", value: 2 },
  { label: "خیلی زیاد (همیشه)", value: 3 },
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

const meta = CONNERS_META["conners-adult"];
const primaryScaleOf = new Map<string, string>();
for (const plan of meta.scales) {
  if (plan.key === "adhd_total_symptoms") continue;
  for (const id of plan.itemIds) if (!primaryScaleOf.has(id)) primaryScaleOf.set(id, plan.key);
}

const connersAdult: PsychTest = {
  slug: "conners-adult",
  code: "CAARS-S:SV",
  title: "تست بیش‌فعالی و نقص توجه بزرگسالان",
  englishTitle: "Conners Adult ADHD Rating Scales – Self-Report: Screening Version",
  shortDescription: "ارزیابی نشانه‌های نقص توجه، بیش‌فعالی و تکانشگری بزرگسالان با پرسشنامه ۳۰ سؤالی کانرز و گزارش تخصصی چهار شاخص.",
  about:
    "اختلال نقص توجه/بیش‌فعالی در بزرگسالان با نشانه‌هایی مانند حواس‌پرتی و فراموشکاری، بی‌قراری و تکانشگری و دشواری در سازمان‌دهی تکالیف همراه است و می‌تواند بر عملکرد شغلی، تحصیلی و اجتماعی اثر بگذارد. پرسشنامه کانرز بزرگسالان (نسخه غربالگری خودگزارشی) این نشانه‌ها را در چهار شاخص کمبود توجه، بیش‌فعالی و تکانشگری، شاخص ADHD و نشانگان کلی ADHD می‌سنجد و نمره‌گذاری آن به‌صورت خودکار در سرور انجام می‌شود. نتیجه این آزمون ابزار غربالگری است و جایگزین مصاحبه و قضاوت بالینی نیست.",
  instructions:
    "هر عبارت را با دقت بخوانید و مشخص کنید چقدر در مورد شما صدق می‌کند. پاسخ درست یا غلطی وجود ندارد؛ گزینه‌ای را انتخاب کنید که وضعیت فعلی شما را بهتر توصیف می‌کند و برای هر عبارت بیش از حد وقت صرف نکنید.",
  category: "adults",
  alsoIn: ["mental-health", "adhd"],
  audience: "بزرگسالان ۱۸ سال به بالا",
  estimatedMinutes: 12,
  options: OPTIONS,
  questions: Array.from({ length: 30 }, (_, i) => ({
    id: `q${i + 1}`,
    text: `گویهٔ شمارهٔ ${i + 1}`,
    scale: primaryScaleOf.get(`q${i + 1}`),
  })),
  scales: meta.scales.map((plan) => ({
    key: plan.key,
    title: plan.title,
    description:
      plan.key === "adhd_total_symptoms"
        ? "ترکیب نشانه‌های کمبود توجه و بیش‌فعالی/تکانشگری (مجموع دو شاخص اول)."
        : "یکی از شاخص‌های اصلی مقیاس کانرز بزرگسالان.",
    items: plan.itemIds.map((id) => ({ id })),
    results: demoBands(plan.itemIds.length * 3),
  })),
  source: {
    citation: "مقدسین، مریم و دیباج‌نیا، پروین (۱۳۹۹). اعتباریابی و رواسازی مقیاس خودگزارشی ADHD بزرگسالان کانرز در جمعیت ایرانی. DOI: 10.22070/cpap.2020.2931",
    license: "مجوز انتشار دیجیتال: ثبت توسط مالک سایت در پنل مدیریت",
    persianNote: "متن گویه‌ها و جداول هنجار از فایل دارای مجوز روی سرور بارگذاری می‌شود.",
  },
  restricted: true,
  normMetric: "T",
};

export default connersAdult;
