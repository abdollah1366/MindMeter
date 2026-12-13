/**
 * خط لوله‌ی ارزیابی هوش مصنوعی MoCA (فاز ۴) — ماژولار و قطعی.
 *
 * ورودی هر قلم (پاسخ خام/رونویسی/ضربه‌های نقاشی) ابتدا به ویژگی‌های چندوجهی
 * تبدیل می‌شود (نقاشی، گفتار، حافظه، جهت‌یابی)، سپس فقط قواعد روبریک نسخه‌ی
 * مجاز (rubric.ts) پیشنهاد نمره می‌سازند. خروجی همیشه requiresSpecialistReview
 * است؛ standardScore در این لایه همیشه null می‌ماند و biomarkers فقط پروفایل
 * آزمایشی‌اند. پاسخ غایب هرگز ساخته نمی‌شود (سکوت = بدون پیشنهاد، با پرچم).
 */

import type { AudioQualityReport } from "../audio-quality";
import type { MocaStroke } from "../drawing";
import { normalizePersianText, tokenizePersian } from "../normalize-fa";
import type { MocaDomainKey } from "../types";
import { assessTranscription, type MocaTranscriptionWord } from "../stt";
import { analyzeDrawing, type DrawingFeatures } from "./features-drawing";
import { analyzeSpeech, type SpeechFeatures } from "./features-speech";
import { matchMemoryResponse, matchNumericSequence, matchOrientationAnswer } from "./matching";
import { computeBiomarkers } from "./biomarkers";
import { DEMO_MOKA_RUBRIC, rubricItemFor, type MocaRubric } from "./rubric";
import { AI_MODEL_VERSION, type AiEvaluationInput, type AiEvaluationResult, type AiEvidenceItem } from "./types";
import { pickAnalyzer } from "./analyzers/index";

export type { AiEvaluationInput };

function confidenceFrom(base: number, penalties: number[]): number {
  const value = base - penalties.reduce((sum, penalty) => sum + penalty, 0);
  return Math.min(0.95, Math.max(0.3, Math.round(value * 100) / 100));
}

export function evaluateItem(
  input: AiEvaluationInput,
  rubric: MocaRubric = DEMO_MOKA_RUBRIC,
): AiEvaluationResult {
  const rubricItem = rubricItemFor(rubric, input.itemKey);
  const rule = rubricItem?.rule ?? { kind: "none" as const };
  const maximumScore = input.maximumScore;
  const evidence: AiEvidenceItem[] = [];
  const qualityFlags: string[] = [];
  let drawing: DrawingFeatures | null = null;
  let speech: SpeechFeatures | null = null;
  let suggestedScore: number | null = null;
  let confidence: number | null = null;
  let detectedFeatures: Record<string, unknown> = {};
  let biomarkersExtra: Record<string, number | string | boolean | null> = {};
  const penalties: number[] = [];

  const hasDrawing = input.drawingStrokes !== null && input.drawingStrokes !== undefined;
  const hasTranscript = Boolean(input.transcriptOriginal?.trim() || input.transcriptNormalized?.trim());

  if (input.missing) {
    evidence.push({ feature: "response-missing", value: true, detailFa: "پاسخی برای این قلم ثبت نشده است؛ پیشنهاد ساخته نمی‌شود." });
    qualityFlags.push("response-missing");
  } else {
    if (hasDrawing) {
      drawing = analyzeDrawing(input.drawingStrokes ?? []);
      evidence.push(
        { feature: "drawing-stroke-count", value: drawing.drawStrokeCount },
        { feature: "drawing-duration-ms", value: drawing.durationMs },
        { feature: "drawing-pauses", value: drawing.pauseCount },
        { feature: "drawing-corrections", value: drawing.erasureCount },
        { feature: "drawing-path-length", value: drawing.totalPathLength },
      );
      for (const deviation of drawing.structuralDeviations) {
        qualityFlags.push(deviation);
        evidence.push({ feature: "drawing-deviation", value: deviation });
      }
      if (!drawing.drawStrokeCount) penalties.push(0.2);
    }

    if (hasTranscript || input.transcriptionWords?.length) {
      const normalized = input.transcriptNormalized ?? (input.transcriptOriginal ? normalizePersianText(input.transcriptOriginal) : "");
      speech = analyzeSpeech({
        transcriptNormalized: normalized,
        transcriptOriginal: input.transcriptOriginal ?? null,
        words: input.transcriptionWords ?? null,
        durationMs: input.audioDurationMs ?? null,
        responseLatencyMs: input.responseLatencyMs ?? null,
        audioQuality: input.audioQuality ?? null,
      });
      evidence.push(
        { feature: "speech-word-count", value: speech.totalWordCount },
        { feature: "speech-unique-words", value: speech.uniqueWordCount },
        { feature: "speech-repetitions", value: speech.adjacentRepetitionCount },
        { feature: "speech-pauses", value: speech.pauseCount },
      );
      if (speech.latencyMs !== null) evidence.push({ feature: "speech-latency-ms", value: speech.latencyMs });

      if (input.transcriptionConfidence !== null && input.transcriptionConfidence !== undefined) {
        const assessed = assessTranscription(
          {
            text: input.transcriptOriginal ?? "",
            words: (input.transcriptionWords ?? []) as MocaTranscriptionWord[],
            confidence: input.transcriptionConfidence,
            provider: "pipeline-input",
            model: null,
            durationMs: input.audioDurationMs ?? 0,
            language: "fa-IR",
          },
          input.itemKey,
        );
        if (assessed.lowConfidence) {
          qualityFlags.push("low-transcription-confidence");
          penalties.push(0.3);
          evidence.push({ feature: "transcription-confidence", value: input.transcriptionConfidence, detailFa: "اعتماد رونویسی پایین است؛ پیشنهاد نیازمند کنترل گوش‌دادن متخصص است." });
        }
      }
      if (speech.lowTranscriptionConfidence) {
        if (!qualityFlags.includes("low-transcription-confidence")) qualityFlags.push("low-transcription-confidence");
        penalties.push(0.15);
      }
    }

    if (input.audioQuality) {
      for (const flag of input.audioQuality.flags) {
        if (!qualityFlags.includes(flag)) qualityFlags.push(flag);
      }
      if (input.audioQuality.flags.includes("excessive-noise")) penalties.push(0.15);
    }

    // --- تحلیل‌گر اختصاصی قلم (فاز ۴ دیجیتال)؛ در صورت وجود، مسیر پیشنهاد را او می‌سازد ---
    let analyzerHandled = false;
    const analyzer = pickAnalyzer(input.itemKey, input.domain);
    if (analyzer) {
      const analyzerText =
        input.transcriptNormalized ?? (input.transcriptOriginal ? normalizePersianText(input.transcriptOriginal) : "");
      const out = analyzer({
        input,
        rubricItem,
        normalizedText: analyzerText,
        tokens: tokenizePersian(analyzerText),
      });
      evidence.push(...out.evidence);
      for (const flag of out.qualityFlags) {
        if (!qualityFlags.includes(flag)) qualityFlags.push(flag);
      }
      detectedFeatures = out.detectedFeatures;
      biomarkersExtra = out.biomarkersExtra ?? {};
      if (maximumScore === 0) {
        suggestedScore = null;
        confidence = null;
      } else if (out.suggestedScore !== null) {
        suggestedScore = out.suggestedScore;
        confidence = out.confidenceBase !== null ? confidenceFrom(out.confidenceBase, penalties) : null;
      }
      analyzerHandled = true;
    }

    // --- پیشنهاد فقط از روبریک نسخه‌ی مجاز (مسیر عمومی برای قلم‌های بدون تحلیل‌گر اختصاصی) ---
    if (analyzerHandled) {
      // تحلیل‌گر اختصاصی قبلاً شواهد و پیشنهاد را ساخته است.
    } else if (maximumScore === 0) {
      evidence.push({ feature: "registration-not-scored", value: true, detailFa: "ثبت فوری نمره ندارد؛ پیشنهاد صادر نمی‌شود." });
    } else if (rule.kind === "memory-match") {
      const expected = rubricItem?.expectedTokens ?? [];
      if (!expected.length) {
        evidence.push({ feature: "rubric-targets-missing", value: true, detailFa: "اهداف حافظه در روبریک این نسخه تعریف نشده‌اند." });
      } else {
        const recalled = tokenizePersian(input.transcriptNormalized ?? (input.transcriptOriginal ? normalizePersianText(input.transcriptOriginal) : ""));
        const match = matchMemoryResponse(expected, recalled);
        suggestedScore = Math.min(maximumScore, match.correctCount);
        confidence = confidenceFrom(0.85, penalties);
        evidence.push(
          { feature: "memory-correct-count", value: match.correctCount },
          { feature: "memory-missed", value: match.missedTokens.join("،") || null },
          { feature: "memory-extra", value: match.extraTokens.join("،") || null },
          { feature: "memory-order-preserved", value: match.orderPreserved },
        );
        if (input.cueLevel && input.cueLevel !== "spontaneous") {
          evidence.push({ feature: "cue-level", value: input.cueLevel, detailFa: "این پیشنهاد مربوط به پاسخ با سرنخ است و جدا از خودانگیخته گزارش می‌شود." });
        }
      }
    } else if (rule.kind === "keyword-match") {
      const text = input.transcriptNormalized ?? (input.transcriptOriginal ? normalizePersianText(input.transcriptOriginal) : "");
      const tokens = new Set(tokenizePersian(text));
      const hits = rule.keywords.filter((keyword) => tokens.has(normalizePersianText(keyword)));
      suggestedScore = Math.min(maximumScore, hits.length);
      confidence = confidenceFrom(0.8, penalties);
      evidence.push({ feature: "keyword-hits", value: hits.join("،") || null });
    } else if (rule.kind === "numeric-sequence") {
      const expected = rubricItem?.expectedNumeric ?? [];
      if (!expected.length) {
        evidence.push({ feature: "rubric-targets-missing", value: true, detailFa: "توالی عددی هدف در روبریک این نسخه تعریف نشده است." });
      } else {
        const text = input.transcriptNormalized ?? (input.transcriptOriginal ? normalizePersianText(input.transcriptOriginal) : "");
        const recalled = tokenizePersian(text).map((token) => Number(token)).filter((value) => Number.isFinite(value));
        const match = matchNumericSequence(expected, recalled);
        suggestedScore = match.exact ? maximumScore : 0;
        confidence = confidenceFrom(0.85, penalties);
        evidence.push(
          { feature: "numeric-exact", value: match.exact },
          { feature: "numeric-correct-positions", value: match.correctPositions },
          { feature: "numeric-first-mismatch", value: match.firstMismatchIndex },
        );
      }
    } else if (rule.kind === "unique-count-threshold") {
      if (speech) {
        suggestedScore = speech.uniqueWordCount >= rule.threshold ? maximumScore : 0;
        confidence = confidenceFrom(0.8, penalties);
        evidence.push({ feature: "fluency-unique-count", value: speech.uniqueWordCount, detailFa: `آستانه‌ی روبریک: ${rule.threshold} واژه‌ی یکتا` });
      } else {
        evidence.push({ feature: "no-speech-evidence", value: true });
      }
    } else if (rule.kind === "orientation") {
      const text = input.transcriptNormalized ?? (input.transcriptOriginal ? normalizePersianText(input.transcriptOriginal) : "");
      const answerTokens = tokenizePersian(text);
      const expectedFromRubric =
        rule.orientationKind === "place" || rule.orientationKind === "city"
          ? (rubricItem?.expectedTokens ?? null)
          : null;
      const match = matchOrientationAnswer(rule.orientationKind, answerTokens, input.evaluatedAt ?? new Date(), expectedFromRubric);
      if (match.matched === null) {
        evidence.push({ feature: "rubric-targets-missing", value: true, detailFa: "پاسخ موردانتظار این قلم در روبریک تعریف نشده است." });
      } else {
        suggestedScore = match.matched ? maximumScore : 0;
        confidence = confidenceFrom(0.85, penalties);
        evidence.push(
          { feature: "orientation-expected", value: match.expectedTokens.join("،") || null },
          { feature: "orientation-matched", value: match.matched },
        );
      }
    } else {
      evidence.push({ feature: "rubric-targets-missing", value: true, detailFa: "برای این قلم در روبریک نسخه‌ی فعلی هدف/کلیدواژه‌ی مجاز ثبت نشده است؛ پیشنهاد صادر نمی‌شود." });
    }
  }

  return {
    itemId: input.itemKey,
    sessionId: input.sessionId ?? null,
    domain: input.domain,
    suggestedScore,
    maximumScore,
    confidence: suggestedScore === null ? null : confidence,
    evidence,
    qualityFlags,
    requiresSpecialistReview: true,
    modelVersion: AI_MODEL_VERSION,
    rubricVersion: rubric.rubricVersion,
    biomarkers: { ...computeBiomarkers({ drawing, speech }), ...biomarkersExtra },
    detectedFeatures,
    standardScore: null,
  };
}

/* ---------------- تجمیع نمرات تأییدشده‌ی متخصص ---------------- */

export type ApprovedItemScore = {
  itemKey: string;
  domain: MocaDomainKey;
  maxScore: number;
  score: number | null;
};

export type DomainAggregation = {
  domains: Partial<Record<Exclude<MocaDomainKey, "registration">, { score: number | null; missingCount: number }>>;
  missingItems: string[];
};

/**
 * تبدیل نمرات تأییدشده‌ی قلم‌ها به ورودی حوزه‌های موتور استاندارد فاز ۱.
 * هر حوزه‌ای که قلم غایب داشته باشد ناقص می‌ماند (score=null)؛ هیچ غایبی صفر نمی‌شود.
 */
export function aggregateApprovedScores(items: readonly ApprovedItemScore[]): DomainAggregation {
  const missingItems = items.filter((item) => item.score === null && item.maxScore > 0).map((item) => item.itemKey);
  const domains: DomainAggregation["domains"] = {};
  const scored = items.filter((item) => item.domain !== "registration");
  const domainKeys = [...new Set(scored.map((item) => item.domain))] as Exclude<MocaDomainKey, "registration">[];
  for (const domain of domainKeys) {
    const domainItems = scored.filter((item) => item.domain === domain);
    const missingCount = domainItems.filter((item) => item.score === null).length;
    domains[domain] = {
      score: missingCount ? null : domainItems.reduce((sum, item) => sum + (item.score ?? 0), 0),
      missingCount,
    };
  }
  return { domains, missingItems };
}
