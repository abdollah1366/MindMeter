/**
 * تحلیل جهت‌یابی (OrientationAnalyzer) — قطعی بر اساس زمینه‌ی تأییدشده‌ی جلسه.
 * مکان هرگز از IP استنتاج نمی‌شود؛ فقط place/context ثبت‌شده‌ی جلسه/روبریک.
 */

import { tokenizePersian } from "../../normalize-fa";
import { matchOrientationAnswer } from "../matching";
import type { AnalyzerContext, AnalyzerOutput } from "./types";

export default function orientationAnalyzer(ctx: AnalyzerContext): AnalyzerOutput {
  const rule = ctx.rubricItem?.rule;
  if (rule?.kind !== "orientation") {
    return {
      suggestedScore: null,
      confidenceBase: null,
      evidence: [{ feature: "rubric-targets-missing", value: true }],
      qualityFlags: [],
      detectedFeatures: {},
    };
  }
  const atDate = ctx.input.evaluatedAt ?? new Date();
  const expectedFromRubric =
    rule.orientationKind === "place" || rule.orientationKind === "city"
      ? (ctx.rubricItem?.expectedTokens ?? null)
      : null;
  const match = matchOrientationAnswer(rule.orientationKind, tokenizePersian(ctx.normalizedText), atDate, expectedFromRubric);
  if (match.matched === null) {
    return {
      suggestedScore: null,
      confidenceBase: null,
      evidence: [
        { feature: "rubric-targets-missing", value: true, detailFa: "پاسخ موردانتظار این قلم در روبریک/زمینه‌ی تأییدشده تعریف نشده است." },
        { feature: "orientation-reference-date", value: atDate.toISOString() },
      ],
      qualityFlags: [],
      detectedFeatures: { expectedTokens: match.expectedTokens, referenceDateIso: atDate.toISOString() },
    };
  }
  return {
    suggestedScore: match.matched ? ctx.input.maximumScore : 0,
    confidenceBase: 0.85,
    evidence: [
      { feature: "orientation-expected", value: match.expectedTokens.join("،") || null },
      { feature: "orientation-matched", value: match.matched },
      { feature: "orientation-reference-date", value: atDate.toISOString() },
      ...(ctx.input.orientationContext?.placeLabel
        ? [{ feature: "orientation-place-context", value: ctx.input.orientationContext.placeLabel }]
        : []),
      ...(ctx.input.orientationContext?.timezoneLabel
        ? [{ feature: "orientation-timezone", value: ctx.input.orientationContext.timezoneLabel }]
        : []),
    ],
    qualityFlags: [],
    detectedFeatures: {
      expectedTokens: match.expectedTokens,
      matched: match.matched,
      referenceDateIso: atDate.toISOString(),
      placeLabel: ctx.input.orientationContext?.placeLabel ?? null,
    },
  };
}
