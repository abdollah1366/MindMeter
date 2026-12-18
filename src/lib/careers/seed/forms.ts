/**
 * تعریف فرم‌های تخصصی و فرم عمومی همکاری.
 * امتیازدهی سؤالات بسته کاملاً قاعده‌محور است و پاسخ‌های تشریحی (دارای aiAnalysis)
 * فقط پس از تحلیل/بازبینی انسانی با امتیاز ۰ تا ۵ وارد محاسبه می‌شوند.
 */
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
import type { SeedForm } from "./support";

const CONSENTS = {
  applicationConsentText: DEFAULT_APPLICATION_CONSENT,
  aiConsentText: DEFAULT_AI_CONSENT,
  audioConsentText: DEFAULT_AUDIO_CONSENT,
  talentPoolConsentText: DEFAULT_TALENT_POOL_CONSENT,
};

const EXPERIENCE_CRITERIA: AiCriterion[] = [
  { key: "relevance", label: "ارتباط تجربه با نقش", keywords: ["تجربه", "سال", "پروژه", "نقش", "مدرسه", "شرکت", "کلینیک", "تیم"] },
  { key: "specifics", label: "جزئیات و نمونه‌ی مشخص", keywords: ["مثلاً", "نمونه", "نتیجه", "تعداد", "ابزار", "روش"] },
  { key: "reflection", label: "پشتوانه‌ی تجربه و یادگیری", keywords: ["یاد گرفتم", "تجربه", "مهارت", "بهبود", "پیشرفت"] },
];

const SAMPLE_CRITERIA: AiCriterion[] = [
  { key: "clarity", label: "وضوح و ساختار پاسخ", keywords: ["اول", "سپس", "مرحله", "نتیجه", "ساختار"] },
  { key: "depth", label: "عمق تخصصی و کیفیت راه‌حل", keywords: ["تحلیل", "راه‌حل", "معیار", "بررسی", "اجرا"] },
  { key: "evidence", label: "شواهد و نتیجه‌ی قابل بررسی", keywords: ["نتیجه", "نمونه", "داده", "بازخورد", "گزارش"] },
];

const SCENARIO_CRITERIA: AiCriterion[] = [
  { key: "problem_solving", label: "تحلیل مسئله و راه‌حل", keywords: ["مسئله", "بررسی", "راه‌حل", "گزینه", "تصمیم"] },
  { key: "communication", label: "ارتباط و هماهنگی", keywords: ["هماهنگ", "اطلاع", "گزارش", "تیم", "مدیر"] },
  { key: "professionalism", label: "مسئولیت‌پذیری و اخلاق حرفه‌ای", keywords: ["مسئولیت", "محرمانه", "دقت", "پیگیری", "شفاف"] },
];

const MOTIVATION_CRITERIA: AiCriterion[] = [
  { key: "alignment", label: "تناسب انگیزه با نقش و ارزش‌ها", keywords: ["علاقه", "هدف", "تیم", "مایندمتر", "یادگیری", "کمک"] },
  { key: "realism", label: "واقع‌بینی و شفافیت", keywords: ["زمان", "شرایط", "تجربه", "برنامه", "مسئولیت"] },
  { key: "commitment", label: "تعهد و پیگیری", keywords: ["متعهد", "پیگیری", "بلندمدت", "پایبند", "همکاری"] },
];

const START_OPTIONS = [
  { id: "immediate", label: "بلافاصله", score: 5 },
  { id: "one_week", label: "تا یک هفته", score: 4 },
  { id: "two_weeks", label: "تا دو هفته", score: 3 },
  { id: "one_month", label: "تا یک ماه", score: 2 },
  { id: "later", label: "بیش از یک ماه", score: 1 },
];

const HOURS_OPTIONS = [
  { id: "gt30", label: "بیش از ۳۰ ساعت در هفته", score: 5 },
  { id: "20_30", label: "۲۰ تا ۳۰ ساعت در هفته", score: 4 },
  { id: "10_20", label: "۱۰ تا ۲۰ ساعت در هفته", score: 3 },
  { id: "lt10", label: "کمتر از ۱۰ ساعت در هفته", score: 2 },
];

const COOP_OPTIONS = [
  { id: "fulltime", label: "تمام‌وقت", score: 5 },
  { id: "parttime", label: "پاره‌وقت", score: 4 },
  { id: "project", label: "پروژه‌ای / قراردادی", score: 4 },
  { id: "hourly", label: "ساعتی", score: 3 },
];

function specializedScoring(ruleVersion: string): ScoringConfig {
  return {
    ruleVersion,
    ignoreAudioInScore: true,
    dimensions: [
      { key: "experience", label: "تجربه و تخصص مرتبط", weightPct: 40, description: "سابقه، سطح تجربه و شرح تخصص (پاسخ تشریحی با امتیاز پیشنهادی/تأییدشده)." },
      { key: "practical", label: "مهارت عملی و نمونه‌کار", weightPct: 35, description: "نمونه‌کار، تحلیل موقعیت و ماتریس مهارت." },
      { key: "fit", label: "انگیزه و تناسب شرایط همکاری", weightPct: 25, description: "انگیزه، زمان شروع، ساعات در دسترس و نوع همکاری." },
    ],
    bands: DEFAULT_SCORE_BANDS,
  };
}

export type SpecializedConfig = {
  key: string;
  title: string;
  focus: string;
  expOpenText: string;
  sampleText: string;
  scenarioText: string;
  motivationText: string;
  skills: { key: string; label: string }[];
  licenseQuestion?: string;
  licenseNote?: string;
  description: string;
};

function buildSpecialized(cfg: SpecializedConfig): SeedForm {
  const experience: CareerQuestionDef[] = [
    {
      key: "exp_years",
      type: "NUMERIC_SCALE",
      text: "چند سال تجربه‌ی مرتبط با این نقش دارید؟ (عدد ۰ تا ۱۵)",
      required: true,
      min: 0,
      max: 15,
      step: 1,
      weight: 1,
      dimensionKey: "experience",
    },
    {
      key: "exp_level",
      type: "SINGLE_CHOICE",
      text: "سطح تجربه‌ی خود را انتخاب کنید.",
      required: true,
      weight: 1,
      dimensionKey: "experience",
      options: [
        { id: "entry", label: "تازه‌کار / کمتر از یک سال", score: 1 },
        { id: "mid", label: "۱ تا ۳ سال", score: 3 },
        { id: "senior", label: "بیش از ۳ سال", score: 5 },
      ],
    },
    {
      key: "exp_open",
      type: "TEXTAREA",
      text: cfg.expOpenText,
      required: true,
      weight: 2,
      dimensionKey: "experience",
      aiAnalysis: true,
      aiCriteria: EXPERIENCE_CRITERIA,
      minLength: 30,
      maxLength: 2000,
      placeholder: "با ذکر نمونه‌ی مشخص بنویسید…",
    },
  ];

  if (cfg.licenseQuestion) {
    experience.push({
      key: "license_status",
      type: "YES_NO",
      text: cfg.licenseQuestion,
      helpText: cfg.licenseNote ?? "این پاسخ به‌معنای تأیید خودکار مدرک یا مجوز نیست؛ مدارک در مرحله‌ی بررسی انسانی کنترل می‌شود.",
      required: true,
      weight: 1,
      dimensionKey: "experience",
      options: [
        { id: "yes", label: "بله", score: 5 },
        { id: "no", label: "خیر", score: 1 },
      ],
    });
  }

  const practical: CareerQuestionDef[] = [
    {
      key: "work_sample",
      type: "TEXTAREA",
      text: cfg.sampleText,
      required: true,
      weight: 2,
      dimensionKey: "practical",
      aiAnalysis: true,
      aiCriteria: SAMPLE_CRITERIA,
      minLength: 30,
      maxLength: 2500,
      placeholder: "شرح نمونه‌کار، نقش شما و نتیجه…",
    },
    {
      key: "scenario",
      type: "TEXTAREA",
      text: cfg.scenarioText,
      required: true,
      weight: 2,
      dimensionKey: "practical",
      aiAnalysis: true,
      aiCriteria: SCENARIO_CRITERIA,
      minLength: 30,
      maxLength: 2000,
      placeholder: "چه می‌کنید و چرا؟",
    },
    {
      key: "skill_matrix",
      type: "SKILL_RATING",
      text: "میزان تسلط خود را در هر یک از مهارت‌های زیر از ۱ (ضعیف) تا ۵ (عالی) مشخص کنید.",
      required: true,
      weight: 1,
      min: 1,
      max: 5,
      dimensionKey: "practical",
      skills: cfg.skills.map((s, i) => ({ key: s.key, label: s.label, dimensionKey: "practical", weight: i === 0 ? 1.5 : 1 })),
    },
    {
      key: "portfolio",
      type: "FILE",
      text: "بارگذاری رزومه یا نمونه‌کار (اختیاری — PDF یا تصویر تا ۵ مگابایت)",
      required: false,
      privacyNote: "فایل فقط برای مدیران مجاز سامانه‌ی همکاری قابل مشاهده است و به‌صورت عمومی نمایش داده نمی‌شود.",
    },
  ];

  const fit: CareerQuestionDef[] = [
    {
      key: "motivation",
      type: "TEXTAREA",
      text: cfg.motivationText,
      required: true,
      weight: 1,
      dimensionKey: "fit",
      aiAnalysis: true,
      aiCriteria: MOTIVATION_CRITERIA,
      minLength: 20,
      maxLength: 1500,
      placeholder: "انگیزه و انتظار خود را صادقانه بنویسید…",
    },
    { key: "start_date", type: "SINGLE_CHOICE", text: "از چه تاریخی امکان شروع همکاری دارید؟", required: true, weight: 1, dimensionKey: "fit", options: START_OPTIONS },
    { key: "availability_hours", type: "SINGLE_CHOICE", text: "در هفته چند ساعت در دسترس هستید؟", required: true, weight: 1, dimensionKey: "fit", options: HOURS_OPTIONS },
    { key: "cooperation_type", type: "SINGLE_CHOICE", text: "کدام مدل همکاری برای شما مناسب‌تر است؟", required: true, weight: 1, dimensionKey: "fit", options: COOP_OPTIONS },
  ];

  const def: CareerFormDefinition = {
    key: cfg.key,
    title: cfg.title,
    description: cfg.description,
    estimatedMinutes: 15,
    instructions: [
      "پاسخ‌های بسته به‌صورت قاعده‌محور و پاسخ‌های تشریحی با کمک تحلیل هوشمند پیشنهادی بررسی می‌شوند؛ تصمیم نهایی با بازبینی انسانی است.",
      "پاسخ‌های شما به‌صورت پیش‌نویس ذخیره می‌شود.",
      "فایل رزومه/نمونه‌کار اختیاری است؛ اطلاعات حساسی مانند شماره حساب یا رمز عبور بارگذاری نکنید.",
    ],
    sections: [
      { key: "experience", title: "تجربه و تخصص", description: cfg.focus, questions: experience },
      { key: "practical", title: "مهارت عملی و نمونه‌کار", description: "پاسخ‌ها را با نمونه‌های واقعی و قابل بررسی بنویسید.", questions: practical },
      { key: "fit", title: "انگیزه و شرایط همکاری", description: "شرایط واقعی خود را وارد کنید؛ پاسخ صادقانه مهم‌تر از پاسخ آرمانی است.", questions: fit },
    ],
    ...CONSENTS,
    evaluationNotes: [
      "وزن مؤلفه‌ها: تجربه و تخصص ۴۰٪، مهارت عملی و نمونه‌کار ۳۵٪، انگیزه و تناسب شرایط همکاری ۲۵٪.",
      "سؤالات بسته بدون هوش مصنوعی و با قواعد ثابت امتیازدهی می‌شوند؛ پاسخ‌های تشریحی تا تعیین امتیاز معتبر، مؤلفه را ناقص نگه می‌دارند و صفر فرض نمی‌شوند.",
      "برچسب امتیاز فقط راهنمای بررسی است و هرگز به‌تنهایی مبنای رد یا پذیرش نیست.",
    ],
  };

  return { key: cfg.key, title: cfg.title, description: cfg.description, kind: "SPECIALIZED", definition: def, scoring: specializedScoring(`${cfg.key}-v1`) };
}

export const SPECIALIZED_CONFIGS: SpecializedConfig[] = [
  {
    key: "specialists",
    title: "فرم تخصصی متخصصان بالینی و طراحی آزمون",
    focus: "روان‌شناس، روان‌درمانگر، گفتاردرمانگر، طراح و توسعه‌دهنده‌ی آزمون‌های روان‌شناختی",
    expOpenText: "تجربه‌ی تخصصی خود در ارزیابی، درمان یا طراحی آزمون را شرح دهید.",
    sampleText: "نمونه‌ای از یک ارزیابی، گزارش تخصصی یا آزمون طراحی‌شده‌ی خود را توضیح دهید.",
    scenarioText: "مراجع یا کاربری درباره‌ی تفسیر یک نتیجه سؤال می‌پرسد؛ چگونه پاسخ می‌دهید و مرزهای حرفه‌ای را چگونه رعایت می‌کنید؟",
    motivationText: "چرا مایل به همکاری تخصصی با مایندمتر هستید و چه چیزی برای این نقش به همراه دارید؟",
    skills: [
      { key: "clinical_skill", label: "ارزیابی و مصاحبه‌ی تخصصی" },
      { key: "report_writing", label: "نگارش گزارش تخصصی" },
      { key: "ethics", label: "رعایت اخلاق حرفه‌ای و رازداری" },
    ],
    licenseQuestion: "آیا مدرک یا پروانه‌ی فعالیت مرتبط با حوزه‌ی تخصصی خود را دارید؟",
    licenseNote: "ثبت این پاسخ یا ارسال درخواست به‌معنای تأیید صلاحیت یا مجوز فعالیت بالینی نیست؛ مدارک در مرحله‌ی بررسی انسانی کنترل می‌شود و هیچ مجوز بالینی خودکار صادر نمی‌گردد.",
    description:
      "فرم بررسی همکاری متخصصان بالینی و طراحان آزمون. ارسال این فرم به‌معنای تأیید مدرک، پروانه‌ی فعالیت یا مجوز ارائه‌ی خدمات بالینی نیست و نتیجه‌ی خودکار مبنای تصمیم نهایی نیست.",
  },
  {
    key: "instructors",
    title: "فرم تخصصی مدرسان و مربیان آموزشی",
    focus: "مدرس دوره‌های آنلاین، طراح سرفصل و مربی کارگاه",
    expOpenText: "تجربه‌ی تدریس خود را شرح دهید: چه موضوعاتی، برای چه مخاطبی و با چه روشی.",
    sampleText: "نمونه‌ای از یک جلسه یا سرفصل آموزشی که طراحی و اجرا کرده‌اید را توضیح دهید.",
    scenarioText: "در میانه‌ی یک دوره‌ی آنلاین، سطح درک گروه پایین است. چه اقداماتی انجام می‌دهید؟",
    motivationText: "چرا تدریس در مایندمتر برای شما جذاب است؟",
    skills: [
      { key: "instruction", label: "طراحی درس و ارائه‌ی مؤثر" },
      { key: "online_class", label: "مدیریت کلاس آنلاین" },
      { key: "content_creation", label: "تولید محتوای آموزشی" },
    ],
    description: "فرم بررسی همکاری مدرسان و مربیان آموزشی مایندمتر؛ شامل تجربه، نمونه‌کار و شرایط همکاری.",
  },
  {
    key: "researchers",
    title: "فرم تخصصی پژوهشگران و تحلیل داده",
    focus: "کارشناس پژوهش، تحلیل‌گر داده و روان‌سنجی",
    expOpenText: "تجربه‌ی پژوهشی خود را شرح دهید؛ موضوع، نقش شما و خروجی کار.",
    sampleText: "یک نمونه‌ی پژوهشی یا تحلیل داده که انجام داده‌اید را از مسئله تا نتیجه توضیح دهید.",
    scenarioText: "داده‌های یک مطالعه ناقص یا متناقض است و زمان تحویل نزدیک است. چگونه تصمیم می‌گیرید؟",
    motivationText: "کدام حوزه‌ی پژوهش در مایندمتر برای شما جذاب‌تر است و چرا؟",
    skills: [
      { key: "quant_methods", label: "روش تحقیق کمی" },
      { key: "stats_tools", label: "تحلیل آماری (SPSS/R/Python)" },
      { key: "scientific_writing", label: "نگارش علمی" },
    ],
    description: "فرم بررسی همکاری پژوهشگران و تحلیل‌گران داده؛ از طراحی مطالعه تا تحلیل و گزارش‌نویسی.",
  },
  {
    key: "sales",
    title: "فرم تخصصی فروش و بازاریابی",
    focus: "کارشناس فروش، بازاریابی دیجیتال و توسعه‌ی بازار",
    expOpenText: "تجربه‌ی فروش یا بازاریابی خود را با ذکر نتیجه و عدد (در صورت وجود) بیان کنید.",
    sampleText: "نمونه‌ای از یک کمپین یا فرایند فروش که در آن نقش داشته‌اید را توضیح دهید.",
    scenarioText: "مشتری علاقه‌مند است اما هنگام نهایی‌سازی مردد می‌شود. چگونه موضوع را پیش می‌برید؟",
    motivationText: "چه چیزی شما را برای نقش فروش و توسعه‌ی بازار در مایندمتر مناسب می‌کند؟",
    skills: [
      { key: "negotiation", label: "مذاکره و ارتباط با مشتری" },
      { key: "lead_followup", label: "پیگیری سرنخ‌ها و فروش" },
      { key: "crm_analysis", label: "ابزارهای CRM و تحلیل بازار" },
    ],
    description:
      "فرم بررسی همکاری تیم فروش و بازاریابی. هرگونه پورسانت یا کمیسیون فقط پس از تأیید قوانین مالی و تأیید مدیر محاسبه می‌شود و این فرم به‌تنهایی تعهد پرداخت ایجاد نمی‌کند.",
  },
  {
    key: "representatives",
    title: "فرم نمایندگان استانی و توسعه‌ی همکاری",
    focus: "نمایندگان استانی، هماهنگ‌کنندگان رویداد و توسعه‌ی همکاری‌های محلی",
    expOpenText: "تجربه‌ی همکاری، نمایندگی یا فعالیت محلی خود در استان مربوطه را شرح دهید.",
    sampleText: "نمونه‌ای از هماهنگی یک رویداد، همکاری یا شبکه‌سازی محلی را توضیح دهید.",
    scenarioText: "برای برگزاری یک کارگاه محلی با بودجه‌ی محدود برنامه‌ریزی می‌کنید؛ اولویت‌های شما چیست؟",
    motivationText: "چرا می‌خواهید نماینده‌ی مایندمتر در استان یا شهر خود باشید؟",
    skills: [
      { key: "local_network", label: "شبکه‌سازی محلی" },
      { key: "event_coordination", label: "هماهنگی رویداد و آموزش" },
      { key: "reporting", label: "گزارش‌دهی و پیگیری" },
    ],
    description:
      "فرم بررسی همکاری نمایندگان استانی و توسعه‌ی همکاری. ارسال درخواست به‌معنای اعطای نمایندگی رسمی نیست و هرگونه توافق، پورسانت یا تقسیم درآمد فقط پس از بررسی و تأیید مدیر و بر اساس قوانین مالی معتبر است.",
  },
  {
    key: "content",
    title: "فرم تخصصی محتوا و رسانه",
    focus: "نویسنده، سردبیر، مدیر شبکه‌های اجتماعی و تولیدکننده‌ی محتوای صوتی/تصویری",
    expOpenText: "تجربه‌ی خود در تولید محتوا را شرح دهید؛ موضوع، کانال و نمونه‌ی شاخص.",
    sampleText: "متن یا ایده‌ی یک محتوای کوتاه آموزشی درباره‌ی سلامت روان یا مهارت‌های زندگی را بنویسید.",
    scenarioText: "موضوعی حساس مانند اضطراب امتحان را چگونه برای مخاطب عام بدون بزرگ‌نمایی یا تشخیص‌گذاری توضیح می‌دهید؟",
    motivationText: "چه نوع محتوایی را بیشتر دوست دارید تولید کنید و چرا؟",
    skills: [
      { key: "persian_writing", label: "نگارش و ویرایش فارسی" },
      { key: "social_content", label: "تولید محتوای شبکه‌های اجتماعی" },
      { key: "media_design", label: "طراحی گرافیک یا تدوین ویدئو" },
    ],
    description: "فرم بررسی همکاری تیم محتوا و رسانه؛ محتوای ارسالی بررسی می‌شود و نباید شامل ادعای تشخیص یا درمان یا اطلاعات محرمانه باشد.",
  },
  {
    key: "developers",
    title: "فرم تخصصی فناوری و نرم‌افزار",
    focus: "توسعه‌دهنده‌ی وب، مهندس هوش مصنوعی، طراح رابط کاربری و کارشناس کیفیت",
    expOpenText: "تجربه‌ی فنی خود را شرح دهید؛ پروژه‌ها، فناوری‌ها و نقش شما.",
    sampleText: "یک چالش فنی که حل کرده‌اید را از صورت مسئله تا راه‌حل و نتیجه توضیح دهید.",
    scenarioText: "با محدودیت زمانی و منابع، باید یک قابلیت جدید را بدون آسیب به بخش‌های موجود تحویل دهید. چه می‌کنید؟",
    motivationText: "کدام حوزه‌ی فنی در مایندمتر برای شما جذاب‌تر است و چرا؟",
    skills: [
      { key: "frontend_backend", label: "TypeScript / React / Node.js" },
      { key: "data_quality", label: "مدل داده و کیفیت کد" },
      { key: "testing_devops", label: "آزمون، امنیت و استقرار" },
    ],
    description: "فرم بررسی همکاری تیم فناوری و نرم‌افزار؛ شامل تجربه‌ی فنی، نمونه‌کار و شرایط همکاری.",
  },
  {
    key: "internship",
    title: "فرم کارآموزی و دانشجویی",
    focus: "دانشجویان و کارآموزان علاقه‌مند به پشتیبانی، محتوا، پژوهش و فناوری",
    expOpenText: "درباره‌ی فعالیت‌های دانشگاهی، پروژه‌ای یا داوطلبانه‌ی مرتبط خود بنویسید.",
    sampleText: "یک کار کوچک، پروژه یا نمونه‌ای که خودتان انجام داده‌اید را توضیح دهید.",
    scenarioText: "برای انجام یک وظیفه‌ی جدید با ابزاری که نمی‌شناسید، چگونه شروع می‌کنید؟",
    motivationText: "از دوره‌ی کارآموزی چه چیزی می‌خواهید یاد بگیرید و چه می‌توانید ارائه دهید؟",
    skills: [
      { key: "learning_speed", label: "یادگیری سریع" },
      { key: "teamwork", label: "کار تیمی و ارتباط" },
      { key: "followup_task", label: "پیگیری و اتمام وظایف" },
    ],
    description: "فرم کارآموزی و دانشجویی؛ شرایط، مدت و کمک‌هزینه‌ی دوره بر اساس توافق‌نامه‌ی مکتوب و قوانین کارآموزی تعیین می‌شود.",
  },
  {
    key: "innovation",
    title: "فرم مالک محصول و نوآوری",
    focus: "مالک محصول، مدیر نوآوری و طراح محصول",
    expOpenText: "تجربه‌ی خود در تعریف یا توسعه‌ی محصول را شرح دهید؛ نقش شما و نتیجه‌ی کار.",
    sampleText: "یک محصول یا قابلیت را از ایده تا اعتبارسنجی یا تحویل توضیح دهید.",
    scenarioText: "چند ایده‌ی جذاب دارید اما منابع محدود است. چگونه اولویت‌بندی و تصمیم‌گیری می‌کنید؟",
    motivationText: "چه مشکلی از کاربران مایندمتر را می‌خواهید حل کنید و چرا؟",
    skills: [
      { key: "problem_framing", label: "تحلیل مسئله و نیاز کاربر" },
      { key: "validation", label: "طراحی و اعتبارسنجی راه‌حل" },
      { key: "project_lead", label: "مدیریت پروژه و همکاری تیمی" },
    ],
    description:
      "فرم مالک محصول و نوآوری؛ پیشنهادهای نوآوری بررسی می‌شوند و هیچ تعهد مالی، مالکیت یا سهم درآمدی خودکاری ایجاد نمی‌کنند.",
  },
];

export function buildSpecializedForms(): SeedForm[] {
  return SPECIALIZED_CONFIGS.map(buildSpecialized);
}

export function buildGeneralForm(): SeedForm {
  const def: CareerFormDefinition = {
    key: "general",
    title: "فرم عمومی همکاری",
    description: "فرم کوتاه همکاری برای نقش‌های اداری و پشتیبانی عمومی که به سنجش تخصصی نیاز ندارند.",
    estimatedMinutes: 5,
    sections: [
      {
        key: "fit",
        title: "شرایط همکاری",
        questions: [
          { key: "start_date", type: "SINGLE_CHOICE", text: "از چه تاریخی امکان شروع همکاری دارید؟", required: true, weight: 1, dimensionKey: "fit", options: START_OPTIONS },
          { key: "availability_hours", type: "SINGLE_CHOICE", text: "در هفته چند ساعت در دسترس هستید؟", required: true, weight: 1, dimensionKey: "fit", options: HOURS_OPTIONS },
          { key: "cooperation_type", type: "SINGLE_CHOICE", text: "کدام مدل همکاری برای شما مناسب‌تر است؟", required: true, weight: 1, dimensionKey: "fit", options: COOP_OPTIONS },
        ],
      },
      {
        key: "motivation",
        title: "توضیح کوتاه",
        questions: [
          {
            key: "motivation",
            type: "TEXTAREA",
            text: "چرا برای این موقعیت درخواست می‌دهید و چه تجربه‌ی مرتبطی دارید؟",
            required: true,
            minLength: 20,
            maxLength: 1500,
            placeholder: "پاسخ کوتاه و صادقانه…",
          },
        ],
      },
    ],
    ...CONSENTS,
    evaluationNotes: [
      "امتیاز این فرم کاملاً قاعده‌محور و بر پایه‌ی سه سؤال شرایط همکاری (وزن ۱۰۰٪) است و پاسخ تشریحی در امتیاز خودکار نقشی ندارد.",
      "برچسب امتیاز فقط راهنمای بررسی است و مبنای رد یا پذیرش نیست.",
    ],
  };
  const scoring: ScoringConfig = {
    ruleVersion: "general-v1",
    ignoreAudioInScore: true,
    dimensions: [{ key: "fit", label: "تناسب شرایط همکاری", weightPct: 100, description: "زمان شروع، ساعات در دسترس و مدل همکاری." }],
    bands: DEFAULT_SCORE_BANDS,
  };
  return { key: "general", title: def.title, description: def.description, kind: "STANDARD", definition: def, scoring };
}
