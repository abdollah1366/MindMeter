/**
 * قرارداد تحلیل‌گرهای قلم (فاز ۴ دیجیتال). هر تحلیل‌گر مستقل است:
 * ویژگی استخراج می‌کند، شواهد می‌دهد و فقط طبق قاعده‌ی روبریک پیشنهاد می‌دهد.
 */

import type { MocaRubricItem } from "../rubric";
import type { AiEvaluationInput, AiEvidenceItem } from "../types";

export type AnalyzerContext = {
  input: AiEvaluationInput;
  rubricItem: MocaRubricItem | null;
  normalizedText: string;
  tokens: string[];
};

export type AnalyzerOutput = {
  suggestedScore: number | null;
  /** پایه‌ی اطمینان (Heuristic)؛ جریمه‌های کیفیت در pipeline اعمال می‌شوند. */
  confidenceBase: number | null;
  evidence: AiEvidenceItem[];
  qualityFlags: string[];
  detectedFeatures: Record<string, unknown>;
  biomarkersExtra?: Record<string, number | string | boolean | null>;
};

export type ItemAnalyzer = (ctx: AnalyzerContext) => AnalyzerOutput;
