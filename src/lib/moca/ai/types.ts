/**
 * قرارداد خروجی ارزیابی هوش مصنوعی MoCA (فاز ۴).
 *
 * جداسازی قاطع (§5): standardScore در لایه‌ی هوش مصنوعی همیشه null است؛
 * فقط suggestedScore (پیشنهاد) تولید می‌شود و تا تأیید متخصص هیچ اثری بر
 * نمره‌ی استاندارد ندارد. specialistScore در MocaAiEvaluation ذخیره می‌شود.
 * biomarkers دیجیتال آزمایشی کاملاً جدا نگه داشته می‌شوند و هرگز خودکار
 * وارد نمره‌ی استاندارد نمی‌شوند.
 */

import type { MocaDomainKey } from "../types";

export const AI_MODEL_VERSION = "moca-rule-engine-0.1.0";

export type AiEvidenceItem = {
  feature: string;
  value: number | string | boolean | null;
  detailFa?: string;
};

export type AiEvaluationResult = {
  itemId: string;
  domain: MocaDomainKey;
  /** پیشنهاد هوش مصنوعی؛ null یعنی شواهد/قواعد کافی برای پیشنهاد وجود ندارد. */
  suggestedScore: number | null;
  maximumScore: number;
  /** اطمینان Heuristic بین ۰٫۳ تا ۰٫۹۵ یا null — هرگز قطعیت بالینی نیست. */
  confidence: number | null;
  evidence: AiEvidenceItem[];
  qualityFlags: string[];
  /** در فاز ۴ همیشه true: نهایی‌سازی فقط با متخصص. */
  requiresSpecialistReview: true;
  modelVersion: string;
  rubricVersion: string;
  /** شاخص‌های دیجیتال آزمایشی — جدا از نمره‌ی استاندارد. */
  biomarkers: Record<string, number | string | boolean | null>;
  /** همیشه null در لایه‌ی AI: نمره‌ی استاندارد فقط ازcomputeMocaResult + تأیید متخصص می‌آید. */
  standardScore: null;
};

export type AiEvaluationJson = {
  item_id: string;
  suggested_score: number | null;
  maximum_score: number;
  confidence: number | null;
  evidence: AiEvidenceItem[];
  quality_flags: string[];
  requires_specialist_review: true;
  model_version: string;
  rubric_version: string;
  domain: MocaDomainKey;
  biomarkers: Record<string, number | string | boolean | null>;
};

/** تبدیل به شکل دقیق JSON موردنیاز مشخصات (§6) به‌همراه biomarkers جدا. */
export function toAiEvaluationJson(result: AiEvaluationResult): AiEvaluationJson {
  return {
    item_id: result.itemId,
    suggested_score: result.suggestedScore,
    maximum_score: result.maximumScore,
    confidence: result.confidence,
    evidence: result.evidence,
    quality_flags: result.qualityFlags,
    requires_specialist_review: true,
    model_version: result.modelVersion,
    rubric_version: result.rubricVersion,
    domain: result.domain,
    biomarkers: result.biomarkers,
  };
}
