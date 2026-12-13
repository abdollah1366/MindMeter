/**
 * تحلیل انتزاع (AbstractionAnalyzer) — طبقه‌بندی شواهد با روبریک مجاز.
 *
 * پاسخ فقط بر اساس گروه‌های کلیدواژه‌ی روبریکِ نسخه‌ی مجاز طبقه‌بندی می‌شود
 * (انتزاعی/عینی/مبهم). رابط شباهت معنایی (embedding) تعریف شده ولی پیش‌فرض
 * null برمی‌گرداند؛ هیچ آستانه‌ی شباهتی هرگز قاعده‌ی نمره‌دهی بالینی نیست.
 */

import { normalizePersianText, tokenizePersian } from "../../normalize-fa";
import type { AnalyzerContext, AnalyzerOutput } from "./types";

export interface SemanticSimilarityProvider {
  readonly id: string;
  similarity(a: string, b: string): Promise<number | null>;
}

/** پیش‌فرض: بدون مدل معنایی محلی پیکربندی‌شده، شباهتی ساخته نمی‌شود. */
export const NullSemanticSimilarityProvider: SemanticSimilarityProvider = {
  id: "none",
  async similarity() {
    return null;
  },
};

export type AbstractionCategory = "abstract-candidate" | "concrete-candidate" | "ambiguous" | "no-rubric-targets";

export function classifyAbstraction(input: {
  normalizedText: string;
  abstractionKeywords?: readonly string[][];
  concreteExamples?: readonly string[];
}): { category: AbstractionCategory; matchedAbstractGroups: number; matchedConcrete: string[] } {
  const text = normalizePersianText(input.normalizedText);
  const tokens = new Set(tokenizePersian(text));
  const groups = input.abstractionKeywords ?? [];
  if (!groups.length && !(input.concreteExamples?.length)) {
    return { category: "no-rubric-targets", matchedAbstractGroups: 0, matchedConcrete: [] };
  }
  let matchedAbstractGroups = 0;
  for (const group of groups) {
    const hits = group.map((k) => normalizePersianText(k)).filter((k) => k && (text.includes(k) || tokens.has(k)));
    if (hits.length) matchedAbstractGroups++;
  }
  const concreteHits = (input.concreteExamples ?? [])
    .map((example) => normalizePersianText(example))
    .filter((example) => example && text.includes(example));
  const category: AbstractionCategory =
    matchedAbstractGroups > 0 && concreteHits.length === 0
      ? "abstract-candidate"
      : concreteHits.length > 0 && matchedAbstractGroups === 0
        ? "concrete-candidate"
        : "ambiguous";
  return { category, matchedAbstractGroups, matchedConcrete: concreteHits };
}

export default function abstractionAnalyzer(ctx: AnalyzerContext): AnalyzerOutput {
  const result = classifyAbstraction({
    normalizedText: ctx.normalizedText,
    abstractionKeywords: ctx.rubricItem?.abstractionKeywords,
    concreteExamples: ctx.rubricItem?.concreteExamples,
  });
  const rule = ctx.rubricItem?.rule;
  const keywordHits =
    rule?.kind === "keyword-match"
      ? rule.keywords.filter((keyword) => ctx.tokens.includes(normalizePersianText(keyword)))
      : [];
  return {
    suggestedScore:
      rule?.kind === "keyword-match" ? Math.min(ctx.input.maximumScore, keywordHits.length) : null,
    confidenceBase: rule?.kind === "keyword-match" ? 0.8 : null,
    evidence: [
      { feature: "abstraction-category", value: result.category },
      { feature: "abstraction-abstract-groups", value: result.matchedAbstractGroups },
      { feature: "abstraction-concrete-hits", value: result.matchedConcrete.join("،") || null },
      { feature: "semantic-similarity", value: null, detailFa: "مدل معنایی پیکربندی نشده است؛ شباهت ساخته نمی‌شود و آستانه‌ای اعمال نمی‌شود." },
    ],
    qualityFlags: result.category === "ambiguous" ? ["abstraction-ambiguous"] : [],
    detectedFeatures: { ...result, semanticSimilarity: null },
  };
}
