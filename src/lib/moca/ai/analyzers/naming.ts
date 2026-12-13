/**
 * تحلیل نام‌گذاری (NamingAnalyzer) — طبقه‌بندی شواهد بدون اصلاح پنهان پاسخ.
 *
 * تطابق دقیق با پاسخ‌های پذیرفته‌شده‌ی روبریک (پس از نرمال‌سازی) تنها مسیر
 * «درست» است؛ شباهت معنایی هرگز اثبات درستی نیست. فاصله‌ی ویرایشی نزدیک
 * «نامطمئن» می‌دهد (بازبینی متخصص)، نه امتیاز.
 */

import { normalizePersianText, tokenizePersian } from "../../normalize-fa";
import type { AnalyzerContext, AnalyzerOutput } from "./types";

export type NamingClassification =
  | "correct-candidate"
  | "incorrect-candidate"
  | "missing"
  | "uncertain"
  | "no-rubric-targets"
  | "technical-failure";

function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const dp: number[][] = Array.from({ length: rows }, (_, i) => {
    const row = new Array<number>(cols).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j < cols; j++) dp[0][j] = j;
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[rows - 1][cols - 1];
}

export function classifyNaming(input: {
  normalizedText: string;
  acceptedAnswers: readonly string[];
  maxScore: number;
  lowTranscriptionConfidence?: boolean;
  technicalFailure?: boolean;
}): { classification: NamingClassification; suggestedScore: number | null } {
  const accepted = input.acceptedAnswers.map((answer) => normalizePersianText(answer)).filter(Boolean);
  const text = normalizePersianText(input.normalizedText);
  if (input.technicalFailure) return { classification: "technical-failure", suggestedScore: null };
  if (!text.trim()) return { classification: "missing", suggestedScore: null };
  if (!accepted.length) return { classification: "no-rubric-targets", suggestedScore: null };

  const tokens = new Set(tokenizePersian(text));
  const exact = accepted.some((answer) => {
    const answerTokens = tokenizePersian(answer);
    return answerTokens.length > 0 && answerTokens.every((token) => tokens.has(token));
  });
  if (exact) {
    return {
      classification: input.lowTranscriptionConfidence ? "uncertain" : "correct-candidate",
      suggestedScore: input.lowTranscriptionConfidence ? null : input.maxScore,
    };
  }
  const nearest = Math.min(...accepted.map((answer) => editDistance(text, answer)));
  if ((nearest <= 1 && text.length >= 3) || (nearest <= 2 && text.length >= 5)) {
    return { classification: "uncertain", suggestedScore: null };
  }
  return { classification: "incorrect-candidate", suggestedScore: 0 };
}

export default function namingAnalyzer(ctx: AnalyzerContext): AnalyzerOutput {
  const rule = ctx.rubricItem?.rule;
  const accepted = ctx.rubricItem?.acceptedAnswers ?? [];
  const lowConf = ctx.input.transcriptionConfidence !== null && ctx.input.transcriptionConfidence !== undefined && ctx.input.transcriptionConfidence < 0.6;
  const { classification, suggestedScore } = classifyNaming({
    normalizedText: ctx.normalizedText,
    acceptedAnswers: accepted,
    maxScore: ctx.input.maximumScore,
    lowTranscriptionConfidence: lowConf,
  });
  const evidence = [
    { feature: "naming-classification", value: classification },
    ...(classification === "no-rubric-targets"
      ? [{ feature: "rubric-targets-missing", value: true, detailFa: "پاسخ‌های پذیرفته‌شده در روبریک این نسخه تعریف نشده‌اند." }]
      : []),
    ...(classification === "uncertain"
      ? [{ feature: "naming-uncertain-detail", value: "near-match-or-low-confidence", detailFa: "پاسخ نزدیک به حدس است؛ تأیید با گوش‌دادن متخصص لازم است." }]
      : []),
  ];
  return {
    suggestedScore: rule?.kind === "exact-match" ? suggestedScore : null,
    confidenceBase: classification === "correct-candidate" ? 0.85 : classification === "incorrect-candidate" ? 0.8 : null,
    evidence,
    qualityFlags: classification === "uncertain" ? ["transcription-uncertain"] : [],
    detectedFeatures: { classification, acceptedCount: accepted.length },
  };
}
