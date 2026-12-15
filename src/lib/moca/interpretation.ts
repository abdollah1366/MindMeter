/**
 * دستیار تفسیر ساخت‌یافته (فاز ۵ دیجیتال) — پیش‌نویس توصیفی، هرگز تشخیص.
 *
 * ورودی فقط نمرات تأییدشده، نسخه، کیفیت اجرا و نتیجه‌ی قبلی است.
 * خروجی توصیف عددی و موضوعات بازبینی است؛ هیچ تشخیص قطعی، توصیه‌ی دارویی،
 * مقدار هنجاری، حساسیت/ویژگی یا پیش‌بینی سیر بیماری ساخته نمی‌شود.
 * پیش‌نویس جدا از تفسیر تأییدشده ذخیره و فقط با تأیید متخصص وارد گزارش می‌شود.
 */

import { MOCHA_SCORED_DOMAINS, type MocaDomainKey } from "./types";

export type InterpretationDomainScore = { domain: MocaDomainKey; score: number | null; maxScore: number };

export type MocaInterpretationDraftContent = {
  summaryFa: string;
  descriptiveProfile: { domain: MocaDomainKey; titleFa: string; score: number | null; maxScore: number; percentOfMaximum: number | null }[];
  relativeDifficultyAreas: string[];
  technicalLimitations: string[];
  comparisonWithPrevious: { previousAdjustedTotal: number | null; delta: number | null; noteFa: string } | null;
  suggestedReviewTopics: string[];
  disclaimerFa: string;
};

export const INTERPRETATION_DISCLAIMER_FA =
  "این پیش‌نویس صرفاً توصیف عددی نتایج همین جلسه است، تشخیص پزشکی نیست و برای استفاده‌ی بالینی نیازمند تأیید متخصص است.";

export function generateInterpretationDraft(input: {
  domains: readonly InterpretationDomainScore[];
  rawTotalScore: number | null;
  educationAdjustment: number;
  adjustedTotalScore: number | null;
  contentVersion: string;
  qualityFlags?: readonly string[];
  protocolDeviations?: readonly string[];
  interruptionFlagged?: boolean;
  previousAdjustedTotal?: number | null;
  /** فاز ۱۳: شمارش اقلام بازبینی‌شده/نشده برای شفافیت پیش‌نویس */
  reviewedItemCount?: number;
  unreviewedItemCount?: number;
}): MocaInterpretationDraftContent {
  const descriptiveProfile = input.domains.map((row) => {
    const spec = MOCHA_SCORED_DOMAINS.find((domain) => domain.key === row.domain);
    return {
      domain: row.domain,
      titleFa: spec?.titleFa ?? row.domain,
      score: row.score,
      maxScore: row.maxScore,
      percentOfMaximum:
        row.score !== null && row.maxScore > 0 ? Math.round((row.score / row.maxScore) * 1000) / 10 : null,
    };
  });

  const scored = descriptiveProfile.filter((row) => row.percentOfMaximum !== null);
  const relativeDifficultyAreas = [...scored]
    .sort((a, b) => (a.percentOfMaximum as number) - (b.percentOfMaximum as number))
    .filter((row) => (row.percentOfMaximum as number) < 100)
    .map((row) => row.titleFa);

  const technicalLimitations: string[] = [];
  if (input.interruptionFlagged) technicalLimitations.push("وقفه‌ی فنی مؤثر بر اجرا ثبت شده است؛ تفسیر نمره با احتیاط انجام شود.");
  for (const deviation of input.protocolDeviations ?? []) technicalLimitations.push(`انحراف پروتکل: ${deviation}`);
  const uniqueFlags = [...new Set(input.qualityFlags ?? [])];
  if (uniqueFlags.length) technicalLimitations.push(`پرچم‌های کیفیت فنی: ${uniqueFlags.join("، ")} (پاسخ شناختی محسوب نمی‌شوند).`);

  const comparisonWithPrevious =
    input.previousAdjustedTotal !== null && input.previousAdjustedTotal !== undefined && input.adjustedTotalScore !== null
      ? {
          previousAdjustedTotal: input.previousAdjustedTotal,
          delta: input.adjustedTotalScore - input.previousAdjustedTotal,
          noteFa: "تغییر عددی نسبت به ارزیابی قبلی صرفاً توصیفی است و به‌تنهایی معنای بالینی ندارد.",
        }
      : null;

  const suggestedReviewTopics: string[] = [];
  if (relativeDifficultyAreas.length) {
    suggestedReviewTopics.push(`بازبینی حوزه‌های نسبتاً پایین‌تر این جلسه: ${relativeDifficultyAreas.join("، ")}`);
  }
  if (technicalLimitations.length) {
    suggestedReviewTopics.push("بررسی پرچم‌های فنی و انحراف‌های پروتکل پیش از تفسیر نهایی");
  }
  if (input.previousAdjustedTotal === null || input.previousAdjustedTotal === undefined) {
    suggestedReviewTopics.push("ثبت مبنای مقایسه برای نوبت‌های بعدی (نسخه و شیوه‌ی اجرا یکسان نگه داشته شود)");
  }

  const reviewNote =
    input.reviewedItemCount !== undefined && input.unreviewedItemCount !== undefined && (input.reviewedItemCount > 0 || input.unreviewedItemCount > 0)
      ? ` از اقلام نمره‌دار، ${input.reviewedItemCount} قلم بازبینی و تأیید شده و ${input.unreviewedItemCount} قلم هنوز بازبینی نشده است.`
      : "";
  const summaryFa =
    input.adjustedTotalScore === null
      ? `نتیجه‌ی این جلسه (${input.contentVersion}) هنوز کامل نشده است و مجموع نهایی ندارد؛ حوزه‌های ثبت‌شده به‌صورت توصیفی در پروفایل آمده‌اند.${reviewNote}`
      : `در این جلسه با نسخه‌ی ${input.contentVersion}، نمره‌ی خام ${input.rawTotalScore} و پس از اصلاح تحصیلات (${input.educationAdjustment}) نمره‌ی نهایی ${input.adjustedTotalScore} از ۳۰ ثبت شد (با تأیید متخصص).${reviewNote} شرح حوزه‌ها در پروفایل زیر صرفاً توصیفی است.`;

  return {
    summaryFa,
    descriptiveProfile,
    relativeDifficultyAreas,
    technicalLimitations,
    comparisonWithPrevious,
    suggestedReviewTopics,
    disclaimerFa: INTERPRETATION_DISCLAIMER_FA,
  };
}
