/**
 * کنترلر قطعی اجرای کلامی MoCA (فاز ۳).
 *
 * موتور تصمیم فقط همین رویدادهای نوع‌بندی‌شده را می‌پذیرد؛ هیچ مدل زبانی یا
 * ورودی آزاد نمی‌تواند سؤال، راهنما، تکرار دستور یا ترتیب تکالیف را تغییر دهد.
 * ترتیب تکالیف از برنامه‌ی معتبر (validateMocaVerbalPlan) می‌آید و قلم جاری
 * با کلیدش تطبیق داده می‌شود. خرابی فنی قلم را پرچم می‌زند و تا تأیید
 * متخصص (REVIEW_ACKNOWLEDGED) اجازه‌ی عبور نمی‌دهد.
 */

import type { MocaTechnicalFlag } from "./failures";
import {
  validateMocaVerbalResponse,
  type MocaVerbalResponseRecord,
  type MocaVerbalTaskSpec,
} from "./verbal-tasks";

export type MocaControllerPhase = "awaiting-instruction" | "awaiting-response" | "completed-task" | "flagged-review" | "finished";

export type MocaControllerState = {
  taskIndex: number;
  phase: MocaControllerPhase;
  responses: MocaVerbalResponseRecord[];
  flags: MocaTechnicalFlag[];
  reviewPendingItemKey: string | null;
};

export type MocaControllerEvent =
  | { type: "INSTRUCTION_COMPLETED"; itemKey: string }
  | { type: "RESPONSE_RECORDED"; itemKey: string; response: MocaVerbalResponseRecord; actor: "patient" | "specialist" }
  | { type: "RESPONSE_MISSING"; itemKey: string; actor: "patient" | "specialist" }
  | { type: "TECHNICAL_FAILURE"; itemKey: string; flag: MocaTechnicalFlag }
  | { type: "REVIEW_ACKNOWLEDGED"; itemKey: string; actor: "specialist" }
  | { type: "ADVANCE"; actor: "patient" | "specialist" };

export type MocaControllerActor = "patient" | "specialist";

export function createVerbalController(tasks: readonly MocaVerbalTaskSpec[]): MocaControllerState {
  return {
    taskIndex: 0,
    phase: tasks.length ? "awaiting-instruction" : "finished",
    responses: [],
    flags: [],
    reviewPendingItemKey: null,
  };
}

export function currentVerbalTask(
  state: MocaControllerState,
  tasks: readonly MocaVerbalTaskSpec[],
): MocaVerbalTaskSpec | null {
  return tasks[state.taskIndex] ?? null;
}

export type MocaControllerTransition = { state: MocaControllerState; accepted: boolean; reasonFa?: string };

function reject(state: MocaControllerState, reasonFa: string): MocaControllerTransition {
  return { state, accepted: false, reasonFa };
}

function missingRecord(task: MocaVerbalTaskSpec): MocaVerbalResponseRecord {
  return {
    itemKey: task.itemKey,
    domain: task.domain,
    mode: "text",
    transcriptOriginal: null,
    transcriptNormalized: null,
    recordingUploadId: null,
    durationMs: null,
    missing: true,
    cueLevel: task.domain === "delayedRecall" ? "spontaneous" : null,
    qualityFlags: [],
  };
}

export function transitionVerbalController(
  state: MocaControllerState,
  event: MocaControllerEvent,
  tasks: readonly MocaVerbalTaskSpec[],
): MocaControllerTransition {
  const task = currentVerbalTask(state, tasks);
  if (!task || state.phase === "finished") return reject(state, "اجرای کلامی پایان یافته است.");

  switch (event.type) {
    case "INSTRUCTION_COMPLETED": {
      if (event.itemKey !== task.itemKey) return reject(state, "دستور با قلم جاری همخوان نیست.");
      if (state.phase !== "awaiting-instruction") return reject(state, "دستور در این مرحله قابل ثبت نیست.");
      return { state: { ...state, phase: "awaiting-response" }, accepted: true };
    }

    case "RESPONSE_RECORDED": {
      if (event.itemKey !== task.itemKey) return reject(state, "پاسخ با قلم جاری همخوان نیست.");
      const validation = validateMocaVerbalResponse(event.response);
      if (!validation.ok) return reject(state, `پاسخ نامعتبر است: ${validation.errors.join(" ")}`);

      const isPromptedRecall =
        task.domain === "delayedRecall" &&
        event.response.cueLevel !== null &&
        event.response.cueLevel !== "spontaneous";

      if (isPromptedRecall) {
        // سرنخ فقط پس از پاسخ خودانگیخته‌ی ثبت‌شده برای همین قلم و جدا از آن پذیرفته می‌شود.
        const hasSpontaneous = state.responses.some(
          (record) => record.itemKey === task.itemKey && record.cueLevel === "spontaneous",
        );
        if (!hasSpontaneous) return reject(state, "سرنخ فقط پس از پاسخ خودانگیخته قابل ارائه است.");
        if (state.phase !== "completed-task") return reject(state, "پاسخ با سرنخ در این مرحله ممکن نیست.");
        return { state: { ...state, responses: [...state.responses, validation.value] }, accepted: true };
      }

      if (state.phase !== "awaiting-response") return reject(state, "ثبت پاسخ در این مرحله ممکن نیست.");
      if (event.response.itemKey !== task.itemKey || event.response.domain !== task.domain) {
        return reject(state, "پاسخ با تکلیف جاری همخوان نیست.");
      }
      return {
        state: { ...state, phase: "completed-task", responses: [...state.responses, validation.value] },
        accepted: true,
      };
    }

    case "RESPONSE_MISSING": {
      if (event.itemKey !== task.itemKey) return reject(state, "قلم جاری همخوان نیست.");
      if (state.phase !== "awaiting-response") return reject(state, "ثبت نبود پاسخ در این مرحله ممکن نیست.");
      return {
        state: { ...state, phase: "completed-task", responses: [...state.responses, missingRecord(task)] },
        accepted: true,
      };
    }

    case "TECHNICAL_FAILURE": {
      if (event.itemKey !== task.itemKey) return reject(state, "خرابی فنی با قلم جاری همخوان نیست.");
      if (event.flag.itemKey !== null && event.flag.itemKey !== task.itemKey) {
        return reject(state, "پرچم فنی با قلم جاری همخوان نیست.");
      }
      return {
        state: {
          ...state,
          phase: "flagged-review",
          flags: [...state.flags, { ...event.flag, itemKey: task.itemKey }],
          reviewPendingItemKey: task.itemKey,
        },
        accepted: true,
      };
    }

    case "REVIEW_ACKNOWLEDGED": {
      if (event.actor !== "specialist") return reject(state, "تأیید بازبینی فقط توسط متخصص ممکن است.");
      if (event.itemKey !== task.itemKey || state.phase !== "flagged-review" || state.reviewPendingItemKey !== task.itemKey) {
        return reject(state, "بازبینی معلقی برای این قلم وجود ندارد.");
      }
      // پس از بازبینی، متخصص اجرای دوباره‌ی همین قلم را مجاز می‌کند (پرچم در سابقه می‌ماند).
      return { state: { ...state, phase: "awaiting-response", reviewPendingItemKey: null }, accepted: true };
    }

    case "ADVANCE": {
      if (state.phase !== "completed-task") {
        return reject(
          state,
          state.phase === "flagged-review"
            ? "قلم پرچم‌خورده ابتدا باید توسط متخصص بازبینی و تأیید شود."
            : "عبور به قلم بعد در این مرحله ممکن نیست.",
        );
      }
      const nextIndex = state.taskIndex + 1;
      return {
        state: {
          ...state,
          taskIndex: nextIndex,
          phase: nextIndex >= tasks.length ? "finished" : "awaiting-instruction",
        },
        accepted: true,
      };
    }

    default:
      // رویداد ناشناخته (مثلاً تلاش مدل زبانی برای تغییر مسیر) صریحاً رد می‌شود.
      return reject(state, "رویداد اجرا ناشناخته است و پذیرفته نمی‌شود.");
  }
}
