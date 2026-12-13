/**
 * قرارداد برنامه‌ی توانبخشی شناختی پژوهش (معادل نرم‌افزار RehaCom طبق پروپوزال).
 *
 * ساختار هر جلسه (۱۲ جلسه، ۳ جلسه در هفته به مدت ۴ هفته):
 *  - بلوک ۱ ـ توجه (۱۵ دقیقه): توجه پایدار (CPT) + توجه انتخابی (استروپ)
 *  - بلوک ۲ ـ حافظه کاری (۱۵ دقیقه): n-back دیداری‌ـ‌فضایی + فراخنای ارقام معکوس
 *  - بلوک ۳ ـ بازداری/انعطاف (۱۵ دقیقه): Go/NoGo + تغییر قاعده
 *
 * دشواری به‌صورت انطباقی تنظیم می‌شود: دقت ≥ ۸۰٪ یعنی ارتقای سطح.
 * این فایل خالص است تا سازنده‌های توالی و اعتبارسنجی نتیجه در تست‌ها بررسی شوند.
 */

import { createResearchRng } from "./research-plan";

export const TRAINING_PROGRAM_CODE = "REHAB12";
export const TRAINING_PROGRAM_LABEL = "توانبخشی شناختی (۱۲ جلسه)";
export const TRAINING_SESSIONS_TOTAL = 12;
/** مدت هدف هر جلسه طبق پروپوزال؛ اجرای واقعی در سیستم ثبت می‌شود */
export const TRAINING_SESSION_TARGET_MINUTES = 45;
export const TRAINING_PROMOTE_ACCURACY = 0.8;

export type TrainingExerciseKey =
  | "attention-sustained"
  | "attention-selective"
  | "wm-nback"
  | "wm-digit-span"
  | "inhibition-gonogo"
  | "flexibility-switch";

export type TrainingExerciseSpec = {
  key: TrainingExerciseKey;
  block: 1 | 2 | 3;
  blockLabel: string;
  title: string;
  instruction: string;
  proposalMinutes: number;
};

export const TRAINING_EXERCISES: TrainingExerciseSpec[] = [
  {
    key: "attention-sustained",
    block: 1,
    blockLabel: "بلوک ۱ ـ توجه",
    title: "توجه پایدار",
    instruction:
      "حروف یکی‌یکی نمایش داده می‌شوند. فقط وقتی حرف «X» ظاهر شد، سریع روی دکمه‌ی «هدف!» کلیک کنید (یا کلید فاصله را بزنید). برای بقیه‌ی حروف کلیک نکنید.",
    proposalMinutes: 10,
  },
  {
    key: "attention-selective",
    block: 1,
    blockLabel: "بلوک ۱ ـ توجه",
    title: "توجه انتخابی (استروپ)",
    instruction:
      "نام یک رنگ روی صفحه نوشته می‌شود، اما رنگِ خودِ نوشته مهم است، نه معنای کلمه. رنگِ جوهر را با دکمه‌ها انتخاب کنید؛ به معنای کلمه توجه نکنید.",
    proposalMinutes: 5,
  },
  {
    key: "wm-nback",
    block: 2,
    blockLabel: "بلوک ۲ ـ حافظه کاری",
    title: "حافظه کاری دیداری‌ـ‌فضایی (n-back)",
    instruction:
      "یک خانه از شبکه‌ی ۳×۳ به‌صورت متوالی روشن می‌شود. اگر جای روشن‌شدن فعلی با خانه‌ی «۲ خانه قبل» یکی بود، «بله» وگرنه «خیر» را بزنید.",
    proposalMinutes: 8,
  },
  {
    key: "wm-digit-span",
    block: 2,
    blockLabel: "بلوک ۲ ـ حافظه کاری",
    title: "فراخنای ارقام معکوس",
    instruction:
      "عددی چندرقمی یکی‌یکی نمایش داده می‌شود. آن را به خاطر بسپارید و بعد، ارقام را به ترتیب معکوس با صفحه‌کلید وارد کنید.",
    proposalMinutes: 7,
  },
  {
    key: "inhibition-gonogo",
    block: 3,
    blockLabel: "بلوک ۳ ـ کنترل اجرایی",
    title: "بازداری پاسخ (برو/نرو)",
    instruction:
      "اگر دایره‌ی سبز دیدید، سریع روی «پاسخ» کلیک کنید. اگر مربع قرمز دیدید، اصلاً کلیک نکنید و منتظر شکل بعدی بمانید.",
    proposalMinutes: 8,
  },
  {
    key: "flexibility-switch",
    block: 3,
    blockLabel: "بلوک ۳ ـ کنترل اجرایی",
    title: "انعطاف‌پذیری شناختی (تغییر قاعده)",
    instruction:
      "بالای صفحه نشانه‌ی قاعده نمایش داده می‌شود: «بر اساس رنگ» یا «بر اساس شکل». شکل وسط صفحه را طبق همان قاعده پاسخ دهید. قاعده در طول تمرین چند بار عوض می‌شود.",
    proposalMinutes: 7,
  },
];

export type TrainingExerciseMetrics = {
  trials: number;
  correct: number;
  accuracy: number;
  meanRtMs: number | null;
  levelReached: number;
};

export type TrainingMetrics = Partial<Record<TrainingExerciseKey, TrainingExerciseMetrics>> & {
  durationMs?: number;
};

const EXERCISE_KEYS = new Set<string>(TRAINING_EXERCISES.map((item) => item.key));

function round4(value: number) {
  return Math.round(value * 10000) / 10000;
}

/** اعتبارسنجی و پاک‌سازی نتیجه‌ی تمرین ارسالی از مرورگر؛ نمره‌ی کلی میانگین دقت تمرین‌هاست (۰ تا ۱۰۰). */
export function validateTrainingMetrics(input: unknown): { ok: true; metrics: TrainingMetrics; score: number } | { ok: false } {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false };
  const raw = input as Record<string, unknown>;
  const metrics: TrainingMetrics = {};
  const accuracies: number[] = [];

  for (const spec of TRAINING_EXERCISES) {
    const item = raw[spec.key];
    if (item === undefined) continue;
    if (!item || typeof item !== "object" || Array.isArray(item)) return { ok: false };
    const entry = item as Record<string, unknown>;
    const trials = entry.trials;
    const correct = entry.correct;
    if (typeof trials !== "number" || !Number.isInteger(trials) || trials < 1 || trials > 100000) return { ok: false };
    if (typeof correct !== "number" || !Number.isInteger(correct) || correct < 0 || correct > trials) return { ok: false };
    const accuracy = round4(correct / trials);
    accuracies.push(accuracy);
    const meanRtMs =
      typeof entry.meanRtMs === "number" && Number.isFinite(entry.meanRtMs) && entry.meanRtMs >= 0 && entry.meanRtMs <= 600000
        ? Math.round(entry.meanRtMs)
        : null;
    const levelReached =
      typeof entry.levelReached === "number" && Number.isInteger(entry.levelReached) && entry.levelReached >= 0 && entry.levelReached <= 20
        ? entry.levelReached
        : 0;
    metrics[spec.key] = { trials, correct, accuracy, meanRtMs, levelReached };
  }

  if (!accuracies.length) return { ok: false };
  const durationMs = typeof raw.durationMs === "number" && Number.isFinite(raw.durationMs) && raw.durationMs >= 0 && raw.durationMs <= 4 * 3600_000
    ? Math.round(raw.durationMs)
    : undefined;
  metrics.durationMs = durationMs;
  const score = Math.round((accuracies.reduce((sum, value) => sum + value, 0) / accuracies.length) * 10000) / 100;
  return { ok: true, metrics, score };
}

/** سازنده‌های توالی تمرین‌ها؛ ورودی‌ها همگی قطعی و بر اساس seed هستند. */

export type LetterTrial = { letter: string; isTarget: boolean };

export function makeLettersStream(trials: number, seed: string, targetRatio = 0.2): LetterTrial[] {
  const rng = createResearchRng(seed);
  const letters = ["A", "B", "C", "D", "E", "F", "G", "H", "K", "M", "N", "P", "R", "S", "T"];
  const targetCount = Math.max(1, Math.round(trials * targetRatio));
  const flags = Array.from({ length: trials }, (_, index) => index < targetCount);
  // برزدن فیشر-یتس با همان rng
  for (let i = flags.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [flags[i], flags[j]] = [flags[j], flags[i]];
  }
  return flags.map((isTarget) => ({ letter: isTarget ? "X" : letters[Math.floor(rng() * letters.length)], isTarget }));
}

export type StroopColor = { key: "red" | "blue" | "green"; label: string; hex: string };
export const STROOP_COLORS: StroopColor[] = [
  { key: "red", label: "قرمز", hex: "#dc2626" },
  { key: "blue", label: "آبی", hex: "#2563eb" },
  { key: "green", label: "سبز", hex: "#16a34a" },
];

export type StroopTrial = { word: StroopColor; ink: StroopColor; congruent: boolean };

export function makeStroopTrials(count: number, seed: string, incongruentRatio = 0.5): StroopTrial[] {
  const rng = createResearchRng(seed);
  const incongruentCount = Math.round(count * Math.min(1, Math.max(0, incongruentRatio)));
  const flags = Array.from({ length: count }, (_, index) => index < incongruentCount);
  for (let i = flags.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [flags[i], flags[j]] = [flags[j], flags[i]];
  }
  return flags.map((incongruent) => {
    const ink = STROOP_COLORS[Math.floor(rng() * STROOP_COLORS.length)];
    const others = STROOP_COLORS.filter((color) => color.key !== ink.key);
    const word = incongruent ? others[Math.floor(rng() * others.length)] : ink;
    return { word, ink, congruent: !incongruent };
  });
}

export type NBackTrial = { cell: number; isMatch: boolean };

/** شبکه‌ی ۳×۳ (خانه‌های ۰ تا ۸)؛ با احتمال ۳۰٪، محرک با خانه‌ی n-back برابر است. */
export function makeNBackStimuli(n: number, trials: number, seed: string): NBackTrial[] {
  const rng = createResearchRng(seed);
  const safeN = Math.max(1, Math.floor(n));
  const cells: number[] = [];
  const result: NBackTrial[] = [];
  for (let index = 0; index < trials; index++) {
    let cell = Math.floor(rng() * 9);
    let isMatch = false;
    if (index >= safeN) {
      const wantsMatch = rng() < 0.3;
      if (wantsMatch) {
        cell = cells[index - safeN];
        isMatch = true;
      } else if (cell === cells[index - safeN]) {
        cell = (cell + 1 + Math.floor(rng() * 8)) % 9;
      }
    }
    cells.push(cell);
    result.push({ cell, isMatch });
  }
  return result;
}

export function makeDigitSequence(length: number, seed: string): number[] {
  const rng = createResearchRng(seed);
  const digits: number[] = [];
  for (let index = 0; index < length; index++) {
    let digit = 2 + Math.floor(rng() * 8);
    if (digits.length && digit === digits[digits.length - 1]) digit = 2 + ((digit - 2 + 1 + Math.floor(rng() * 7)) % 8);
    digits.push(digit);
  }
  return digits;
}

export type GoNoGoTrial = { stimulus: "go" | "nogo" };

export function makeGoNoGoTrials(count: number, seed: string, noGoRatio = 0.2): GoNoGoTrial[] {
  const rng = createResearchRng(seed);
  const noGoCount = Math.round(count * Math.min(0.6, Math.max(0.05, noGoRatio)));
  const flags = Array.from({ length: count }, (_, index) => index < noGoCount);
  for (let i = flags.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [flags[i], flags[j]] = [flags[j], flags[i]];
  }
  return flags.map((nogo) => ({ stimulus: nogo ? ("nogo" as const) : ("go" as const) }));
}

export type SwitchRule = "color" | "shape";
export type SwitchTrial = {
  shape: "circle" | "square";
  color: "red" | "blue";
  rule: SwitchRule;
  correctKey: string;
};

/** قاعده هر ۱۲ کوشش عوض می‌شود؛ شروع با قاعده‌ی رنگ. */
export function makeSwitchTrials(count: number, seed: string): SwitchTrial[] {
  const rng = createResearchRng(seed);
  return Array.from({ length: count }, (_, index) => {
    const rule: SwitchRule = Math.floor(index / 12) % 2 === 0 ? "color" : "shape";
    const shape = rng() < 0.5 ? "circle" : "square";
    const color = rng() < 0.5 ? "red" : "blue";
    return { shape, color, rule, correctKey: rule === "color" ? color : shape };
  });
}
