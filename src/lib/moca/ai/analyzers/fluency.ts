/**
 * تحلیل روانی کلامی (VerbalFluencyAnalyzer) — نامزدها و شاخص‌های آزمایشی.
 *
 * قواعد صلاحیت واژه (نام خاص، نامعتبر، تکرار) از روبریک نسخه می‌آیند؛
 * خوشه‌بندی و تغییر خوشه فقط شاخص آزمایشی‌اند و هرگز نمره‌ی استاندارد را
 * خودکار تغییر نمی‌دهند. هیچ طبقه‌بندی درست/غلطِ معناشناختی در این فاز نیست.
 */

import { normalizePersianText, tokenizePersian } from "../../normalize-fa";
import { analyzeFluency } from "../../fluency";
import type { AnalyzerContext, AnalyzerOutput } from "./types";

export type FluencyEligibility = {
  eligibleUnique: string[];
  excludedProperNouns: string[];
  excludedInvalid: string[];
  clusterCounts: Record<string, number>;
  switchingCount: number;
};

export function analyzeFluencyEligibility(input: {
  normalizedText: string;
  properNouns?: readonly string[];
  invalidCandidates?: readonly string[];
  clusters?: readonly { label: string; keywords: string[] }[];
}): FluencyEligibility {
  const tokens = tokenizePersian(normalizePersianText(input.normalizedText));
  const normSet = (values?: readonly string[]) =>
    new Set((values ?? []).map((value) => normalizePersianText(value)).filter(Boolean));
  const proper = normSet(input.properNouns);
  const invalid = normSet(input.invalidCandidates);

  const uniqueInOrder: string[] = [];
  const seen = new Set<string>();
  for (const token of tokens) {
    if (!seen.has(token)) {
      seen.add(token);
      uniqueInOrder.push(token);
    }
  }
  const eligibleUnique = uniqueInOrder.filter((token) => !proper.has(token) && !invalid.has(token));

  const clusterOf = (token: string): string | null => {
    for (const cluster of input.clusters ?? []) {
      if (cluster.keywords.map((k) => normalizePersianText(k)).includes(token)) return cluster.label;
    }
    return null;
  };
  const clusterCounts: Record<string, number> = {};
  let switchingCount = 0;
  let previousCluster: string | null = null;
  for (const token of tokens) {
    const label = clusterOf(token);
    if (label) clusterCounts[label] = (clusterCounts[label] ?? 0) + 1;
    if (label && previousCluster && label !== previousCluster) switchingCount++;
    if (label) previousCluster = label;
  }

  return {
    eligibleUnique,
    excludedProperNouns: uniqueInOrder.filter((token) => proper.has(token)),
    excludedInvalid: uniqueInOrder.filter((token) => invalid.has(token)),
    clusterCounts,
    switchingCount,
  };
}

export default function fluencyAnalyzer(ctx: AnalyzerContext): AnalyzerOutput {
  const rule = ctx.rubricItem?.rule;
  const capture = analyzeFluency({
    transcriptOriginal: ctx.input.transcriptOriginal ?? null,
    transcriptNormalized: ctx.normalizedText || null,
    words: ctx.input.transcriptionWords ?? null,
    durationMs: ctx.input.audioDurationMs ?? null,
    responseLatencyMs: ctx.input.responseLatencyMs ?? null,
  });
  const eligibility = analyzeFluencyEligibility({
    normalizedText: ctx.normalizedText,
    properNouns: ctx.rubricItem?.properNouns,
    invalidCandidates: ctx.rubricItem?.invalidCandidates,
    clusters: ctx.rubricItem?.clusters,
  });

  const suggestedScore =
    rule?.kind === "unique-count-threshold"
      ? eligibility.eligibleUnique.length >= rule.threshold
        ? ctx.input.maximumScore
        : 0
      : null;

  return {
    suggestedScore,
    confidenceBase: suggestedScore === null ? null : 0.8,
    evidence: [
      { feature: "fluency-unique-count", value: eligibility.eligibleUnique.length, detailFa: rule?.kind === "unique-count-threshold" ? `آستانه‌ی روبریک: ${rule.threshold} واژه‌ی یکتای مجاز` : undefined },
      { feature: "fluency-total-candidates", value: capture.totalCandidateCount },
      { feature: "fluency-repeated", value: capture.repeatedCandidates.join("،") || null },
      { feature: "fluency-latency-ms", value: capture.responseLatencyMs },
      { feature: "fluency-silence-intervals", value: capture.silenceIntervals.length },
    ],
    qualityFlags: [],
    detectedFeatures: {
      eligibleUnique: eligibility.eligibleUnique,
      excludedProperNouns: eligibility.excludedProperNouns,
      excludedInvalid: eligibility.excludedInvalid,
      candidates: capture.candidates,
      silenceIntervals: capture.silenceIntervals,
    },
    biomarkersExtra: {
      fluencyUniqueEligible: eligibility.eligibleUnique.length,
      fluencySwitching: eligibility.switchingCount,
      fluencyClusterCounts: JSON.stringify(eligibility.clusterCounts),
    },
  };
}
