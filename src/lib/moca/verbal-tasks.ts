/**
 * تکالیف کلامی MoCA و زمان‌بندی حافظه (فاز ۳).
 *
 * فقط قلم‌های کلامی (نام‌گذاری، ثبت فوری، توجه کلامی، تکرار، روانی کلامی،
 * انتزاع، یادآوری با تأخیر، جهت‌یابی) در این موتور پوشش داده می‌شوند؛
 * قلم‌های دیداری/ترسیمی (trail/cube/clock و vigilance لمسی) بیرون از این
 * موتور و در موتور محرک فاز ۲ می‌مانند.
 *
 * زمان‌بندی حافظه: ثبت فوری باید قبل از یادآوری با تأخیر باشد و بین آن‌ها
 * فعالیت‌های مداخله‌گر کافی وجود داشته باشد. هیچ واژه‌ی هدف در مشخصات
 * تکالیف نیست (فقط کلید قلم) تا در یادآوری با تأخیر چیزی لو نرود.
 */

import { TECHNICAL_FAILURE_KINDS } from "./failures";
import type { MocaDomainKey } from "./types";

export type MocaVerbalTaskKind =
  | "naming"
  | "registration"
  | "attention-verbal"
  | "repetition"
  | "fluency"
  | "abstraction"
  | "delayed-recall"
  | "orientation";

export type MocaMemoryPhase = "registration" | "intervening" | "delayed-recall";

export type MocaVerbalTaskSpec = {
  taskId: string;
  itemKey: string;
  domain: MocaDomainKey;
  kind: MocaVerbalTaskKind;
  responseMode: "audio" | "audio-or-text";
  phase: MocaMemoryPhase;
  allowTypedFallback: boolean;
  /** فقط روانی کلامی: مدت زمان پاسخ (ms). */
  fluencyDurationMs?: number;
  /** یادآوری با تأخیر: ابتدا خودانگیخته، سپس سرنخ جداگانه. */
  cuePolicy?: "spontaneous-then-cue";
};

function spec(
  itemKey: string,
  domain: MocaDomainKey,
  kind: MocaVerbalTaskKind,
  phase: MocaMemoryPhase,
  extra: Partial<MocaVerbalTaskSpec> = {},
): MocaVerbalTaskSpec {
  return {
    taskId: `verbal-${itemKey}`,
    itemKey,
    domain,
    kind,
    responseMode: "audio-or-text",
    phase,
    allowTypedFallback: true,
    ...extra,
  };
}

/** به ترتیب اجرای مانیفست نمایشی؛ ترتیب فاز حافظه خودکار از همین ترتیب حاصل می‌شود. */
export const DEMO_VERBAL_TASKS: MocaVerbalTaskSpec[] = [
  spec("naming-1", "naming", "naming", "intervening"),
  spec("naming-2", "naming", "naming", "intervening"),
  spec("naming-3", "naming", "naming", "intervening"),
  spec("registration-trial-1", "registration", "registration", "registration"),
  spec("registration-trial-2", "registration", "registration", "registration"),
  spec("registration-trial-3", "registration", "registration", "registration"),
  spec("digit-span-forward", "attention", "attention-verbal", "intervening"),
  spec("digit-span-backward", "attention", "attention-verbal", "intervening"),
  spec("serial-seven", "attention", "attention-verbal", "intervening"),
  spec("sentence-repetition-1", "language", "repetition", "intervening"),
  spec("sentence-repetition-2", "language", "repetition", "intervening"),
  spec("verbal-fluency", "language", "fluency", "intervening", { fluencyDurationMs: 60_000 }),
  spec("abstraction-similarity-1", "abstraction", "abstraction", "intervening"),
  spec("abstraction-similarity-2", "abstraction", "abstraction", "intervening"),
  spec("delayed-recall-word-1", "delayedRecall", "delayed-recall", "delayed-recall", {
    cuePolicy: "spontaneous-then-cue",
  }),
  spec("delayed-recall-word-2", "delayedRecall", "delayed-recall", "delayed-recall", {
    cuePolicy: "spontaneous-then-cue",
  }),
  spec("delayed-recall-word-3", "delayedRecall", "delayed-recall", "delayed-recall", {
    cuePolicy: "spontaneous-then-cue",
  }),
  spec("delayed-recall-word-4", "delayedRecall", "delayed-recall", "delayed-recall", {
    cuePolicy: "spontaneous-then-cue",
  }),
  spec("delayed-recall-word-5", "delayedRecall", "delayed-recall", "delayed-recall", {
    cuePolicy: "spontaneous-then-cue",
  }),
  spec("orientation-date", "orientation", "orientation", "intervening"),
  spec("orientation-month", "orientation", "orientation", "intervening"),
  spec("orientation-year", "orientation", "orientation", "intervening"),
  spec("orientation-day", "orientation", "orientation", "intervening"),
  spec("orientation-place", "orientation", "orientation", "intervening"),
  spec("orientation-city", "orientation", "orientation", "intervening"),
];

export const MOCHA_MIN_INTERVENING_TASKS = 3;

export type MocaVerbalPlanValidation = { ok: true } | { ok: false; errors: string[] };

/**
 * اعتبارسنجی برنامه‌ی تکالیف کلامی و زمان‌بندی حافظه:
 *  - ثبت فوری قبل از یادآوری با تأخیر.
 *  - دست‌کم minIntervening تکلیف بین آخرین ثبت و اولین یادآوری با تأخیر.
 *  - هیچ فیلد متن/واژه‌ی هدف در مشخصات یادآوری با تأخیر نباشد.
 *  - مدت روانی کلامی معتبر و کلیدها یکتا باشند.
 */
export function validateMocaVerbalPlan(
  tasks: readonly MocaVerbalTaskSpec[],
  minInterveningTasks: number = MOCHA_MIN_INTERVENING_TASKS,
): MocaVerbalPlanValidation {
  const errors: string[] = [];
  if (!tasks.length) return { ok: false, errors: ["برنامه‌ی تکالیف کلامی خالی است."] };

  const keys = new Set<string>();
  for (const task of tasks) {
    if (keys.has(task.itemKey)) errors.push(`کلید قلم تکراری است: ${task.itemKey}`);
    keys.add(task.itemKey);
    const raw = task as unknown as Record<string, unknown>;
    if (task.phase === "delayed-recall") {
      if ("stimulusText" in raw || "targetWords" in raw || "textFa" in raw) {
        errors.push(`مشخصات یادآوری با تأخیر ${task.itemKey} نباید متن هدف داشته باشد.`);
      }
      if (task.cuePolicy !== "spontaneous-then-cue") {
        errors.push(`یادآوری با تأخیر ${task.itemKey} باید سیاست خودانگیخته-سپس-سرنخ داشته باشد.`);
      }
    }
    if (task.kind === "fluency") {
      const duration = task.fluencyDurationMs;
      if (!duration || duration < 5000 || duration > 180000) {
        errors.push(`مدت روانی کلامی ${task.itemKey} نامعتبر است.`);
      }
    }
  }

  const firstDelayed = tasks.findIndex((task) => task.phase === "delayed-recall");
  const lastRegistration = tasks.map((task) => task.phase).lastIndexOf("registration");
  if (firstDelayed >= 0) {
    if (lastRegistration < 0) errors.push("یادآوری با تأخیر بدون ثبت فوری تعریف شده است.");
    else if (lastRegistration > firstDelayed) errors.push("ترتیب حافظه نادرست است: ثبت فوری باید قبل از یادآوری با تأخیر باشد.");
    else {
      const intervening = firstDelayed - lastRegistration - 1;
      if (intervening < minInterveningTasks) {
        errors.push(`بین ثبت فوری و یادآوری با تأخیر حداقل ${minInterveningTasks} فعالیت مداخله‌گر لازم است (یافت‌شده: ${intervening}).`);
      }
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true };
}

/* ---------------- رکورد پاسخ کلامی ---------------- */

export type MocaCueLevel = "spontaneous" | "category" | "multiple-choice";

export type MocaVerbalResponseRecord = {
  itemKey: string;
  domain: MocaDomainKey;
  /** شناسه‌ی جلسه در صورت اتصال به اجرای واقعی (در دمو اختیاری و محلی است). */
  sessionId?: string | null;
  mode: "audio" | "text";
  /** رونویسی خام (از STT یا تایپ) — همیشه جدا از نسخه‌ی نرمال حفظ می‌شود. */
  transcriptOriginal: string | null;
  transcriptNormalized: string | null;
  recordingUploadId: string | null;
  durationMs: number | null;
  missing: boolean;
  cueLevel: MocaCueLevel | null;
  qualityFlags: string[];
  /** مُهر زمانی واقعی ثبت پاسخ (ISO) — برای محاسبه تأخیر یادآوری؛ غایب یعنی نامشخص، نه صفر. */
  recordedAt?: string | null;
};

export type MocaVerbalResponseValidation = { ok: true; value: MocaVerbalResponseRecord } | { ok: false; errors: string[] };

const ALLOWED_QUALITY_FLAGS = new Set<string>([...TECHNICAL_FAILURE_KINDS, "no-speech-detected", "mostly-silence", "low-transcription-confidence"]);

export function validateMocaVerbalResponse(input: MocaVerbalResponseRecord): MocaVerbalResponseValidation {
  const errors: string[] = [];
  const allowedDomains = new Set<string>([
    "naming", "registration", "attention", "language", "abstraction", "delayedRecall", "orientation", "visuospatialExecutive",
  ]);
  if (!input.itemKey) errors.push("کلید قلم خالی است.");
  if (!allowedDomains.has(input.domain)) errors.push("حوزه‌ی پاسخ کلامی نامعتبر است.");
  if (input.cueLevel !== null && input.domain !== "delayedRecall") {
    errors.push("سرنخ (cue) فقط برای یادآوری با تأخیر معتبر است.");
  }
  if (input.domain === "delayedRecall" && input.cueLevel === null) {
    errors.push("پاسخ یادآوری با تأخیر باید سطح سرنخ (خودانگیخته/مقوله/گزینه‌ها) داشته باشد.");
  }
  for (const flag of input.qualityFlags ?? []) {
    if (!ALLOWED_QUALITY_FLAGS.has(flag)) errors.push(`پرچم کیفیت ناشناخته: ${flag}`);
  }
  if (!input.missing && input.mode === "audio" && !(input.durationMs && input.durationMs > 0)) {
    errors.push("پاسخ صوتی غیرغایب باید مدت ضبط معتبر داشته باشد.");
  }
  if (!input.missing && input.mode === "text" && !(input.transcriptOriginal && input.transcriptOriginal.trim())) {
    errors.push("پاسخ متنی غیرغایب باید متن اصلی داشته باشد.");
  }
  return errors.length ? { ok: false, errors } : { ok: true, value: input };
}

/**
 * زمان‌بندی حافظه‌ی استخراج‌شده از برنامه: تلاش‌های ثبت، فعالیت‌های مداخله‌گر
 * بین ثبت و یادآوری، و قلم‌های یادآوری با تأخیر — برای نمایش و کنترلر.
 */
export type MocaMemorySchedule = {
  registrationItemKeys: string[];
  interveningItemKeys: string[];
  delayedRecallItemKeys: string[];
  interveningCount: number;
};

export function memoryTaskSchedule(tasks: readonly MocaVerbalTaskSpec[]): MocaMemorySchedule {
  const registrationItemKeys = tasks.filter((task) => task.phase === "registration").map((task) => task.itemKey);
  const delayedRecallItemKeys = tasks.filter((task) => task.phase === "delayed-recall").map((task) => task.itemKey);
  const lastRegistration = [...tasks].map((task) => task.phase).lastIndexOf("registration");
  const firstDelayed = tasks.findIndex((task) => task.phase === "delayed-recall");
  const interveningItemKeys =
    lastRegistration >= 0 && firstDelayed > lastRegistration
      ? tasks.slice(lastRegistration + 1, firstDelayed).map((task) => task.itemKey)
      : [];
  return {
    registrationItemKeys,
    interveningItemKeys,
    delayedRecallItemKeys,
    interveningCount: interveningItemKeys.length,
  };
}
