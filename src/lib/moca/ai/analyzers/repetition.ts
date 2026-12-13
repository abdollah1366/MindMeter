/**
 * تحلیل تکرار جمله (SentenceRepetitionAnalyzer) — تراز واژه‌ای قطعی.
 * عملیات ویرایش (حذف/افزوده/جایگزینی/تکرار) گزارش می‌شود؛ تشابه معنایی
 * جایگزین بازتولید دقیق نمی‌شود مگر روبریک نسخه خلافش را بگوید.
 */

import { normalizePersianText, tokenizePersian } from "../../normalize-fa";
import type { AnalyzerContext, AnalyzerOutput } from "./types";

export type RepetitionAlignment = {
  omitted: string[];
  added: string[];
  substituted: { expected: string; recalled: string }[];
  repeated: string[];
  similarity: number;
  exact: boolean;
};

/** تراز واژه‌ای با برنامه‌ریزی پویا (LCSمحور): جایگزینی‌ها از روی خانه‌های ویرایشی خوانده می‌شوند. */
export function alignRepetition(expected: readonly string[], recalled: readonly string[]): RepetitionAlignment {
  const n = expected.length;
  const m = recalled.length;
  const dp: number[][] = Array.from({ length: n + 1 }, (_, i) => {
    const row = new Array<number>(m + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= m; j++) dp[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      dp[i][j] =
        expected[i - 1] === recalled[j - 1]
          ? dp[i - 1][j - 1]
          : Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + 1);
    }
  }
  const omitted: string[] = [];
  const added: string[] = [];
  const substituted: { expected: string; recalled: string }[] = [];
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (expected[i - 1] === recalled[j - 1]) {
      i--;
      j--;
    } else if (dp[i - 1][j - 1] + 1 === dp[i][j]) {
      substituted.unshift({ expected: expected[i - 1], recalled: recalled[j - 1] });
      i--;
      j--;
    } else if (dp[i - 1][j] + 1 === dp[i][j]) {
      omitted.unshift(expected[i - 1]);
      i--;
    } else {
      added.unshift(recalled[j - 1]);
      j--;
    }
  }
  while (i > 0) omitted.unshift(expected[--i]);
  while (j > 0) added.unshift(recalled[--j]);

  const repeated: string[] = [];
  for (let k = 1; k < recalled.length; k++) {
    if (recalled[k] === recalled[k - 1] && !repeated.includes(recalled[k])) repeated.push(recalled[k]);
  }
  const distance = dp[n][m];
  const similarity = Math.max(n, m) === 0 ? 1 : 1 - distance / Math.max(n, m);
  return { omitted, added, substituted, repeated, similarity: Math.round(similarity * 10000) / 10000, exact: distance === 0 };
}

export default function repetitionAnalyzer(ctx: AnalyzerContext): AnalyzerOutput {
  const expectedRaw = ctx.rubricItem?.expectedTokens ?? [];
  const expected = expectedRaw.map((token) => normalizePersianText(token)).filter(Boolean);
  const recalled = tokenizePersian(ctx.normalizedText);
  if (!expected.length) {
    return {
      suggestedScore: null,
      confidenceBase: null,
      evidence: [
        {
          feature: "rubric-targets-missing",
          value: true,
          detailFa: "جمله‌ی هدف در روبریک این نسخه تعریف نشده است؛ مقایسه‌ی دقیق ممکن نیست.",
        },
      ],
      qualityFlags: [],
      detectedFeatures: { recalledWordCount: recalled.length },
    };
  }
  const alignment = alignRepetition(expected, recalled);
  const rule = ctx.rubricItem?.rule;
  return {
    suggestedScore: rule?.kind === "exact-repetition" ? (alignment.exact ? ctx.input.maximumScore : 0) : null,
    confidenceBase: rule?.kind === "exact-repetition" ? 0.85 : null,
    evidence: [
      { feature: "repetition-exact", value: alignment.exact },
      { feature: "repetition-similarity", value: alignment.similarity },
      { feature: "repetition-omitted", value: alignment.omitted.join("،") || null },
      { feature: "repetition-added", value: alignment.added.join("،") || null },
      { feature: "repetition-substituted", value: alignment.substituted.length || null },
      { feature: "repetition-repeated", value: alignment.repeated.join("،") || null },
    ],
    qualityFlags: [],
    detectedFeatures: { alignment },
  };
}
