import type { MocaDomainKey } from "../../types";
import abstractionAnalyzer from "./abstraction";
import attentionAnalyzer from "./attention";
import clockDrawingAnalyzer from "./clock-drawing";
import cubeDrawingAnalyzer from "./cube-drawing";
import fluencyAnalyzer from "./fluency";
import memoryAnalyzer from "./memory";
import namingAnalyzer from "./naming";
import orientationAnalyzer from "./orientation";
import repetitionAnalyzer from "./repetition";
import trailMakingAnalyzer from "./trail-making";
import type { ItemAnalyzer } from "./types";

/** انتخاب تحلیل‌گر بر اساس کلید قلم/حوزه — هر تحلیل‌گر مستقل و قابل تست است. */
export function pickAnalyzer(itemKey: string, domain: MocaDomainKey): ItemAnalyzer | null {
  if (itemKey === "clock-drawing") return clockDrawingAnalyzer;
  if (itemKey === "cube-copy") return cubeDrawingAnalyzer;
  if (itemKey === "trail-making-b") return trailMakingAnalyzer;
  if (itemKey === "verbal-fluency") return fluencyAnalyzer;
  if (itemKey.startsWith("sentence-repetition")) return repetitionAnalyzer;
  switch (domain) {
    case "naming":
      return namingAnalyzer;
    case "registration":
    case "delayedRecall":
      return memoryAnalyzer;
    case "attention":
      return attentionAnalyzer;
    case "abstraction":
      return abstractionAnalyzer;
    case "orientation":
      return orientationAnalyzer;
    default:
      return null;
  }
}

export {
  clockDrawingAnalyzer,
  cubeDrawingAnalyzer,
  trailMakingAnalyzer,
  namingAnalyzer,
  memoryAnalyzer,
  attentionAnalyzer,
  repetitionAnalyzer,
  fluencyAnalyzer,
  abstractionAnalyzer,
  orientationAnalyzer,
};
