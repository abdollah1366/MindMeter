/**
 * موتور بازبینی بالینی (ClinicalReviewEngine) — قواعد خالص تصمیم متخصص.
 *
 * تغییر نمره نسبت به پیشنهاد AI بدون دلیل ثبت‌شده پذیرفته نمی‌شود؛
 * نمره خارج از بازه‌ی قلم رد می‌شود؛ خروجی AI پیش از ذخیره اعتبارسنجی می‌شود.
 */

import type { AiEvaluationResult } from "./types";

export type ReviewDecision = "approve" | "reject" | "unresolved";

export type ReviewDecisionResult =
  | { ok: true; status: "APPROVED" | "REJECTED" | "UNRESOLVED"; finalScore: number | null }
  | { ok: false; errors: string[] };

export function validateReviewDecision(input: {
  decision: ReviewDecision;
  suggestedScore: number | null;
  specialistScore: number | null;
  maximumScore: number;
  note?: string | null;
}): ReviewDecisionResult {
  const errors: string[] = [];
  const note = (input.note ?? "").trim();
  if (input.decision === "reject") return { ok: true, status: "REJECTED", finalScore: null };
  if (input.decision === "unresolved") return { ok: true, status: "UNRESOLVED", finalScore: null };

  // approve
  const finalScore = input.specialistScore ?? input.suggestedScore;
  if (finalScore === null) errors.push("برای تأیید، نمره‌ی متخصص باید ثبت شود؛ پیشنهاد AI وجود ندارد.");
  else if (!Number.isInteger(finalScore) || finalScore < 0 || finalScore > input.maximumScore) {
    errors.push(`نمره باید عدد صحیح بین ۰ تا ${input.maximumScore} باشد.`);
  }
  if (finalScore !== null && input.suggestedScore !== null && finalScore !== input.suggestedScore && !note) {
    errors.push("تغییر نمره نسبت به پیشنهاد AI نیازمند ثبت دلیل است.");
  }
  if (finalScore !== null && input.suggestedScore === null && !note) {
    errors.push("ثبت نمره بدون پیشنهاد AI نیازمند یادداشت متخصص است.");
  }
  return errors.length ? { ok: false, errors } : { ok: true, status: "APPROVED", finalScore };
}

/** اعتبارسنجی خروجی AI پیش از ذخیره: بازه، اطمینان، و الزام بازبینی. */
export function validateAiEvaluationResult(result: AiEvaluationResult): string[] {
  const errors: string[] = [];
  if (result.suggestedScore !== null) {
    if (!Number.isFinite(result.suggestedScore) || result.suggestedScore < 0 || result.suggestedScore > result.maximumScore) {
      errors.push("suggested_score خارج از بازه‌ی مجاز قلم است.");
    }
  }
  if (result.confidence !== null && (!Number.isFinite(result.confidence) || result.confidence < 0 || result.confidence > 0.95)) {
    errors.push("confidence باید بین ۰ تا ۰٫۹۵ یا null باشد.");
  }
  if (result.requiresSpecialistReview !== true) errors.push("requires_specialist_review باید true باشد.");
  if (result.standardScore !== null) errors.push("standardScore در لایه‌ی AI همیشه null است.");
  if (!Array.isArray(result.evidence)) errors.push("evidence باید آرایه باشد.");
  return errors;
}
