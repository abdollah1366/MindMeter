/**
 * منطق خالص بازی روزانه‌ی حافظه.
 *
 * بازی سه دور دارد؛ در هر دور یک دنباله‌ی رنگی کوتاه نمایش داده می‌شود و کاربر
 * باید همان ترتیب را تکرار کند. امتیاز هر دور در سرور محاسبه می‌شود تا نتیجه
 * فقط با پاسخ ثبت‌شده تعیین شود، نه با مقدار ارسالی مرورگر.
 */
import { tehranParts } from "./tehran-time";

export const GAME_ROUNDS = [3, 4, 5] as const;
export const GAME_COLOR_COUNT = 4;
export const POINTS_PER_ROUND = 5;
export const PERFECT_BONUS = 5;
export const MAX_STREAK_BONUS = 5;
export const MAX_DAILY_POINTS =
  GAME_ROUNDS.length * POINTS_PER_ROUND + PERFECT_BONUS + MAX_STREAK_BONUS;

export type GameColor = {
  id: number;
  label: string;
  buttonClass: string;
  activeClass: string;
};

export const GAME_COLORS: GameColor[] = [
  {
    id: 0,
    label: "سبز",
    buttonClass: "bg-emerald-500 hover:bg-emerald-600",
    activeClass: "bg-emerald-300 ring-4 ring-emerald-200",
  },
  {
    id: 1,
    label: "آبی",
    buttonClass: "bg-sky-500 hover:bg-sky-600",
    activeClass: "bg-sky-300 ring-4 ring-sky-200",
  },
  {
    id: 2,
    label: "کهربایی",
    buttonClass: "bg-amber-500 hover:bg-amber-600",
    activeClass: "bg-amber-300 ring-4 ring-amber-200",
  },
  {
    id: 3,
    label: "سرخ",
    buttonClass: "bg-rose-500 hover:bg-rose-600",
    activeClass: "bg-rose-300 ring-4 ring-rose-200",
  },
];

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

/** تولید دنباله‌های تصادفی سرور؛ در تست می‌توان تابع تصادفی ثابت تزریق کرد. */
export function generateChallenge(random: () => number = Math.random): number[][] {
  return GAME_ROUNDS.map((length) =>
    Array.from({ length }, () => Math.floor(random() * GAME_COLOR_COUNT)),
  );
}

export type ScoreResult = {
  correctRounds: number;
  basePoints: number;
  perfect: boolean;
  perRound: boolean[];
};

function validSequence(value: unknown, length: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === length &&
    value.every(
      (item) => typeof item === "number" && Number.isInteger(item) && item >= 0 && item < GAME_COLOR_COUNT,
    )
  );
}

/**
 * پاسخ‌ها را با دنباله‌ی سرور مقایسه می‌کند. فقط دورهای متوالیِ درست از ابتدا
 * امتیاز می‌گیرند؛ به‌محض اولین خطا، دورهای بعدی نادیده گرفته می‌شوند.
 */
export function scoreAnswers(challenge: number[][], answers: unknown): ScoreResult {
  const perRound: boolean[] = [];
  let correctRounds = 0;
  let stopped = false;
  for (let index = 0; index < challenge.length; index++) {
    const expected = challenge[index];
    const given = Array.isArray(answers) ? answers[index] : undefined;
    const correct = !stopped && validSequence(given, expected.length) && given.every((value, i) => value === expected[i]);
    perRound.push(correct);
    if (correct) correctRounds += 1;
    else stopped = true;
  }
  const perfect = correctRounds === challenge.length;
  return {
    correctRounds,
    basePoints: correctRounds * POINTS_PER_ROUND + (perfect ? PERFECT_BONUS : 0),
    perfect,
    perRound,
  };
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

/** جمع امتیاز نهایی یک تلاش. */
export function dailyPoints(correctRounds: number, perfect: boolean, streak: number) {
  return (
    Math.max(0, Math.trunc(correctRounds)) * POINTS_PER_ROUND +
    (perfect ? PERFECT_BONUS : 0) +
    streakBonus(streak)
  );
}
