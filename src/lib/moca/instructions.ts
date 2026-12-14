/**
 * موتور دستور صوتی MoCA (فاز ۳) — کلیپ‌ها، سیاست تکرار و دفتر رویداد پخش.
 *
 * سه شیوه‌ی دستور پشتیبانی می‌شود: ضبط‌شده‌ی مجاز (prerecorded)، گفتار مصنوعی
 * (tts، فقط با تأیید صریح) و متن نمایشی (text-only). هیچ متن دستور واقعی آزمون
 * در کد نیست؛ کلیپ‌های نمایشی فقط جمله‌ی خنثی غیربالینی دارند.
 *
 * سیاست تکرار نسخه‌محور است و در سطح لاگ اعمال می‌شود: سقف پخش = ۱ + maxReplays.
 * هیچ مدل زبانی نمی‌تواند این سقف یا زمان‌بندی را تغییر دهد.
 */

import { MOCHA_LANGUAGE } from "./types";

export type MocaInstructionKind = "prerecorded" | "tts" | "text-only";

export type MocaInstructionClip = {
  instructionId: string;
  itemKey: string | null;
  kind: MocaInstructionKind;
  /** مسیر فایل ضبط‌شده در /moca-assets/... (فقط prerecorded) */
  path: string | null;
  /** متن دستور (tts/text-only)؛ در نسخه‌ی مجاز از محتوای دارای مجوز می‌آید. */
  textFa: string | null;
  /** گفتار مصنوعی فقط با تأیید مجاز است. */
  ttsApproved: boolean;
  language: typeof MOCHA_LANGUAGE;
  timingVersion: string;
  /** حداقل زمان شنیدن قبل از فعال‌شدن ادامه (ms)؛ نسخه‌محور. */
  minPlayMs: number;
};

export type MocaInstructionPolicy = {
  /** تعداد تکرار مجاز پس از پخش اول */
  maxReplays: number;
  allowSkipByPatient: boolean;
  timingVersion: string;
};

export const DEFAULT_MOCHA_INSTRUCTION_POLICY: MocaInstructionPolicy = {
  maxReplays: 1,
  allowSkipByPatient: false,
  timingVersion: "fa-demo-1",
};

export type MocaInstructionValidation = { ok: true; clip: MocaInstructionClip } | { ok: false; errors: string[] };

export function validateInstructionClip(clip: MocaInstructionClip): MocaInstructionValidation {
  const errors: string[] = [];
  if (!clip.instructionId) errors.push("شناسه‌ی دستور خالی است.");
  if (clip.language !== MOCHA_LANGUAGE) errors.push("زبان دستور باید fa-IR باشد.");
  if (clip.kind === "tts") {
    if (!clip.textFa) errors.push("دستور گفتار مصنوعی (tts) به متن نیاز دارد.");
    if (!clip.ttsApproved) errors.push("گفتار مصنوعی بدون تأیید مجاز نیست.");
    if (clip.path !== null) errors.push("کلیپ tts نباید مسیر فایل داشته باشد.");
  } else if (clip.kind === "prerecorded") {
    if (!clip.path) errors.push("دستور ضبط‌شده به مسیر فایل نیاز دارد.");
    else {
      if (
        !clip.path.startsWith("/moca-assets/demo/") &&
        !clip.path.startsWith("/moca-assets/clinical/") &&
        !clip.path.startsWith("/moca-assets/authorized/")
      ) {
        errors.push("مسیر دستور ضبط‌شده باید داخل پوشه‌ی demo یا clinical یا authorized باشد.");
      }
      if (clip.path.includes("..") || clip.path.includes("\\")) errors.push("مسیر دستور ضبط‌شده نویسه‌ی غیرمجاز دارد.");
      if (!/\.(mp3|wav|ogg|m4a|webm)$/i.test(clip.path)) errors.push("پسوند فایل دستور ضبط‌شده باید صوتی باشد.");
    }
  } else {
    if (!clip.textFa) errors.push("دستور متنی (text-only) به متن نیاز دارد.");
    if (clip.path !== null) errors.push("کلیپ text-only نباید مسیر فایل داشته باشد.");
  }
  if (!Number.isInteger(clip.minPlayMs) || clip.minPlayMs < 0 || clip.minPlayMs > 60000) {
    errors.push("حداقل زمان شنیدن نامعتبر است.");
  }
  return errors.length ? { ok: false, errors } : { ok: true, clip };
}

export const DEMO_INSTRUCTION_TEXT =
  "این قلم در محیط نمایشی اجرا می‌شود و محتوای واقعی آزمون در آن وجود ندارد.";

export function demoInstructionClipFor(itemKey: string): MocaInstructionClip {
  return {
    instructionId: `instr-${itemKey}`,
    itemKey,
    kind: "tts",
    path: null,
    textFa: DEMO_INSTRUCTION_TEXT,
    ttsApproved: true,
    language: MOCHA_LANGUAGE,
    timingVersion: DEFAULT_MOCHA_INSTRUCTION_POLICY.timingVersion,
    minPlayMs: 1200,
  };
}

/* ---------------- دفتر رویداد پخش ---------------- */

export type MocaPlaybackEventType = "play-started" | "play-ended" | "replay-requested" | "play-failed" | "play-skipped";

export type MocaPlaybackEvent = {
  type: MocaPlaybackEventType;
  instructionId: string;
  atMs: number;
  actor: "patient" | "specialist" | "system";
};

export type MocaPlaybackLog = {
  instructionId: string;
  plays: number;
  events: MocaPlaybackEvent[];
  failed: boolean;
  skipped: boolean;
};

export function createPlaybackLog(instructionId: string): MocaPlaybackLog {
  return { instructionId, plays: 0, events: [], failed: false, skipped: false };
}

export type MocaPlaybackApplyResult = { log: MocaPlaybackLog; accepted: boolean; reasonFa?: string };

/**
 * اعمال یک رویداد پخش روی لاگ با اعمال سیاست نسخه.
 * سقف پخش قطعی است: plays نمی‌تواند از 1 + maxReplays بیشتر شود.
 */
export function applyPlaybackEvent(
  log: MocaPlaybackLog,
  event: MocaPlaybackEvent,
  policy: MocaInstructionPolicy,
): MocaPlaybackApplyResult {
  if (event.instructionId !== log.instructionId) {
    return { log, accepted: false, reasonFa: "رویداد پخش برای دستور دیگری ثبت شده است." };
  }
  const maxPlays = 1 + Math.max(0, policy.maxReplays);
  switch (event.type) {
    case "play-started": {
      if (log.plays >= maxPlays) {
        return { log, accepted: false, reasonFa: "تعداد تکرار مجاز این دستور تمام شده است." };
      }
      return {
        log: { ...log, plays: log.plays + 1, events: [...log.events, event] },
        accepted: true,
      };
    }
    case "replay-requested": {
      if (log.plays === 0) return { log, accepted: false, reasonFa: "هنوز دستور پخش نشده است." };
      if (log.plays >= maxPlays) {
        return { log, accepted: false, reasonFa: "تعداد تکرار مجاز این دستور تمام شده است." };
      }
      return { log: { ...log, events: [...log.events, event] }, accepted: true };
    }
    case "play-ended":
      return { log: { ...log, events: [...log.events, event] }, accepted: true };
    case "play-failed":
      return { log: { ...log, failed: true, events: [...log.events, event] }, accepted: true };
    case "play-skipped": {
      if (event.actor !== "specialist" && !policy.allowSkipByPatient) {
        return { log, accepted: false, reasonFa: "رد کردن دستور فقط توسط متخصص ممکن است." };
      }
      return { log: { ...log, skipped: true, events: [...log.events, event] }, accepted: true };
    }
  }
}

export function remainingReplays(log: MocaPlaybackLog, policy: MocaInstructionPolicy): number {
  return Math.max(0, 1 + Math.max(0, policy.maxReplays) - log.plays);
}
