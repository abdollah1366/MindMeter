/**
 * قرارداد خروجی ارزیابی هوش مصنوعی MoCA (فاز ۴).
 *
 * جداسازی قاطع (§5): standardScore در لایه‌ی هوش مصنوعی همیشه null است؛
 * فقط suggestedScore (پیشنهاد) تولید می‌شود و تا تأیید متخصص هیچ اثری بر
 * نمره‌ی استاندارد ندارد. specialistScore در MocaAiEvaluation ذخیره می‌شود.
 * biomarkers دیجیتال آزمایشی کاملاً جدا نگه داشته می‌شوند و هرگز خودکار
 * وارد نمره‌ی استاندارد نمی‌شوند.
 */

import type { AudioQualityReport } from "../audio-quality";
import type { MocaStroke } from "../drawing";
import type { MocaTranscriptionWord } from "../stt";
import type { AuditoryTone, ToneTap } from "../attention-audio";
import type { MocaDomainKey } from "../types";

export const AI_MODEL_VERSION = "moca-rule-engine-0.1.0";

/** ورودی یکپارچه‌ی خط لوله‌ی ارزیابی (در types است تا تحلیل‌گرها به pipeline وابسته نباشند). */
export type AiEvaluationInput = {
  itemKey: string;
  domain: MocaDomainKey;
  maximumScore: number;
  sessionId?: string | null;
  missing?: boolean;
  drawingStrokes?: readonly MocaStroke[] | null;
  transcriptOriginal?: string | null;
  transcriptNormalized?: string | null;
  transcriptionWords?: readonly MocaTranscriptionWord[] | null;
  transcriptionConfidence?: number | null;
  responseLatencyMs?: number | null;
  audioDurationMs?: number | null;
  audioQuality?: AudioQualityReport | null;
  cueLevel?: "spontaneous" | "category" | "multiple-choice" | null;
  evaluatedAt?: Date;
  /** تلاش‌های یادگیری ثبت فوری (برای MemoryAnalyzer). */
  trialTranscripts?: readonly string[] | null;
  /** یادآوری خودانگیخته/با سرنخ جداگانه (برای MemoryAnalyzer). */
  spontaneousTranscript?: string | null;
  cuedTranscript?: string | null;
  /** ضربه‌های اتصال نقطه و نقاط تعریف‌شده (TrailMakingAnalyzer). */
  pointTaps?: readonly { pointId: string; x: number; y: number; tMs: number }[] | null;
  trailPoints?: readonly { id: string; x: number; y: number }[] | null;
  /** ردیابی توجه شنیداری (AttentionAnalyzer). */
  attentionTrace?: { tones: readonly AuditoryTone[]; taps: readonly ToneTap[] } | null;
  /** زمینه‌ی تأییدشده‌ی جهت‌یابی (هرگز از IP استنتاج نمی‌شود). */
  orientationContext?: { placeLabel?: string | null; timezoneLabel?: string | null } | null;
};

export type AiEvidenceItem = {
  feature: string;
  value: number | string | boolean | null;
  detailFa?: string;
};

export type AiEvaluationResult = {
  itemId: string;
  domain: MocaDomainKey;
  /** جلسه‌ی مربوط (در صورت اتصال به اجرای واقعی)؛ در دمو null است. */
  sessionId?: string | null;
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
  /** ویژگی‌های استخراج‌شده‌ی خام تحلیل‌گر (برای overlay و بازبینی متخصص). */
  detectedFeatures: Record<string, unknown>;
  /** مدت پردازش همین ارزیابی (ms)؛ توسط لایه‌ی سرور ثبت می‌شود. */
  processingDurationMs?: number | null;
  /** همیشه null در لایه‌ی AI: نمره‌ی استاندارد فقط ازcomputeMocaResult + تأیید متخصص می‌آید. */
  standardScore: null;
};

export type AiEvaluationJson = {
  session_id: string | null;
  item_id: string;
  domain_id: MocaDomainKey;
  suggested_score: number | null;
  maximum_score: number;
  confidence: number | null;
  evaluation_status: "pending_review";
  evidence: AiEvidenceItem[];
  detected_features: Record<string, unknown>;
  experimental_metrics: Record<string, number | string | boolean | null>;
  quality_flags: string[];
  requires_specialist_review: true;
  model_version: string;
  rubric_version: string;
  processing_duration_ms: number | null;
  domain: MocaDomainKey;
  biomarkers: Record<string, number | string | boolean | null>;
};

/** تبدیل به شکل دقیق JSON موردنیاز مشخصات (§14) به‌همراه biomarkers جدا. */
export function toAiEvaluationJson(result: AiEvaluationResult): AiEvaluationJson {
  return {
    session_id: result.sessionId ?? null,
    item_id: result.itemId,
    domain_id: result.domain,
    suggested_score: result.suggestedScore,
    maximum_score: result.maximumScore,
    confidence: result.confidence,
    evaluation_status: "pending_review",
    evidence: result.evidence,
    detected_features: result.detectedFeatures ?? {},
    experimental_metrics: result.biomarkers,
    quality_flags: result.qualityFlags,
    requires_specialist_review: true,
    model_version: result.modelVersion,
    rubric_version: result.rubricVersion,
    processing_duration_ms: result.processingDurationMs ?? null,
    domain: result.domain,
    biomarkers: result.biomarkers,
  };
}
