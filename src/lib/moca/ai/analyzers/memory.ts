/**
 * تحلیل حافظه (MemoryAnalyzer) — تلاش‌های یادگیری و یادآوری جدا از هم.
 *
 * یادآوری خودانگیخته تنها چیزی است که می‌تواند پیشنهاد بسازد (طبق قاعده‌ی
 * روبریک)؛ پاسخ با سرنخ جدا گزارش می‌شود و هرگز به نمره‌ی خودانگیخته اضافه
 * نمی‌شود. تلاش‌های ثبت فوری برای الگوی یادگیری‌اند و وارد مجموع ۳۰ نمی‌شوند.
 * اهداف فقط از روبریک نسخه‌ی مجاز می‌آیند (نمایشی: بدون هدف).
 */

import { normalizePersianText, tokenizePersian } from "../../normalize-fa";
import { matchMemoryResponse } from "../matching";
import type { AnalyzerContext, AnalyzerOutput } from "./types";
import type { AiEvidenceItem } from "../types";

export type MemoryAnalysis = {
  trialCorrectCounts: number[];
  learningSlope: number | null;
  intrusionTokens: string[];
  repeatedTokens: string[];
  spontaneousCorrect: number | null;
  promptedCorrect: number | null;
};

export function analyzeMemory(input: {
  expectedTokens: readonly string[];
  trialTranscripts?: readonly string[] | null;
  spontaneousTranscript?: string | null;
  cuedTranscript?: string | null;
}): MemoryAnalysis {
  const expected = input.expectedTokens.map((token) => normalizePersianText(token)).filter(Boolean);
  const tokenize = (text: string | null | undefined) =>
    text ? tokenizePersian(normalizePersianText(text)) : [];

  const trialCorrectCounts = (input.trialTranscripts ?? []).map(
    (trial) => matchMemoryResponse(expected, tokenize(trial)).correctCount,
  );
  const intrusions = new Set<string>();
  const repeated = new Set<string>();
  const allRecalled = [
    ...(input.trialTranscripts ?? []),
    input.spontaneousTranscript ?? "",
    input.cuedTranscript ?? "",
  ];
  for (const text of allRecalled) {
    const tokens = tokenize(text);
    const seenHere = new Set<string>();
    for (const token of tokens) {
      if (!expected.includes(token) && token) intrusions.add(token);
      if (seenHere.has(token)) repeated.add(token);
      seenHere.add(token);
    }
  }
  const learningSlope =
    trialCorrectCounts.length >= 2
      ? trialCorrectCounts[trialCorrectCounts.length - 1] - trialCorrectCounts[0]
      : null;
  const spontaneousCorrect = input.spontaneousTranscript
    ? matchMemoryResponse(expected, tokenize(input.spontaneousTranscript)).correctCount
    : null;
  const promptedCorrect = input.cuedTranscript
    ? matchMemoryResponse(expected, tokenize(input.cuedTranscript)).correctCount
    : null;

  return {
    trialCorrectCounts,
    learningSlope,
    intrusionTokens: [...intrusions].slice(0, 20),
    repeatedTokens: [...repeated].slice(0, 20),
    spontaneousCorrect,
    promptedCorrect,
  };
}

export default function memoryAnalyzer(ctx: AnalyzerContext): AnalyzerOutput {
  const expected = ctx.rubricItem?.expectedTokens ?? [];
  const isRegistration = ctx.input.maximumScore === 0;
  const analysis = analyzeMemory({
    expectedTokens: expected,
    trialTranscripts: ctx.input.trialTranscripts ?? null,
    spontaneousTranscript: ctx.input.spontaneousTranscript ?? (ctx.input.cueLevel === "spontaneous" || !ctx.input.cueLevel ? ctx.input.transcriptOriginal : null),
    cuedTranscript: ctx.input.cuedTranscript ?? (ctx.input.cueLevel && ctx.input.cueLevel !== "spontaneous" ? ctx.input.transcriptOriginal : null),
  });

  const evidence: AiEvidenceItem[] = [];
  let suggestedScore: number | null = null;
  let confidenceBase: number | null = null;

  if (!expected.length) {
    evidence.push({
      feature: "rubric-targets-missing",
      value: true,
      detailFa: "اهداف حافظه در روبریک این نسخه تعریف نشده‌اند؛ پیشنهاد صادر نمی‌شود.",
    });
  } else if (analysis.spontaneousCorrect !== null) {
    suggestedScore = Math.min(ctx.input.maximumScore, analysis.spontaneousCorrect);
    confidenceBase = 0.85;
    evidence.push(
      { feature: "memory-spontaneous-correct", value: analysis.spontaneousCorrect },
      { feature: "memory-prompted-correct-separate", value: analysis.promptedCorrect },
    );
  }
  if (analysis.trialCorrectCounts.length) {
    evidence.push(
      { feature: "memory-trial-correct-counts", value: analysis.trialCorrectCounts.join(",") },
      { feature: "memory-learning-slope", value: analysis.learningSlope },
    );
  }
  if (analysis.intrusionTokens.length) {
    evidence.push({ feature: "memory-intrusions", value: analysis.intrusionTokens.join("،") });
  }
  if (isRegistration) {
    evidence.push({ feature: "registration-not-scored", value: true });
  }
  if (ctx.input.cueLevel && ctx.input.cueLevel !== "spontaneous") {
    evidence.push({
      feature: "cue-level",
      value: ctx.input.cueLevel,
      detailFa: "پاسخ با سرنخ جدا از خودانگیخته گزارش می‌شود و به نمره‌ی خودانگیخته اضافه نمی‌شود.",
    });
    // پاسخ با سرنخ هرگز پیشنهاد نمره‌ی استاندارد نمی‌سازد.
    suggestedScore = null;
    confidenceBase = null;
  }

  return {
    suggestedScore,
    confidenceBase,
    evidence,
    qualityFlags: [],
    detectedFeatures: {
      trialCorrectCounts: analysis.trialCorrectCounts,
      learningSlope: analysis.learningSlope,
      intrusionTokens: analysis.intrusionTokens,
      repeatedTokens: analysis.repeatedTokens,
      spontaneousCorrect: analysis.spontaneousCorrect,
      promptedCorrect: analysis.promptedCorrect,
    },
    biomarkersExtra: {
      memoryLearningSlope: analysis.learningSlope,
      memoryIntrusionCount: analysis.intrusionTokens.length,
      memoryRepeatedCount: analysis.repeatedTokens.length,
    },
  };
}
