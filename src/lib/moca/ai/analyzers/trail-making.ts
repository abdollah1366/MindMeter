/**
 * تحلیل اتصال نقطه (TrailMakingAnalyzer) — روی داده‌ی تعامل، نه تصویر.
 *
 * ورودی: نقاط تعریف‌شده (از روبریک/دارایی) و ضربه‌های ثبت‌شده‌ی کاربر (pointId،
 * مختصات، زمان). توالی موردانتظار فقط سمت سرور/متخصص است و هرگز به کلاینت
 * بیمار در حین اجرا داده نمی‌شود (در دمو، نقاط تمرین عمومی‌اند).
 */

import type { AnalyzerContext, AnalyzerOutput } from "./types";
import type { AiEvidenceItem } from "../types";

export type TrailPointDef = { id: string; x: number; y: number };
export type TrailTap = { pointId: string; x: number; y: number; tMs: number };

export type TrailFeatures = {
  sequenceErrors: number;
  skippedIds: string[];
  repeatedIds: string[];
  selfCorrections: number;
  completionTimeMs: number | null;
  pauseCount: number;
  longestPauseMs: number;
  pathLength: number;
  completed: boolean;
};

const PAUSE_MS = 1000;

export function analyzeTrailMaking(input: {
  points: readonly TrailPointDef[];
  taps: readonly TrailTap[];
  expectedOrder?: readonly string[] | null;
}): TrailFeatures & { evidence: AiEvidenceItem[] } {
  const { points, taps } = input;
  const expected = input.expectedOrder?.length ? [...input.expectedOrder] : points.map((point) => point.id);
  const byId = new Map(points.map((point) => [point.id, point]));

  let pointer = 0;
  let sequenceErrors = 0;
  let selfCorrections = 0;
  const tappedCorrectly = new Set<string>();
  const tapCounts = new Map<string, number>();
  for (const tap of taps) tapCounts.set(tap.pointId, (tapCounts.get(tap.pointId) ?? 0) + 1);

  // خوداصلاحی: ضربه‌ی اشتباه که بعداً همان هدفِ درست زده شده است.
  const wrongTaps: { pointId: string; atIndex: number }[] = [];
  taps.forEach((tap, tapIndex) => {
    if (pointer < expected.length && tap.pointId === expected[pointer]) {
      tappedCorrectly.add(tap.pointId);
      if (wrongTaps.some((wrong) => wrong.pointId === tap.pointId)) selfCorrections++;
      pointer++;
    } else if (pointer < expected.length) {
      sequenceErrors++;
      wrongTaps.push({ pointId: tap.pointId, atIndex: tapIndex });
    }
  });

  const skippedIds = expected.filter((id) => !tappedCorrectly.has(id));
  const repeatedIds = [...tapCounts.entries()].filter(([, count]) => count > 1).map(([id]) => id);

  let pauseCount = 0;
  let longestPauseMs = 0;
  let pathLength = 0;
  for (let i = 1; i < taps.length; i++) {
    const gap = taps[i].tMs - taps[i - 1].tMs;
    if (gap > PAUSE_MS) {
      pauseCount++;
      longestPauseMs = Math.max(longestPauseMs, gap);
    }
    pathLength += Math.hypot(taps[i].x - taps[i - 1].x, taps[i].y - taps[i - 1].y);
  }
  void byId;

  const completionTimeMs = taps.length > 1 ? taps[taps.length - 1].tMs - taps[0].tMs : null;
  const features: TrailFeatures = {
    sequenceErrors,
    skippedIds,
    repeatedIds,
    selfCorrections,
    completionTimeMs,
    pauseCount,
    longestPauseMs: Math.round(longestPauseMs),
    pathLength: Math.round(pathLength * 10000) / 10000,
    completed: pointer >= expected.length && expected.length > 0,
  };
  return {
    ...features,
    evidence: [
      { feature: "trail-sequence-errors", value: sequenceErrors },
      { feature: "trail-self-corrections", value: selfCorrections },
      { feature: "trail-skipped", value: skippedIds.join("،") || null },
      { feature: "trail-repeated", value: repeatedIds.join("،") || null },
      { feature: "trail-completion-ms", value: completionTimeMs },
      { feature: "trail-pauses", value: pauseCount },
      { feature: "trail-path-length", value: features.pathLength },
      { feature: "trail-completed", value: features.completed },
    ],
  };
}

export default function trailMakingAnalyzer(ctx: AnalyzerContext): AnalyzerOutput {
  const points = ctx.input.trailPoints ?? ctx.rubricItem?.trailPoints ?? [];
  const taps = ctx.input.pointTaps ?? [];
  const expectedOrder = ctx.rubricItem?.expectedTokens?.length ? ctx.rubricItem.expectedTokens : null;
  const result = analyzeTrailMaking({ points, taps, expectedOrder });
  return {
    suggestedScore: null,
    confidenceBase: null,
    evidence: result.evidence,
    qualityFlags: result.sequenceErrors ? ["trail-sequence-errors"] : [],
    detectedFeatures: {
      sequenceErrors: result.sequenceErrors,
      skippedIds: result.skippedIds,
      repeatedIds: result.repeatedIds,
      selfCorrections: result.selfCorrections,
      completionTimeMs: result.completionTimeMs,
      pauseCount: result.pauseCount,
      longestPauseMs: result.longestPauseMs,
      pathLength: result.pathLength,
      completed: result.completed,
      taps: taps.map((tap) => ({ pointId: tap.pointId, x: tap.x, y: tap.y, tMs: tap.tMs })),
    },
    biomarkersExtra: {
      trailCompletionMs: result.completionTimeMs,
      trailPathLength: result.pathLength,
      trailPauseCount: result.pauseCount,
      trailCorrections: result.selfCorrections,
    },
  };
}
