/**
 * نشانگرهای دیجیتال آزمایشی (فاز ۴) — کاملاً جدا از نمره‌ی استاندارد.
 *
 * این مقادیر صرفاً توصیف‌گر محاسباتی‌اند (سرعت تکلم، مکث، مدت نقاشی و…)
 * و هرگز خودکار وارد نمره‌ی MoCA نمی‌شوند. اعتبار بالینی آن‌ها در این
 * پروژه اثبات نشده است و باید جداگانه اعتبارسنجی شوند.
 */

import type { DrawingFeatures } from "./features-drawing";
import type { SpeechFeatures } from "./features-speech";

export type MocaBiomarkers = Record<string, number | string | boolean | null>;

export function computeBiomarkers(input: {
  drawing?: DrawingFeatures | null;
  speech?: SpeechFeatures | null;
}): MocaBiomarkers {
  const biomarkers: MocaBiomarkers = {};
  const { drawing, speech } = input;

  if (drawing) {
    biomarkers.drawingDurationMs = drawing.durationMs;
    biomarkers.drawingStrokeCount = drawing.drawStrokeCount;
    biomarkers.drawingCorrections = drawing.erasureCount;
    biomarkers.drawingPauseCount = drawing.pauseCount;
    biomarkers.drawingPauseTotalMs = drawing.pauseTotalMs;
    biomarkers.drawingPathLength = drawing.totalPathLength;
    biomarkers.drawingClosureGap = drawing.closureGap;
    biomarkers.drawingSelfIntersections = drawing.selfIntersections;
    biomarkers.drawingHullArea = drawing.convexHullArea;
    biomarkers.drawingPauseRatio =
      drawing.durationMs > 0 ? Math.round((drawing.pauseTotalMs / drawing.durationMs) * 10000) / 10000 : null;
  }

  if (speech) {
    biomarkers.speechLatencyMs = speech.latencyMs;
    biomarkers.speechDurationMs = speech.speechDurationMs;
    biomarkers.speechPauseCount = speech.pauseCount;
    biomarkers.speechMeanPauseMs = speech.pauseCount ? Math.round(speech.pauseTotalMs / speech.pauseCount) : null;
    biomarkers.speechWordsPerMinute =
      speech.speechDurationMs > 0
        ? Math.round((speech.totalWordCount / speech.speechDurationMs) * 60000 * 10) / 10
        : null;
    biomarkers.speechUniqueRatio =
      speech.totalWordCount > 0 ? Math.round((speech.uniqueWordCount / speech.totalWordCount) * 10000) / 10000 : null;
    biomarkers.speechRepetitionRatio =
      speech.totalWordCount > 0
        ? Math.round((speech.adjacentRepetitionCount / speech.totalWordCount) * 10000) / 10000
        : null;
  }

  return biomarkers;
}
