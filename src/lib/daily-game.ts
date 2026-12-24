/**
 * منطق خالص بازی روزانه‌ی مرحله‌ای مایندمتر.
 *
 * هر اجرای روزانه از مرحله‌های متوالی ساخته می‌شود؛ هر مرحله ۵ ایستگاه دارد
 * (۴ سؤال دانشی چرخشی از روان‌شناسی/فیلم/اطلاعات عمومی + ۱ ایستگاه حافظه‌ی رنگی).
 * پاسخ درست متوالی ضریب کمبو می‌سازد، پاسخ اشتباه یک قلب کم می‌کند.
 * پاک‌کردن مرحله ژتون می‌دهد؛ با صفرشدن قلب‌ها ادامه فقط با خرج ژتون ممکن است.
 * محتوای هر مرحله در سرور تولید و امتیاز فقط در سرور محاسبه می‌شود.
 */
import { tehranParts } from "./tehran-time";
import {
  pickQuestion,
  questionLevelForStage,
  type QuestionCategory,
  type QuizQuestion,
} from "./daily-game-questions";

export { QUESTION_CATEGORY_LABEL } from "./daily-game-questions";
export type { QuestionCategory, QuizQuestion } from "./daily-game-questions";

export const STATIONS_PER_STAGE = 5;
export const COLOR_STATION_INDEX = 2;
export const QUIZ_BASE_POINTS = 10;
export const COLOR_BASE_POINTS = 15;
export const MAX_STREAK_BONUS = 5;
export const CONTINUE_TOKEN_COST = 1;
export const WELCOME_TOKENS = 5;

export const TOKEN_PACKS = [
  { id: "pack5", tokens: 5, price: 2500, label: "۵ ژتون" },
  { id: "pack15", tokens: 15, price: 6000, label: "۱۵ ژتون" },
  { id: "pack40", tokens: 40, price: 14000, label: "۴۰ ژتون" },
] as const;
export type TokenPack = (typeof TOKEN_PACKS)[number];

export type GameColor = {
  id: number;
  label: string;
  buttonClass: string;
  activeClass: string;
};

export const GAME_COLORS: GameColor[] = [
  { id: 0, label: "سبز", buttonClass: "bg-emerald-500 hover:bg-emerald-600", activeClass: "bg-emerald-300 ring-4 ring-emerald-200" },
  { id: 1, label: "آبی", buttonClass: "bg-sky-500 hover:bg-sky-600", activeClass: "bg-sky-300 ring-4 ring-sky-200" },
  { id: 2, label: "کهربایی", buttonClass: "bg-amber-500 hover:bg-amber-600", activeClass: "bg-amber-300 ring-4 ring-amber-200" },
  { id: 3, label: "سرخ", buttonClass: "bg-rose-500 hover:bg-rose-600", activeClass: "bg-rose-300 ring-4 ring-rose-200" },
];
export const GAME_COLOR_COUNT = GAME_COLORS.length;

/** کلید روز به وقت تهران: YYYY-MM-DD */
export function gameDayKey(now = new Date()) {
  const p = tehranParts(now);
  return `${p.y}-${String(p.m + 1).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** یک روز از کلید تاریخ کم می‌کند (ورودی و خروجی YYYY-MM-DD). */
export function dayKeyMinus(day: string, days: number) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return day;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) - days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

/** کلیدهای n روز اخیر، از دیروز به عقب (برای محاسبه‌ی زنجیره). */
export function previousDayKeys(day: string, count: number) {
  return Array.from({ length: count }, (_, index) => dayKeyMinus(day, index + 1));
}

export type QuizStation = {
  type: "quiz";
  category: QuestionCategory;
  level: number;
  q: string;
  options: string[];
  answer: number;
};
export type ColorStation = { type: "color"; sequence: number[] };
export type Station = QuizStation | ColorStation;
export type PublicStation =
  | { type: "quiz"; category: QuestionCategory; level: number; q: string; options: string[] }
  | ColorStation;

/** نسخه‌ی قابل ارسال به مرورگر: پاسخ سؤال‌ها حذف می‌شود. */
export function publicStations(stations: Station[]): PublicStation[] {
  return stations.map((s) =>
    s.type === "quiz"
      ? { type: "quiz", category: s.category, level: s.level, q: s.q, options: s.options }
      : { type: "color", sequence: s.sequence },
  );
}

const CATEGORIES: QuestionCategory[] = ["psych", "film", "general"];

/** تولید ایستگاه‌های یک مرحله: ۴ سؤال چرخشی + دنباله رنگی در جایگاه میانی. */
export function generateStage(stage: number, random: () => number = Math.random): Station[] {
  const level = questionLevelForStage(stage);
  const start = Math.floor(random() * CATEGORIES.length) % CATEGORIES.length;
  const quizzes: QuizStation[] = Array.from({ length: STATIONS_PER_STAGE - 1 }, (_, i) => {
    const category = CATEGORIES[(start + i) % CATEGORIES.length];
    const q: QuizQuestion = pickQuestion(category, level, random);
    return { type: "quiz", category: q.category, level: q.level, q: q.q, options: q.options, answer: q.answer };
  });
  const length = Math.min(7, 2 + Math.max(1, stage));
  const sequence = Array.from({ length }, () => Math.floor(random() * GAME_COLOR_COUNT));
  const stations: Station[] = [...quizzes];
  stations.splice(COLOR_STATION_INDEX, 0, { type: "color", sequence });
  return stations;
}

/** ضریب کمبو بر اساس تعداد پاسخ درست متوالی قبل از این ایستگاه */
export function comboMultiplier(comboBefore: number) {
  if (comboBefore >= 4) return 2;
  if (comboBefore >= 2) return 1.5;
  return 1;
}

export type StationScore = {
  correct: boolean;
  points: number;
  comboAfter: number;
  correctAnswer?: number;
};

/** امتیازدهی یک ایستگاه در سرور؛ کمبو از پاسخ‌های درست متوالی ساخته می‌شود. */
export function scoreStation(station: Station, answer: unknown, comboBefore: number): StationScore {
  if (station.type === "quiz") {
    const correct = typeof answer === "number" && Number.isInteger(answer) && answer === station.answer;
    return {
      correct,
      points: correct ? Math.round(QUIZ_BASE_POINTS * comboMultiplier(comboBefore)) : 0,
      comboAfter: correct ? comboBefore + 1 : 0,
      correctAnswer: station.answer,
    };
  }
  const seq = Array.isArray(answer)
    ? answer
    : [];
  const correct =
    seq.length === station.sequence.length &&
    seq.every((v, i) => typeof v === "number" && Number.isInteger(v) && v === station.sequence[i]);
  return {
    correct,
    points: correct ? Math.round(COLOR_BASE_POINTS * comboMultiplier(comboBefore)) : 0,
    comboAfter: correct ? comboBefore + 1 : 0,
  };
}

/** ژتون پاداش پاک‌کردن مرحله؛ مرحله‌ی بی‌نقص و هر پنجمین مرحله (باس) جایزه‌ی بیشتری می‌دهند. */
export function stageClearReward(stage: number, perfect: boolean) {
  return 1 + (perfect ? 1 : 0) + (stage > 0 && stage % 5 === 0 ? 1 : 0);
}

/** هدیه‌ی ورود روزانه بر اساس هش ثابت کاربر+روز تا تصادفیِ قابل پیش‌بینی برای همان روز باشد (۲ یا ۳ ژتون). */
export function dailyGrantTokens(userId: string, day: string) {
  let hash = 5381;
  const s = `${userId}:${day}`;
  for (let i = 0; i < s.length; i++) hash = ((hash << 5) + hash + s.charCodeAt(i)) >>> 0;
  return 2 + (hash % 2);
}

/** پاداش زنجیره‌ی روزهای متوالی؛ سقف دارد تا امتیاز بی‌نهایت نشود. */
export function streakBonus(streak: number) {
  return Math.min(Math.max(0, Math.trunc(streak)), MAX_STREAK_BONUS);
}

/**
 * زنجیره‌ی فعلی: امروز (اگر امتیاز گرفته باشد) به‌همراه روزهای متوالی قبل.
 * `previous` باید از دیروز به عقب مرتب باشد.
 */
export function computeStreak(todayScored: boolean, previous: boolean[]) {
  if (!todayScored) return 0;
  let streak = 1;
  for (const active of previous) {
    if (!active) break;
    streak += 1;
  }
  return streak;
}
