/**
 * انواع مشترک سامانه‌ی فرصت‌های همکاری (Careers).
 * این فایل خالص است و در کلاینت، سرور و تست‌ها قابل استفاده است.
 */

export const CAREER_QUESTION_TYPES = [
  "SINGLE_CHOICE",
  "MULTI_CHOICE",
  "FOUR_OPTION",
  "LIKERT_5",
  "NUMERIC_SCALE",
  "YES_NO",
  "TEXT",
  "TEXTAREA",
  "FILE",
  "AUDIO",
  "SKILL_RATING",
] as const;

export type CareerQuestionType = (typeof CAREER_QUESTION_TYPES)[number];

export const CAREER_QUESTION_TYPE_LABEL: Record<CareerQuestionType, string> = {
  SINGLE_CHOICE: "تک‌گزینه‌ای",
  MULTI_CHOICE: "چندگزینه‌ای",
  FOUR_OPTION: "چهارگزینه‌ای موقعیتی",
  LIKERT_5: "طیف لیکرت ۵ درجه",
  NUMERIC_SCALE: "طیف عددی",
  YES_NO: "بله / خیر",
  TEXT: "پاسخ کوتاه",
  TEXTAREA: "پاسخ تشریحی",
  FILE: "بارگذاری فایل",
  AUDIO: "ضبط / بارگذاری صوت",
  SKILL_RATING: "ارزیابی مهارت (ماتریس)",
};

export type CareerOption = {
  id: string;
  label: string;
  score: number;
  rationale?: string;
  active?: boolean;
};

export type SkillRatingItem = {
  key: string;
  label: string;
  dimensionKey?: string;
  weight?: number;
  min?: number;
  max?: number;
};

export type VisibilityOperator = "equals" | "notEquals" | "includes" | "answered" | "notAnswered";

export type VisibilityRule = {
  questionKey: string;
  operator: VisibilityOperator;
  value?: string | number | boolean;
};

export type AiCriterion = {
  key: string;
  label: string;
  description?: string;
  /** فقط برای تحلیل محلی توسعه؛ در ارسال به سرویس خارجی استفاده نمی‌شود */
  keywords?: string[];
};

export type CareerQuestionDef = {
  key: string;
  number?: number;
  type: CareerQuestionType;
  text: string;
  helpText?: string;
  placeholder?: string;
  required?: boolean;
  /** وزن سؤال در مؤلفه؛ پیش‌فرض ۱ */
  weight?: number;
  dimensionKey?: string;
  reverse?: boolean;
  options?: CareerOption[];
  min?: number;
  max?: number;
  step?: number;
  minLength?: number;
  maxLength?: number;
  minSelections?: number;
  maxSelections?: number;
  scaleLabels?: string[];
  skills?: SkillRatingItem[];
  aiAnalysis?: boolean;
  aiCriteria?: AiCriterion[];
  visibility?: VisibilityRule[];
  active?: boolean;
  /** پیش‌پرکردن از پروفایل همکاری */
  profileKey?: string;
  /** برچسب اختیاری برای فایل */
  attachmentKind?: string;
  allowTextAlternative?: boolean;
  shuffleOptions?: boolean;
  /** توضیح اینکه چرا سؤال پرسیده می‌شود / نکته‌ی حریم خصوصی */
  privacyNote?: string;
};

export type CareerFormSectionDef = {
  key: string;
  title: string;
  description?: string;
  questions: CareerQuestionDef[];
};

export type CareerFormDefinition = {
  key?: string;
  title: string;
  description: string;
  instructions?: string[];
  estimatedMinutes?: number;
  sections: CareerFormSectionDef[];
  applicationConsentText?: string;
  aiConsentText?: string;
  audioConsentText?: string;
  talentPoolConsentText?: string;
  /** توضیح ارزیابی تخصصی برای مدیر */
  evaluationNotes?: string[];
};

export type ScoringDimensionDef = {
  key: string;
  label: string;
  weightPct: number;
  /** گروه نمایشی اختیاری (مثلاً هفت مؤلفه‌ی رفتاری که با هم ۲۵٪ وزن دارند) */
  group?: string;
  groupLabel?: string;
  description?: string;
};

export type ScoreBandDef = {
  key: string;
  label: string;
  /** حد پایین شامل، حد بالا غیرشامل (برای بالاترین بازه ۱۰۰ شامل) */
  min: number;
  max: number;
  action: string;
};

export type ScoringConfig = {
  ruleVersion: string;
  dimensions: ScoringDimensionDef[];
  bands: ScoreBandDef[];
  /** صوت هرگز در امتیاز اصلی وارد نمی‌شود؛ این مقدار باید true بماند */
  ignoreAudioInScore?: boolean;
};

export type CareerAnswerValue = string | number | boolean | string[] | Record<string, number> | null;

export type CareerAnswers = Record<string, CareerAnswerValue>;

export type CareerFieldErrors = Record<string, string>;

export const DEFAULT_SCORE_BANDS: ScoreBandDef[] = [
  { key: "HIGH_REVIEW", label: "اولویت بررسی بالا", min: 85, max: 101, action: "بررسی دقیق‌تر توسط مدیر؛ این برچسب به‌تنهایی مبنای پذیرش نیست." },
  { key: "FURTHER_REVIEW", label: "مناسب بررسی تکمیلی", min: 70, max: 85, action: "بررسی تکمیلی و در صورت نیاز مصاحبه." },
  { key: "MORE_ASSESSMENT", label: "نیازمند ارزیابی بیشتر", min: 55, max: 70, action: "ارزیابی عملی یا مصاحبه‌ی تکمیلی." },
  { key: "MANUAL_REVIEW", label: "نیازمند بررسی دستی", min: 0, max: 55, action: "بررسی کامل انسانی؛ امتیاز خودکار مبنای رد نیست." },
];

export const DEFAULT_APPLICATION_CONSENT =
  "تأیید می‌کنم اطلاعات و مدارک من برای بررسی درخواست همکاری با مایندمتر استفاده شود و از نمایش عمومی آن‌ها جلوگیری شود. می‌دانم این فرم ابزار غربالگری اولیه است و نتیجه‌ی قطعی استخدام یا تضمین درآمد نیست.";

export const DEFAULT_AI_CONSENT =
  "با بررسی خودکار پاسخ‌های تشریحی (و در صورت انتخاب، متن پیاده‌شده‌ی فایل صوتی) توسط ابزار تحلیل هوشمند صرفاً برای کمک به بررسی درخواست موافقم. این تحلیل پیشنهادی است، نیازمند بازبینی انسانی است و برای تشخیص سلامت روان، شخصیت یا ویژگی‌های حساس استفاده نمی‌شود.";

export const DEFAULT_AUDIO_CONSENT =
  "با تبدیل گفتار به متن و تحلیل محتوای فایل صوتی اختیاری خود موافقم. می‌دانم تحلیل صوت فقط تکمیلی است، در امتیاز اصلی اثری ندارد و روی لهجه، جنسیت، سن، ویژگی‌های زیستی یا وضعیت روانی تمرکز نمی‌کند.";

export const DEFAULT_TALENT_POOL_CONSENT =
  "با نگهداری اطلاعات من در بانک استعدادهای مایندمتر برای فرصت‌های آینده و ارتباط‌های شغلی مرتبط موافقم. می‌دانم می‌توانم هر زمان از بانک استعدادها خارج شوم و حذف اطلاعاتم را درخواست کنم.";

/** وضعیت‌های تحصیلی پروفایل همکاری */
export const GRADUATION_STATUSES = ["در حال تحصیل", "فارغ‌التحصیل", "انصراف از تحصیل", "دیپلم / پیش از دانشگاه"] as const;

/** گزینه‌های مهارت رایانه‌ای در پروفایل همکاری */
export const PROFILE_COMPUTER_SKILLS = [
  "Word",
  "Excel",
  "مدیریت پیام‌رسان‌ها",
  "کار با پنل مدیریت سایت",
  "ابزارهای هوش مصنوعی",
  "جست‌وجوی اینترنتی",
  "تایپ فارسی",
] as const;
