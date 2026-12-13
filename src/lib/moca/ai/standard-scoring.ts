/**
 * موتور نمره‌دهی استاندارد ۳۰ نمره‌ای (فاز ۴ دیجیتال) — روی موتور فاز ۱ ساخته شده است.
 *
 * ورودی فقط نمرات تأییدشده‌ی متخصص (یا ثبت‌شده‌ی پاسخ) است. مجموع پیشنهادی AI
 * و مجموع تأییدشده جدا گزارش می‌شوند. تا وقتی قلمی حل‌نشده مانده، مجموع نهایی
 * ساخته نمی‌شود (raw=null) — هیچ برش تشخیصی یا طبقه‌ی شدتی اختراع نمی‌شود.
 */

import { computeMocaResult, type MocaDomainResult, type MocaScoringConfig } from "../scoring";
import { aggregateApprovedScores, type ApprovedItemScore } from "./pipeline";

export type StandardScoringStatus = "complete" | "incomplete-unresolved";

export type StandardScoringResult = {
  domains: MocaDomainResult[];
  rawTotalScore: number | null;
  educationAdjustment: number;
  adjustedTotalScore: number | null;
  /** جمع پیشنهادهای AI فقط وقتی همه‌ی اقلام نمره‌ی پیشنهادی دارند؛ وگرنه null (هرگز مجموع جزئی). */
  aiSuggestedTotal: number | null;
  /** همان نمره‌ی خام استاندارد وقتی کامل است؛ وگرنه null. فیلد ذخیره‌سازی جدا از خام است. */
  specialistApprovedTotal: number | null;
  scoringStatus: StandardScoringStatus;
  unresolvedItems: string[];
};

export function buildStandardScoringResult(input: {
  items: readonly (ApprovedItemScore & { aiSuggestedScore?: number | null })[];
  educationYears: number | null;
  config: MocaScoringConfig;
}): StandardScoringResult | { errors: string[] } {
  const aggregated = aggregateApprovedScores(input.items);
  const computed = computeMocaResult({
    domains: Object.fromEntries(
      Object.entries(aggregated.domains).map(([domain, value]) => [
        domain,
        { score: value.score, missingCount: value.missingCount },
      ]),
    ) as never,
    educationYears: input.educationYears,
    config: input.config,
  });
  if (!computed.ok) return { errors: computed.errors };

  const scoredItems = input.items.filter((item) => item.maxScore > 0);
  const aiSuggestedTotal =
    scoredItems.length > 0 && scoredItems.every((item) => item.aiSuggestedScore !== null && item.aiSuggestedScore !== undefined)
      ? Math.min(30, scoredItems.reduce((sum, item) => sum + (item.aiSuggestedScore ?? 0), 0))
      : null;

  return {
    domains: computed.value.domains,
    rawTotalScore: computed.value.rawTotalScore,
    educationAdjustment: computed.value.educationAdjustment,
    adjustedTotalScore: computed.value.adjustedTotalScore,
    aiSuggestedTotal,
    specialistApprovedTotal: computed.value.rawTotalScore,
    scoringStatus: computed.value.completionStatus === "COMPLETE" ? "complete" : "incomplete-unresolved",
    unresolvedItems: aggregated.missingItems,
  };
}

export function standardScoringErrors(result: StandardScoringResult | { errors: string[] }): string[] | null {
  return "errors" in result ? result.errors : null;
}
