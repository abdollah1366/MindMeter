/**
 * ماشین حالت زمان‌اجرای هر تکلیف کلامی (فاز ۳ دیجیتال) — نسخه‌دار و قطعی.
 *
 * این لایه‌ی «اجرا» زیر کنترلر پروتکل (controller.ts) کار می‌کند: کنترلر
 * ترتیب و پرچم‌ها را نگه می‌دارد؛ ماشین زمان‌اجرا فقط وضعیت لحظه‌ای هر
 * قلم را مدیریت می‌کند (پخش دستور ← انتظار پاسخ ← ضبط ← پردازش ناهمگن ←
 * تکمیل/خطای فنی). هیچ گذار نامجازی پذیرفته نمی‌شود و پردازش (رونویسی)
 * هرگز زمان‌بندی اجرا را تغییر نمی‌دهد.
 */

export const TASK_RUNTIME_VERSION = "verbal-runtime-1";

export const TASK_RUNTIME_STATES = [
  "WAITING",
  "PLAYING_INSTRUCTION",
  "WAITING_FOR_RESPONSE",
  "RECORDING",
  "RESPONSE_CAPTURED",
  "PROCESSING",
  "TASK_COMPLETED",
  "TECHNICAL_ERROR",
  "SPECIALIST_REVIEW_REQUIRED",
] as const;

export type MocaTaskRuntimeState = (typeof TASK_RUNTIME_STATES)[number];

export type MocaTaskRuntimeEvent =
  | { type: "INSTRUCTION_PLAY_STARTED" }
  | { type: "INSTRUCTION_PLAY_ENDED" }
  | { type: "RECORDING_STARTED" }
  | { type: "RECORDING_STOPPED" }
  | { type: "RESPONSE_SUBMITTED" }
  | { type: "TEXT_RESPONSE_SUBMITTED" }
  | { type: "PROCESSING_COMPLETED" }
  | { type: "PROCESSING_FAILED" }
  | { type: "TECHNICAL_FAILURE" }
  | { type: "REQUIRE_REVIEW" }
  | { type: "SPECIALIST_ACKNOWLEDGED" }
  | { type: "RESET" };

const TRANSITIONS: Record<MocaTaskRuntimeState, readonly MocaTaskRuntimeState[]> = {
  WAITING: ["PLAYING_INSTRUCTION", "SPECIALIST_REVIEW_REQUIRED"],
  PLAYING_INSTRUCTION: ["PLAYING_INSTRUCTION", "WAITING_FOR_RESPONSE", "SPECIALIST_REVIEW_REQUIRED"],
  WAITING_FOR_RESPONSE: ["PLAYING_INSTRUCTION", "RECORDING", "RESPONSE_CAPTURED", "PROCESSING", "SPECIALIST_REVIEW_REQUIRED"],
  RECORDING: ["RESPONSE_CAPTURED", "SPECIALIST_REVIEW_REQUIRED"],
  RESPONSE_CAPTURED: ["PROCESSING"],
  PROCESSING: ["TASK_COMPLETED", "TECHNICAL_ERROR"],
  TASK_COMPLETED: [],
  TECHNICAL_ERROR: ["SPECIALIST_REVIEW_REQUIRED"],
  SPECIALIST_REVIEW_REQUIRED: ["WAITING"],
};

const EVENT_TARGETS: Record<MocaTaskRuntimeEvent["type"], MocaTaskRuntimeState | null> = {
  INSTRUCTION_PLAY_STARTED: "PLAYING_INSTRUCTION",
  INSTRUCTION_PLAY_ENDED: "WAITING_FOR_RESPONSE",
  RECORDING_STARTED: "RECORDING",
  RECORDING_STOPPED: "RESPONSE_CAPTURED",
  RESPONSE_SUBMITTED: "PROCESSING",
  TEXT_RESPONSE_SUBMITTED: "PROCESSING",
  PROCESSING_COMPLETED: "TASK_COMPLETED",
  PROCESSING_FAILED: "TECHNICAL_ERROR",
  TECHNICAL_FAILURE: "SPECIALIST_REVIEW_REQUIRED",
  REQUIRE_REVIEW: "SPECIALIST_REVIEW_REQUIRED",
  SPECIALIST_ACKNOWLEDGED: "WAITING",
  RESET: null,
};

export type MocaTaskRuntimeTransition = { state: MocaTaskRuntimeState; accepted: boolean; reasonFa?: string };

export function createTaskRuntime(): MocaTaskRuntimeState {
  return "WAITING";
}

export function transitionTaskRuntime(
  state: MocaTaskRuntimeState,
  event: MocaTaskRuntimeEvent,
): MocaTaskRuntimeTransition {
  if (event.type === "RESET") return { state: "WAITING", accepted: true };
  const target = EVENT_TARGETS[event.type];
  if (!target) return { state, accepted: false, reasonFa: "رویداد زمان‌اجرا ناشناخته است." };
  if (!TRANSITIONS[state].includes(target)) {
    return { state, accepted: false, reasonFa: "این اقدام در وضعیت فعلی تکلیف ممکن نیست." };
  }
  return { state: target, accepted: true };
}

export function canSubmitResponseFromRuntimeState(state: MocaTaskRuntimeState): boolean {
  return state === "RECORDING" || state === "WAITING_FOR_RESPONSE";
}
