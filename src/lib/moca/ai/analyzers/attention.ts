/**
 * تحلیل توجه (AttentionAnalyzer) — قطعی و قانون‌محور.
 * توالی عددی (فراخنای ارقام)، هوشیاری شنیداری (ضربه‌ها) و تفریق زنجیره‌ای (serial-7).
 * اقلام بدون هدف روبریک پیشنهاد نمی‌سازند؛ زمان‌بندی‌ها فقط در biomarkers می‌مانند.
 */

import { normalizePersianText, tokenizePersian } from "../../normalize-fa";
import { matchNumericSequence } from "../matching";
import { evaluateToneTaps } from "../../attention-audio";
import type { AnalyzerContext, AnalyzerOutput } from "./types";

export function analyzeSerialSubtraction(start: number, step: number, recalled: readonly number[]): {
  correctSteps: number;
  firstMismatchIndex: number | null;
} {
  const expected = [start - step, start - step * 2, start - step * 3];
  let correctSteps = 0;
  let firstMismatchIndex: number | null = null;
  for (let i = 0; i < expected.length; i++) {
    if (recalled[i] === expected[i]) correctSteps++;
    else {
      firstMismatchIndex = i;
      break;
    }
  }
  return { correctSteps, firstMismatchIndex };
}

export default function attentionAnalyzer(ctx: AnalyzerContext): AnalyzerOutput {
  const rule = ctx.rubricItem?.rule;
  const text = ctx.normalizedText;
  const evidence: import("../types").AiEvidenceItem[] = [];
  const numbers = tokenizePersian(text).map((token) => Number(token)).filter((v) => Number.isFinite(v));

  if (rule?.kind === "numeric-sequence") {
    const expected = ctx.rubricItem?.expectedNumeric ?? [];
    if (!expected.length) {
      return { suggestedScore: null, confidenceBase: null, evidence: [{ feature: "rubric-targets-missing", value: true }], qualityFlags: [], detectedFeatures: {} };
    }
    const match = matchNumericSequence(expected, numbers);
    return {
      suggestedScore: match.exact ? ctx.input.maximumScore : 0,
      confidenceBase: 0.85,
      evidence: [
        { feature: "numeric-exact", value: match.exact },
        { feature: "numeric-correct-positions", value: match.correctPositions },
        { feature: "numeric-first-mismatch", value: match.firstMismatchIndex },
      ],
      qualityFlags: [],
      detectedFeatures: { expected, recalled: numbers, exact: match.exact },
    };
  }

  if (rule?.kind === "serial-subtraction") {
    const result = analyzeSerialSubtraction(rule.start, rule.step, numbers);
    return {
      suggestedScore: Math.min(ctx.input.maximumScore, result.correctSteps),
      confidenceBase: 0.85,
      evidence: [
        { feature: "serial-correct-steps", value: result.correctSteps },
        { feature: "serial-first-mismatch", value: result.firstMismatchIndex },
      ],
      qualityFlags: [],
      detectedFeatures: { start: rule.start, step: rule.step, recalled: numbers, ...result },
    };
  }

  if (ctx.input.itemKey === "vigilance-tap" && ctx.input.attentionTrace) {
    const trace = evaluateToneTaps(ctx.input.attentionTrace.tones, ctx.input.attentionTrace.taps);
    return {
      suggestedScore: null,
      confidenceBase: null,
      evidence: [
        { feature: "vigilance-hits", value: trace.hits },
        { feature: "vigilance-misses", value: trace.misses },
        { feature: "vigilance-false-alarms", value: trace.falseAlarms },
      ],
      qualityFlags: [],
      detectedFeatures: { hits: trace.hits, misses: trace.misses, falseAlarms: trace.falseAlarms, tapCount: trace.taps.length },
      biomarkersExtra: { vigilanceHits: trace.hits, vigilanceFalseAlarms: trace.falseAlarms },
    };
  }

  if (numbers.length) evidence.push({ feature: "attention-numbers-heard", value: numbers.join(",") });
  evidence.push({
    feature: "rubric-targets-missing",
    value: true,
    detailFa: "برای این قلم در روبریک نسخه‌ی فعلی هدف مجاز ثبت نشده است؛ پیشنهاد صادر نمی‌شود.",
  });
  return { suggestedScore: null, confidenceBase: null, evidence, qualityFlags: [], detectedFeatures: { numbers } };
}

export { normalizePersianText };
