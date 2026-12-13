/**
 * ماشین حالت جلسه‌ی MoCA (فاز ۱).
 *
 * قواعد کلیدی:
 *  - گذارهای نامعتبر صریحاً رد می‌شوند (assertTransition خطا می‌دهد).
 *  - پس از وقفه‌ی فنی، اگر وقفه بر اجرای استاندارد اثر گذاشته باشد جلسه برای
 *    بازبینی متخصص پرچم می‌خورد و خودکار «معتبر» فرض نمی‌شود.
 *  - FINALIZED و CANCELLED پایانی هستند.
 */

import type { MocaSessionStatus } from "./types";

export type { MocaSessionStatus };

const TRANSITIONS: Record<MocaSessionStatus, readonly MocaSessionStatus[]> = {
  CREATED: ["CONSENT_PENDING", "CANCELLED"],
  CONSENT_PENDING: ["READY", "CANCELLED"],
  READY: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["PAUSED", "TECHNICAL_INTERRUPTION", "COMPLETED", "CANCELLED"],
  PAUSED: ["IN_PROGRESS", "TECHNICAL_INTERRUPTION", "CANCELLED"],
  TECHNICAL_INTERRUPTION: ["IN_PROGRESS", "PAUSED", "PENDING_SPECIALIST_REVIEW", "CANCELLED"],
  COMPLETED: ["AI_PROCESSING", "PENDING_SPECIALIST_REVIEW"],
  AI_PROCESSING: ["PENDING_SPECIALIST_REVIEW"],
  PENDING_SPECIALIST_REVIEW: ["FINALIZED", "CANCELLED"],
  FINALIZED: [],
  CANCELLED: [],
};

export const MOCHA_TERMINAL_STATUSES: readonly MocaSessionStatus[] = ["FINALIZED", "CANCELLED"];

export function allowedNextMocaStatuses(from: MocaSessionStatus): readonly MocaSessionStatus[] {
  return TRANSITIONS[from];
}

export function canTransitionMocaSession(from: MocaSessionStatus, to: MocaSessionStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertMocaTransition(from: MocaSessionStatus, to: MocaSessionStatus): void {
  if (!canTransitionMocaSession(from, to)) {
    throw new Error(`Invalid MoCA session transition: ${from} -> ${to}`);
  }
}

export function isTerminalMocaStatus(status: MocaSessionStatus): boolean {
  return MOCHA_TERMINAL_STATUSES.includes(status);
}

/**
 * پس از وقفه‌ی فنی: فقط وقفه‌ای که بر اجرای استاندارد اثر گذاشته، نیازمند
 * بازبینی متخصص است؛ وقفه‌های بی‌اثر می‌توانند با ادامه‌ی اجرا بازیابی شوند.
 */
export function requiresSpecialistReviewAfterInterruption(affectedStandardAdministration: boolean): boolean {
  return affectedStandardAdministration === true;
}

/** آیا از وضعیت فعلی امکان بازگشت به اجرا (IN_PROGRESS) وجود دارد؟ */
export function canResumeMocaSession(from: MocaSessionStatus): boolean {
  return canTransitionMocaSession(from, "IN_PROGRESS");
}
