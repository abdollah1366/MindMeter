/**
 * تعریف فرم ۳۸ سؤالی پشتیبانی (فرم قدیمی همکاری) در قالب موتور نسخه‌پذیر جدید.
 * متن سؤالات و ساختار امتیازدهی معکوس از lib/applicant.ts گرفته می‌شود تا
 * رکوردهای قدیمی و جدید کاملاً سازگار بمانند.
 */
import {
  BEHAVIORAL_ITEMS,
  REVERSE_ITEMS,
  SITUATIONAL_ITEMS,
  SKILL_ITEMS,
} from "../../applicant";
import {
  DEFAULT_AI_CONSENT,
  DEFAULT_APPLICATION_CONSENT,
  DEFAULT_AUDIO_CONSENT,
  DEFAULT_SCORE_BANDS,
  DEFAULT_TALENT_POOL_CONSENT,
  type AiCriterion,
  type CareerFormDefinition,
  type CareerQuestionDef,
  type ScoringConfig,
} from "../types";

/**
 * نگاشت ۲۰ سؤال رفتاری به هفت مؤلفه‌ی رفتاری خواسته‌شده.
 * مجموع وزن این هفت مؤلفه ۲۵٪ از امتیاز کل را می‌سازد.
 */
export const BEHAVIORAL_DIMENSION: Record<number, string> = {
  1: "responsibility", 2: "responsibility", 3: "responsibility", 4: "responsibility", 5: "responsibility",
  6: "persistence", 10: "persistence", 11: "persistence",
  7: "honesty", 8: "honesty", 9: "honesty",
  12: "learning", 13: "learning",
  14: "emotion", 15: "emotion",
  16: "communication", 17: "communication",
  18: "time", 19: "time", 20: "time",
};

/** هفت مؤلفه‌ی رفتاری و سؤالات هرکدام (برای گزارش تفصیلی مدیر) */
export const BEHAVIORAL_FACETS: { key: string; label: string; items: number[] }[] = [
  { key: "responsibility", label: "مسئولیت‌پذیری و نظم", items: [1, 2, 3, 4, 5] },
  { key: "persistence", label: "پیگیری و پشتکار", items: [6, 10, 11] },
  { key: "honesty", label: "صداقت و رازداری", items: [7, 8, 9] },
  { key: "learning", label: "یادگیری و خودگردانی", items: [12, 13] },
  { key: "emotion", label: "تنظیم هیجان و بازخوردپذیری", items: [14, 15] },
  { key: "communication", label: "ارتباط", items: [16, 17] },
  { key: "time", label: "مدیریت زمان و دورکاری", items: [18, 19, 20] },
];

export const OPEN_CRITERIA = {
  responsibility: [
    { key: "problem_awareness", label: "شناخت دقیق مسئله و پیامد آن", keywords: ["اشتباه", "پیامد", "مسئولیت", "اصلاح", "اطلاع"] },
    { key: "ownership", label: "پذیرش مسئولیت و اقدام اصلاحی", keywords: ["مسئولیت", "اصلاح", "جبران", "پذیرفتن", "اقدام"] },
    { key: "honesty", label: "صداقت و شفافیت", keywords: ["صادق", "شفاف", "گزارش", "اعلام", "پذیرفتم"] },
  ],
  angryUser: [
    { key: "calmness", label: "حفظ آرامش و برخورد محترمانه", keywords: ["آرام", "احترام", "همدلی", "گوش", "عذرخواهی"] },
    { key: "listening", label: "شنیدن فعال و درک اعتراض", keywords: ["گوش", "توضیح", "درک", "سؤال", "خلاصه"] },
    { key: "solution", label: "ارائه‌ی راه‌حل مشخص و پیگیری", keywords: ["راه‌حل", "بررسی", "پیگیری", "اقدام", "زمان"] },
  ],
  multitask: [
    { key: "prioritization", label: "اولویت‌بندی بر اساس فوریت", keywords: ["اولویت", "فوری", "مهم", "زمان‌بندی", "صف"] },
    { key: "communication", label: "اطلاع‌رسانی و مدیریت انتظار", keywords: ["اطلاع", "پاسخ", "پیام", "هماهنگ", "مدیر"] },
    { key: "execution", label: "اجرای منظم و ثبت کارها", keywords: ["یادداشت", "ثبت", "فهرست", "انجام", "بررسی"] },
  ],
  confidentiality: [
    { key: "boundary", label: "حفظ مرز حریم خصوصی", keywords: ["محرمانه", "اجازه", "بدون اجازه", "حریم", "خصوصی"] },
    { key: "refusal", label: "رد محترمانه و شفاف", keywords: ["نمی‌توانم", "قانون", "سیاست", "رد", "توضیح"] },
    { key: "escalation", label: "ارجاع درست به مدیر", keywords: ["مدیر", "مسئول", "ارجاع", "اطلاع"] },
  ],
  learning: [
    { key: "steps", label: "گام‌های مشخص یادگیری", keywords: ["جست‌وجو", "مستندات", "آموزش", "پرسیدن", "تمرین"] },
    { key: "resources", label: "استفاده از منابع و افراد مناسب", keywords: ["همکار", "مدیر", "منبع", "نمونه", "پرسش"] },
    { key: "verification", label: "بررسی و اطمینان از صحت نتیجه", keywords: ["آزمایش", "بررسی", "بازبینی", "تأیید", "کنترل"] },
  ],
  payment: [
    { key: "fact_finding", label: "بررسی دقیق و مستندات", keywords: ["رسید", "تراکنش", "شماره پیگیری", "بررسی", "سطح دسترسی"] },
    { key: "process", label: "پیگیری ساختارمند", keywords: ["پیگیری", "همکار", "مالی", "پشتیبانی", "ثبت"] },
    { key: "communication", label: "پاسخ شفاف و به‌روزرسانی کاربر", keywords: ["اطلاع", "پاسخ", "توضیح", "زمان", "شفاف"] },
  ],
  mistake: [
    { key: "reflection", label: "تحلیل صادقانه‌ی اشتباه", keywords: ["اشتباه", "علت", "یاد گرفتم", "پذیرفتم", "مسئولیت"] },
    { key: "remedy", label: "اقدام جبرانی و پیشگیری از تکرار", keywords: ["جبران", "اصلاح", "پیشگیری", "چک‌لیست", "فرایند"] },
    { key: "learning", label: "درس گرفته‌شده و تغییر رفتار", keywords: ["یاد گرفتم", "از آن زمان", "دیگر", "تغییر", "آموختم"] },
  ],
  unsupervised: [
    { key: "clarity", label: "روشنی شرح کار و نتیجه", keywords: ["انجام دادم", "نتیجه", "تحویل", "پروژه", "کار"] },
    { key: "planning", label: "برنامه‌ریزی و مدیریت زمان", keywords: ["برنامه", "زمان", "مرحله", "چک‌لیست", "مهلت"] },
    { key: "followup", label: "پیگیری تا پایان کار", keywords: ["پیگیری", "تا پایان", "تکمیل", "پیگیری کردم", "بررسی"] },
  ],
} satisfies Record<string, AiCriterion[]>;

const SITUATIONAL_CRITERIA: Record<number, AiCriterion[]> = {
  21: OPEN_CRITERIA.responsibility,
  22: OPEN_CRITERIA.angryUser,
  23: OPEN_CRITERIA.multitask,
  24: OPEN_CRITERIA.confidentiality,
  25: OPEN_CRITERIA.learning,
  26: OPEN_CRITERIA.payment,
  27: OPEN_CRITERIA.mistake,
  28: OPEN_CRITERIA.unsupervised,
};

const TASK30_CRITERIA: AiCriterion[] = [
  { key: "clarity", label: "روشنی و ساختار نگارش", keywords: ["اول", "سپس", "مرحله", "نتیجه", "زیر"] },
  { key: "accuracy", label: "دقت و پاسخ به خواسته", keywords: ["کاربر", "پاسخ", "اطلاعات", "ثبت", "بررسی"] },
  { key: "tone", label: "لحن حرفه‌ای و محترمانه", keywords: ["سلام", "احترام", "ممنون", "بازخورد", "همراه"] },
];

const TASK32_CRITERIA: AiCriterion[] = [
  { key: "relevance", label: "ارتباط با نقش پشتیبانی و هماهنگی", keywords: ["پشتیبانی", "هماهنگی", "کاربر", "پیگیری", "تیم"] },
  { key: "structure", label: "سازمان‌دهی و نظم در انجام کار", keywords: ["فهرست", "جدول", "فایل", "مرتب", "بایگانی"] },
  { key: "tool_use", label: "استفاده‌ی مؤثر از ابزارها", keywords: ["اکسل", "ورد", "پنل", "فرم", "پیام‌رسان", "هوش مصنوعی"] },
];

export function buildSupportDefinition(): CareerFormDefinition {
  const behavioral: CareerQuestionDef[] = BEHAVIORAL_ITEMS.map((item) => ({
    key: `q${item.n}`,
    number: item.n,
    type: "LIKERT_5",
    text: item.text,
    required: true,
    weight: 1,
    dimensionKey: BEHAVIORAL_DIMENSION[item.n],
    reverse: REVERSE_ITEMS.has(item.n),
    scaleLabels: ["کاملاً مخالفم", "مخالفم", "نظری ندارم", "موافقم", "کاملاً موافقم"],
  }));

  const situational: CareerQuestionDef[] = SITUATIONAL_ITEMS.map((item) => ({
    key: `s${item.n}`,
    number: item.n,
    type: "TEXTAREA",
    text: item.text,
    required: true,
    weight: 1,
    dimensionKey: "situational",
    aiAnalysis: true,
    aiCriteria: SITUATIONAL_CRITERIA[item.n],
    minLength: 10,
    maxLength: 2000,
    placeholder: "پاسخ خود را واضح و با ذکر مثال یا مراحل بنویسید…",
  }));

  const conditions: CareerQuestionDef[] = [
    {
      key: "c33",
      number: 33,
      type: "TEXT",
      text: "آیا در حال حاضر شغل دیگری دارید؟ اگر بله، توضیح کوتاهی بنویسید.",
      required: true,
      maxLength: 600,
      placeholder: "مثلاً: بله، پاره‌وقت …",
    },
    {
      key: "c34",
      number: 34,
      type: "SINGLE_CHOICE",
      text: "آیا فضای مناسب و آرام برای پاسخ‌گویی تلفنی در منزل دارید؟",
      required: true,
      dimensionKey: "availability",
      weight: 1,
      options: [
        { id: "yes", label: "بله، فضای آرام و مناسب دارم.", score: 5 },
        { id: "sometimes", label: "تا حدی؛ بیشتر مواقع امکانش هست.", score: 3 },
        { id: "no", label: "خیر، فضای مناسبی ندارم.", score: 1 },
      ],
    },
    {
      key: "c35",
      number: 35,
      type: "SINGLE_CHOICE",
      text: "در صورت قطع اینترنت، چه راهکار جایگزینی دارید؟",
      required: true,
      dimensionKey: "availability",
      weight: 1,
      options: [
        { id: "mobile", label: "اینترنت همراه جایگزین دارم و سریع وصل می‌شوم.", score: 5 },
        { id: "other_line", label: "خط اینترنت جایگزین دارم.", score: 5 },
        { id: "delay", label: "موقتاً قطع می‌شود اما سریع برمی‌گردد.", score: 3 },
        { id: "none", label: "راهکار جایگزینی ندارم.", score: 0 },
      ],
    },
    {
      key: "c36",
      number: 36,
      type: "TEXT",
      text: "میزان حقوق مورد انتظار شما چقدر است؟ (این پاسخ در امتیاز خودکار اثر ندارد.)",
      required: true,
      maxLength: 300,
      placeholder: "مثلاً: توافقی / عدد پیشنهادی",
      privacyNote: "این پاسخ فقط برای بررسی شرایط همکاری استفاده می‌شود و امتیاز منفی ندارد.",
    },
    {
      key: "c37",
      number: 37,
      type: "SINGLE_CHOICE",
      text: "از چه تاریخی امکان شروع همکاری دارید؟",
      required: true,
      dimensionKey: "availability",
      weight: 1,
      options: [
        { id: "immediate", label: "بلافاصله", score: 5 },
        { id: "one_week", label: "تا یک هفته", score: 4 },
        { id: "two_weeks", label: "تا دو هفته", score: 3 },
        { id: "one_month", label: "تا یک ماه", score: 2 },
        { id: "more", label: "بیش از یک ماه", score: 1 },
      ],
    },
    {
      key: "c38",
      number: 38,
      type: "YES_NO",
      text: "آیا امکان شرکت در دوره‌ی آزمایشی هفت‌روزه با دستمزد را دارید؟",
      required: true,
      dimensionKey: "availability",
      weight: 1,
      options: [
        { id: "yes", label: "بله", score: 5 },
        { id: "no", label: "خیر", score: 0 },
      ],
    },
  ];

  return {
    key: "support",
    title: "فرم همکاری تیم پشتیبانی و امور اداری",
    description:
      "این فرم ابزار غربالگری اولیه برای همکاری در نقش‌های پشتیبانی و اداری است؛ یک آزمون روان‌شناختی معتبر یا تست شخصیت نیست. پاسخ‌های بسته به‌صورت قاعده‌محور و پاسخ‌های تشریحی با کمک تحلیل هوشمند پیشنهادی بررسی می‌شوند و تصمیم نهایی همیشه با بازبینی انسانی است.",
    estimatedMinutes: 25,
    instructions: [
      "پاسخ‌ها را صادقانه و بر اساس رفتار واقعی خود وارد کنید؛ پاسخ «درست» یا «غلط» وجود ندارد.",
      "پاسخ‌های شما به‌صورت پیش‌نویس ذخیره می‌شود و می‌توانید بعداً ادامه دهید.",
      "فایل صوتی معرفی اختیاری است و هیچ اثری در امتیاز اصلی ندارد.",
      "فقط سؤالاتی را پاسخ دهید که در فرم نمایش داده می‌شوند؛ سؤالات نامرتبط پرسیده نمی‌شود.",
    ],
    sections: [
      {
        key: "behavioral",
        title: "پاسخ‌های رفتاری",
        description: "۲۰ گزاره درباره‌ی عادت‌های کاری؛ میزان موافقت خود را از کاملاً مخالفم تا کاملاً موافقم انتخاب کنید.",
        questions: behavioral,
      },
      {
        key: "situational",
        title: "موقعیت‌های شغلی",
        description: "۸ موقعیت واقعی؛ توضیح دهید در هر موقعیت چه می‌کنید و چرا.",
        questions: situational,
      },
      {
        key: "skills",
        title: "مهارت‌های عملی",
        description: "میزان تسلط خود را در هر مهارت از ۱ (ضعیف) تا ۵ (عالی) مشخص کنید.",
        questions: [
          {
            key: "q29",
            number: 29,
            type: "SKILL_RATING",
            text: "میزان تسلط خود را در هر یک از مهارت‌های زیر مشخص کنید.",
            required: true,
            weight: 1,
            min: 1,
            max: 5,
            skills: SKILL_ITEMS.map((s) => ({
              key: s.key,
              label: s.label,
              dimensionKey: ["word", "excel", "adminPanel", "aiTools", "webSearch"].includes(s.key) ? "computerSkills" : "practical",
              weight: s.key === "adminPanel" || s.key === "aiTools" ? 1.5 : 1,
            })),
          },
        ],
      },
      {
        key: "practical",
        title: "نمونه‌کار و معرفی",
        description: "دو نمونه پاسخ کوتاه و در صورت تمایل یک فایل صوتی معرفی.",
        questions: [
          {
            key: "task30",
            number: 30,
            type: "TEXTAREA",
            text: "یک پیام پاسخ به کاربری بنویسید که می‌گوید مبلغ پرداختی‌اش در سیستم ثبت نشده است. (حداکثر ۲۰۰۰ نویسه)",
            required: true,
            weight: 2,
            dimensionKey: "practical",
            aiAnalysis: true,
            aiCriteria: TASK30_CRITERIA,
            minLength: 20,
            maxLength: 2000,
            placeholder: "متن پاسخ حرفه‌ای خود را بنویسید…",
          },
          {
            key: "audio31",
            number: 31,
            type: "AUDIO",
            text: "فایل صوتی معرفی اختیاری (۶۰ تا ۹۰ ثانیه)",
            helpText:
              "اختیاری است و هیچ نمره یا جریمه‌ای در امتیاز اصلی ندارد. اگر فایل صوتی بارگذاری کنید، فقط با رضایت شما متن آن برای تحلیل تکمیلی محتوا بررسی می‌شود.",
            required: false,
            min: 60,
            max: 90,
            privacyNote: "تحلیل صوت فقط بر محتوای پاسخ تمرکز دارد؛ ویژگی‌های صوتی، جنسیت، لهجه یا وضعیت روانی ارزیابی نمی‌شود.",
          },
          {
            key: "task32",
            number: 32,
            type: "TEXTAREA",
            text: "توضیح دهید چگونه در کار روزانه‌ی پشتیبانی و هماهنگی از ابزارهایی مثل اکسل، پیام‌رسان‌ها و پنل مدیریت استفاده می‌کنید. (حداکثر ۲۰۰۰ نویسه)",
            required: true,
            weight: 2,
            dimensionKey: "practical",
            aiAnalysis: true,
            aiCriteria: TASK32_CRITERIA,
            minLength: 20,
            maxLength: 2000,
            placeholder: "تجربه و روش کار خود را شرح دهید…",
          },
        ],
      },
      {
        key: "conditions",
        title: "شرایط همکاری",
        description: "پاسخ‌ها برای سنجش تناسب شرایط همکاری است؛ پاسخ حقوق و شغل فعلی جریمه‌ی امتیازی ندارد.",
        questions: conditions,
      },
    ],
    applicationConsentText: DEFAULT_APPLICATION_CONSENT,
    aiConsentText: DEFAULT_AI_CONSENT,
    audioConsentText: DEFAULT_AUDIO_CONSENT,
    talentPoolConsentText: DEFAULT_TALENT_POOL_CONSENT,
    evaluationNotes: [
      "وزن مؤلفه‌ها برای نقش‌های پشتیبانی: رفتار حرفه‌ای ۲۵٪، قضاوت موقعیتی ۳۰٪، مهارت‌های رایانه‌ای ۱۵٪، مهارت عملی و نگارش ۲۰٪، تناسب شرایط همکاری ۱۰٪.",
      "سؤالات بسته (لیکرت ۱ تا ۵، چهارگزینه‌ای/تک‌گزینه‌ای با امتیاز گزینه) کاملاً قاعده‌محور امتیازدهی می‌شوند و هوش مصنوعی در آن‌ها نقشی ندارد.",
      "سؤالات معکوس ۲، ۴، ۶، ۸، ۱۱، ۱۳، ۱۵ و ۱۹ با فرمول ۶ منهای امتیاز خام محاسبه می‌شوند.",
      "پاسخ‌های تشریحی ابتدا پیشنهاد امتیاز ۰ تا ۵ می‌گیرند و تا بازبینی انسانی، مؤلفه‌ی مربوط ناقص می‌ماند و هرگز صفر فرض نمی‌شود.",
      "صوت اختیاری در امتیاز اصلی وارد نمی‌شود (ignoreAudioInScore=true).",
      "برچسب‌های امتیاز (اولویت بررسی بالا، بررسی تکمیلی، نیازمند ارزیابی بیشتر، بررسی دستی) فقط راهنمای بررسی هستند و به‌تنهایی مبنای رد یا پذیرش نیستند.",
      "پاسخ‌های کوتاه به‌صورت خودکار ضعیف علامت‌گذاری نمی‌شوند و برای بررسی انسانی علامت می‌خورند.",
    ],
  };
}

export function buildSupportScoring(): ScoringConfig {
  return {
    ruleVersion: "support-v1",
    ignoreAudioInScore: true,
    dimensions: [
      { key: "responsibility", label: "مسئولیت‌پذیری و نظم (سؤالات ۱–۵)", weightPct: 5, group: "behavioral", groupLabel: "رفتار حرفه‌ای" },
      { key: "persistence", label: "پیگیری و پشتکار (۶، ۱۰، ۱۱)", weightPct: 4.5, group: "behavioral", groupLabel: "رفتار حرفه‌ای" },
      { key: "honesty", label: "صداقت و رازداری (۷، ۸، ۹)", weightPct: 4.5, group: "behavioral", groupLabel: "رفتار حرفه‌ای" },
      { key: "learning", label: "یادگیری و خودگردانی (۱۲، ۱۳)", weightPct: 3, group: "behavioral", groupLabel: "رفتار حرفه‌ای" },
      { key: "emotion", label: "تنظیم هیجان و بازخوردپذیری (۱۴، ۱۵)", weightPct: 3, group: "behavioral", groupLabel: "رفتار حرفه‌ای" },
      { key: "communication", label: "ارتباط (۱۶، ۱۷)", weightPct: 2.5, group: "behavioral", groupLabel: "رفتار حرفه‌ای" },
      { key: "time", label: "مدیریت زمان و دورکاری (۱۸، ۱۹، ۲۰)", weightPct: 2.5, group: "behavioral", groupLabel: "رفتار حرفه‌ای" },
      {
        key: "situational",
        label: "قضاوت موقعیتی و حل مسئله",
        weightPct: 30,
        group: "situational",
        groupLabel: "قضاوت موقعیتی",
        description: "میانگین امتیاز ۰ تا ۵ هشت پاسخ تشریحی موقعیتی (۲۱ تا ۲۸).",
      },
      {
        key: "computerSkills",
        label: "مهارت‌های رایانه‌ای و ابزارها",
        weightPct: 15,
        group: "computerSkills",
        groupLabel: "مهارت‌های رایانه‌ای",
        description: "پنج مهارت رایانه‌ای ماتریس مهارت (Word، Excel، پنل مدیریت، ابزارهای هوش مصنوعی، جست‌وجو).",
      },
      {
        key: "practical",
        label: "مهارت عملی و نگارش",
        weightPct: 20,
        group: "practical",
        groupLabel: "مهارت عملی و نگارش",
        description: "دو نمونه‌کار نگارشی (۳۰ و ۳۲) و دو مهارت عملی (پیام‌رسان‌ها و تایپ فارسی).",
      },
      {
        key: "availability",
        label: "تناسب شرایط همکاری",
        weightPct: 10,
        group: "availability",
        groupLabel: "تناسب شرایط همکاری",
        description: "چهار شرط همکاری مرتبط (۳۴، ۳۵، ۳۷، ۳۸)؛ حقوق مورد انتظار و شغل فعلی امتیازدهی نمی‌شوند.",
      },
    ],
    bands: DEFAULT_SCORE_BANDS,
  };
}

export const SUPPORT_FORM_KEY = "support";

/** شکل یک فرم اولیه (تعریف + پیکربندی امتیازدهی) برای اسکریپت داده‌های اولیه */
export type SeedForm = {
  key: string;
  title: string;
  description: string;
  kind: "STANDARD" | "SUPPORT_LEGACY" | "SPECIALIZED";
  definition: CareerFormDefinition;
  scoring: ScoringConfig;
};
