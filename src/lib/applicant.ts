/**
 * منطق مشترک فرم ارزیابی متقاضی همکاری.
 *
 * این فایل کاملاً خالص است و نه به دیتابیس و نه به سرور وابسته نیست؛ هم در
 * کامپوننت‌های کلاینت (پیش‌نمایش زنده‌ی امتیاز) و هم در اکشن‌های سرور و
 * تست‌ها استفاده می‌شود. هیچ داده‌ی محرمانه‌ای در پاسخ‌های عمومی قرار نمی‌گیرد.
 */

export const LIKERT_LABELS = [
  { value: 1, label: "کاملاً مخالفم" },
  { value: 2, label: "مخالفم" },
  { value: 3, label: "نظری ندارم" },
  { value: 4, label: "موافقم" },
  { value: 5, label: "کاملاً موافقم" },
] as const;

export type BehavioralItem = { n: number; text: string };

/** ۲۰ سؤال بخش اول؛ مقدار هر پاسخ ۱ تا ۵ است */
export const BEHAVIORAL_ITEMS: BehavioralItem[] = [
  { n: 1, text: "حتی زمانی که کسی بر کارم نظارت نمی‌کند، طبق برنامه عمل می‌کنم." },
  { n: 2, text: "معمولاً انجام کارها را تا نزدیک شدن به مهلت نهایی عقب می‌اندازم." },
  { n: 3, text: "پیش از تحویل کار، آن را مجدداً بررسی می‌کنم." },
  { n: 4, text: "گاهی کارهای کوچک و کم‌اهمیت را فراموش می‌کنم." },
  { n: 5, text: "برای فعالیت‌های روزانه خود برنامه مشخصی دارم." },
  { n: 6, text: "اگر کاری دشوار باشد، معمولاً آن را به زمان دیگری موکول می‌کنم." },
  { n: 7, text: "اشتباهات کاری خود را حتی اگر کسی متوجه نشده باشد، گزارش می‌کنم." },
  { n: 8, text: "گاهی برای جلوگیری از ایجاد مشکل، ترجیح می‌دهم اشتباه کوچکم را مطرح نکنم." },
  { n: 9, text: "اطلاعات محرمانه دیگران را حتی پس از پایان همکاری حفظ می‌کنم." },
  { n: 10, text: "وقتی پاسخی دریافت نمی‌کنم، پیگیری مجدد را وظیفه خود می‌دانم." },
  { n: 11, text: "انجام کارهای تکراری به‌سرعت باعث افت کیفیت عملکردم می‌شود." },
  { n: 12, text: "برای یادگیری نرم‌افزارهای جدید معمولاً خودم جست‌وجو می‌کنم." },
  { n: 13, text: "برای انجام کارهای جدید ترجیح می‌دهم همه مراحل به من گفته شود." },
  { n: 14, text: "هنگام مواجهه با مشتری عصبانی می‌توانم آرامش خود را حفظ کنم." },
  { n: 15, text: "انتقاد از عملکردم معمولاً باعث می‌شود انگیزه‌ام را از دست بدهم." },
  { n: 16, text: "از گفت‌وگو با افراد ناآشنا احساس راحتی می‌کنم." },
  { n: 17, text: "می‌توانم موضوعات پیچیده را با زبان ساده توضیح دهم." },
  { n: 18, text: "وقتی چند مسئولیت هم‌زمان دارم، آن‌ها را اولویت‌بندی می‌کنم." },
  { n: 19, text: "در شرایط دورکاری گاهی مسائل شخصی باعث عقب افتادن وظایفم می‌شوند." },
  { n: 20, text: "اگر نتوانم کاری را به‌موقع انجام دهم، پیش از پایان مهلت اطلاع می‌دهم." },
];

export type SituationalItem = { n: number; text: string };

/** ۸ موقعیت شغلی ۲۱ تا ۲۸ (پاسخ تشریحی) */
export const SITUATIONAL_ITEMS: SituationalItem[] = [
  { n: 21, text: "ساعت کاری شما تمام شده است، اما متوجه می‌شوید در ثبت اطلاعات یکی از کاربران اشتباه کرده‌اید. چه می‌کنید؟" },
  { n: 22, text: "کاربری سه بار تماس گرفته و با عصبانیت از خدمات مجموعه انتقاد می‌کند. چگونه پاسخ می‌دهید؟" },
  { n: 23, text: "مدیر مجموعه برای چهار ساعت در دسترس نیست و هم‌زمان چند کاربر درخواست رسیدگی فوری دارند. چه می‌کنید؟" },
  {
    n: 24,
    text: "یکی از دوستانتان از شما اطلاعات تماس شرکت‌کنندگان یک دوره آموزشی را درخواست می‌کند. واکنش شما چیست؟",
  },
  { n: 25, text: "وظیفه‌ای به شما سپرده شده که نحوه انجام آن را بلد نیستید. چه مراحلی را طی می‌کنید؟" },
  {
    n: 26,
    text: "کاربری اعلام می‌کند هزینه دوره را پرداخت کرده، اما پرداخت در سیستم ثبت نشده است. چگونه موضوع را پیگیری می‌کنید؟",
  },
  { n: 27, text: "درباره یکی از اشتباهات مهم خود در محیط کار یا تحصیل و نحوه مدیریت آن توضیح دهید." },
  { n: 28, text: "نمونه‌ای واقعی از کاری را شرح دهید که بدون نظارت دیگران به پایان رسانده‌اید." },
];

export type SkillItem = { key: string; label: string };

/** ۷ مهارت عملی سؤال ۲۹؛ هر کدام ۱ تا ۵ */
export const SKILL_ITEMS: SkillItem[] = [
  { key: "word", label: "Word" },
  { key: "excel", label: "Excel" },
  { key: "messaging", label: "مدیریت پیام‌رسان‌ها" },
  { key: "adminPanel", label: "کار با پنل مدیریت سایت" },
  { key: "aiTools", label: "ابزارهای هوش مصنوعی" },
  { key: "webSearch", label: "جست‌وجوی اینترنتی" },
  { key: "persianTyping", label: "تایپ فارسی" },
];

/** سطوح تحصیلات؛ به‌صورت انتخابی در فرم نمایش داده می‌شود */
export const EDUCATION_LEVELS = ["زیر دیپلم", "دیپلم", "کاردانی", "کارشناسی", "کارشناسی ارشد", "دکتری"] as const;
export type EducationLevel = (typeof EDUCATION_LEVELS)[number];

/** زبان‌های قابل انتخاب برای مهارت زبانی */
export const LANGUAGE_OPTIONS = ["انگلیسی", "عربی", "فرانسه", "آلمانی", "ترکی استانبولی", "سایر"] as const;

/** سطح تسلط زبان */
export const LANGUAGE_LEVELS = ["مبتدی", "متوسط", "پیشرفته", "مسلط"] as const;

export function isEducationLevel(value: string): value is EducationLevel {
  return (EDUCATION_LEVELS as readonly string[]).includes(value);
}

export function isLanguageOption(value: string): boolean {
  return (LANGUAGE_OPTIONS as readonly string[]).includes(value);
}

export function isLanguageLevel(value: string): boolean {
  return (LANGUAGE_LEVELS as readonly string[]).includes(value);
}

export type ConditionItem = { n: number; text: string };

/** شرایط همکاری ۳۳ تا ۳۸ */
export const CONDITION_ITEMS: ConditionItem[] = [
  { n: 33, text: "آیا در حال حاضر شغل دیگری دارید؟" },
  { n: 34, text: "آیا فضای مناسب و آرام برای پاسخگویی تلفنی در منزل دارید؟" },
  { n: 35, text: "در صورت قطع اینترنت، چه راهکار جایگزینی دارید؟" },
  { n: 36, text: "میزان حقوق مورد انتظار شما چقدر است؟" },
  { n: 37, text: "از چه تاریخی امکان شروع همکاری دارید؟" },
  { n: 38, text: "آیا امکان شرکت در دوره آزمایشی هفت‌روزه با دستمزد را دارید؟" },
];

/** سؤالاتی که نمره‌گذاری معکوس دارند (۱↔۵) */
export const REVERSE_ITEMS = new Set([2, 4, 6, 8, 11, 13, 15, 19]);

export type DimensionKey =
  | "responsibility"
  | "honesty"
  | "communication"
  | "persistence"
  | "learning"
  | "emotionalStability"
  | "computerSkill";

export type Dimension = {
  key: DimensionKey;
  label: string;
  weight: number;
  /** شماره سؤالات کلید ارزیابی */
  questions: number[];
};

/**
 * هفت ویژگی و وزن آن‌ها. جمع وزن‌ها دقیقاً ۱۰۰ است؛ بنابراین امتیاز نهایی
 * از رابطه‌ی «مجموع (نمره × وزن) ÷ ۵» به دست می‌آید و بازه‌ی ۰ تا ۱۰۰ دارد.
 */
export const DIMENSIONS: Dimension[] = [
  { key: "responsibility", label: "وظیفه‌شناسی و خودانضباطی", weight: 35, questions: [1, 2, 3, 4, 5, 6, 18, 19, 20] },
  { key: "honesty", label: "صداقت و امانت‌داری", weight: 20, questions: [7, 8, 9, 21, 24, 27] },
  { key: "communication", label: "فن بیان و روابط عمومی", weight: 15, questions: [16, 17, 22, 30, 31] },
  { key: "persistence", label: "پیگیری و پشتکار", weight: 10, questions: [10, 11, 26, 28] },
  { key: "learning", label: "یادگیری‌پذیری", weight: 10, questions: [12, 13, 25] },
  { key: "emotionalStability", label: "ثبات هیجانی", weight: 5, questions: [14, 15, 22, 23] },
  { key: "computerSkill", label: "مهارت اجرایی و کامپیوتری", weight: 5, questions: [29, 32] },
];

export type DimensionScores = Record<DimensionKey, number>;

export const SCORE_MIN = 0;
export const SCORE_MAX = 5;

/** آیا نمره‌ی یک ویژگی معتبر است؟ فقط عدد صحیح ۰ تا ۵. */
export function isValidDimensionScore(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= SCORE_MIN && value <= SCORE_MAX;
}

/** بررسی کامل هفت نمره؛ در صورت خطا پیام فارسی برمی‌گرداند. */
export function validateDimensionScores(scores: Partial<Record<DimensionKey, unknown>>): string | null {
  for (const d of DIMENSIONS) {
    if (!isValidDimensionScore(scores[d.key])) {
      return `نمره‌ی «${d.label}» باید عددی صحیح بین ۰ تا ۵ باشد.`;
    }
  }
  return null;
}

/** امتیاز نهایی ۰ تا ۱۰۰ از روی هفت نمره (بدون گرد کردن اعشاری). */
export function computeFinalScore(scores: DimensionScores): number {
  let weighted = 0;
  for (const d of DIMENSIONS) {
    weighted += scores[d.key] * d.weight;
  }
  return Math.round(weighted / 5);
}

export type PriorityKey = "HIGH" | "MEDIUM" | "LOW" | "VERY_LOW";

export const PRIORITY: Record<PriorityKey, { label: string; style: string; hint: string }> = {
  HIGH: { label: "اولویت بالا", style: "bg-emerald-50 text-emerald-700", hint: "برای مصاحبه‌ی حضوری/تلفنی دعوت شود." },
  MEDIUM: { label: "اولویت متوسط", style: "bg-sky-50 text-sky-700", hint: "در صورت ظرفیت، بررسی تکمیلی انجام شود." },
  LOW: { label: "اولویت پایین", style: "bg-amber-50 text-amber-700", hint: "فقط در صورت نیاز به نیروی جایگزین بررسی شود." },
  VERY_LOW: { label: "اولویت بسیار پایین", style: "bg-rose-50 text-rose-700", hint: "برای این موقعیت پیشنهاد نمی‌شود." },
};

/** برچسب اولویت بر اساس امتیاز نهایی. */
export function priorityFor(finalScore: number): PriorityKey {
  if (finalScore >= 80) return "HIGH";
  if (finalScore >= 65) return "MEDIUM";
  if (finalScore >= 50) return "LOW";
  return "VERY_LOW";
}

export type ApplicationStatus = "NEW" | "REVIEWED" | "SHORTLISTED" | "REJECTED";

export const APPLICATION_STATUS: Record<ApplicationStatus, { label: string; style: string }> = {
  NEW: { label: "جدید", style: "bg-brand-50 text-brand-700" },
  REVIEWED: { label: "بررسی‌شده", style: "bg-slate-100 text-slate-600" },
  SHORTLISTED: { label: "لیست کوتاه", style: "bg-emerald-50 text-emerald-700" },
  REJECTED: { label: "ردشده", style: "bg-rose-50 text-rose-700" },
};

/** مقدار تعدیل‌شده‌ی سؤال‌های معکوس؛ برای نمایش کمک‌نمره در پنل ادمین. */
export function adjustedLikert(question: number, value: number): number {
  return REVERSE_ITEMS.has(question) ? 6 - value : value;
}

/** پاسخ‌های لیکرت با مقدار تعدیل‌شده (فقط سؤالات ۱ تا ۲۰). */
export function adjustedLikertMap(behavioral: Record<string, number>): Record<number, number> {
  const out: Record<number, number> = {};
  for (const item of BEHAVIORAL_ITEMS) {
    const raw = behavioral[String(item.n)];
    if (typeof raw === "number" && raw >= 1 && raw <= 5) out[item.n] = adjustedLikert(item.n, raw);
  }
  return out;
}

/** میانگین پاسخ‌های عددی مرتبط با یک ویژگی (اگر هیچ پاسخ عددی نباشد null). */
export function dimensionAnswerAverage(dimension: Dimension, behavioral: Record<string, number>, skills: Record<string, number>): number | null {
  const adjusted = adjustedLikertMap(behavioral);
  const values: number[] = [];
  for (const q of dimension.questions) {
    if (q <= 20) {
      const v = adjusted[q];
      if (typeof v === "number") values.push(v);
    }
  }
  // ویژگی «مهارت اجرایی» به‌جای لیکرت از میانگین هفت مهارت سؤال ۲۹ استفاده می‌کند
  if (dimension.key === "computerSkill") {
    for (const s of SKILL_ITEMS) {
      const v = skills[s.key];
      if (typeof v === "number" && v >= 1 && v <= 5) values.push(v);
    }
  }
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** مدت مجاز فایل صوتی سؤال ۳۱ */
export const AUDIO_MIN_SECONDS = 60;
export const AUDIO_MAX_SECONDS = 90;
/** ارفاق کوچک برای خطای اندازه‌گیری مرورگر/کاربر */
export const AUDIO_ACCEPT_MIN_SECONDS = 55;
export const AUDIO_ACCEPT_MAX_SECONDS = 95;
export const AUDIO_MAX_MB = 5;

export type AudioFormat = { mime: string; ext: string };

function ascii(buf: Uint8Array, start: number, end: number) {
  let out = "";
  for (let i = start; i < end; i++) out += String.fromCharCode(buf[i] ?? 0);
  return out;
}

/**
 * شناسایی فرمت صوتی از روی امضای فایل. به پسوند یا نوع اعلام‌شده‌ی مرورگر
 * اعتماد نمی‌کنیم. خالص است تا در سرور و تست قابل استفاده باشد.
 */
export function sniffAudio(buf: Uint8Array): AudioFormat | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return { mime: "audio/webm", ext: "webm" };
  if (ascii(buf, 0, 4) === "OggS") return { mime: "audio/ogg", ext: "ogg" };
  if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 12) === "WAVE") return { mime: "audio/wav", ext: "wav" };
  if (ascii(buf, 4, 8) === "ftyp") return { mime: "audio/mp4", ext: "m4a" };
  if (ascii(buf, 0, 3) === "ID3") return { mime: "audio/mpeg", ext: "mp3" };
  if (buf[0] === 0xff && ((buf[1] ?? 0) & 0xe0) === 0xe0) return { mime: "audio/mpeg", ext: "mp3" };
  return null;
}

/** خواندن امن یک ستون JSON که باید شیء باشد. */
export function parseJsonObject(raw: string | null | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/** خواندن امن ستون JSON عددی (پاسخ‌های لیکرت و مهارت‌ها). */
export function parseJsonNumbers(raw: string | null | undefined): Record<string, number> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/** نمایش مدت به فرم «۱:۰۵» */
export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
