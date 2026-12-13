/**
 * استخراج ویژگی‌های گفتار MoCA (فاز ۴).
 *
 * ورودی‌ها از رونویسی (متن نرمال‌شده + واژه‌های زمان‌دار در صورت وجود) و
 * متادیتای ضبط می‌آیند. خروجی فقط توصیف‌گرهای محاسباتی است؛ «تکرار» یا
 * «مکث» به‌تنهایی هیچ معنای شناختی القا نمی‌شود و در لایه‌ی پیشنهاد پرچم
 * فنی/بازبینی تولید می‌کند، نه قضاوت بالینی.
 */

import { normalizePersianText, tokenizePersian } from "../normalize-fa";
import type { AudioQualityReport } from "../audio-quality";

export type SpeechWordTiming = { text: string; startMs: number; endMs: number; confidence: number | null };

export type SpeechFeatures = {
  latencyMs: number | null;
  speechDurationMs: number;
  pauseCount: number;
  pauseTotalMs: number;
  longestPauseMs: number;
  totalWordCount: number;
  uniqueWordCount: number;
  /** تکرارهای بلافاصله‌ی متوالی (واژه‌ای که پشت سر هم تکرار شده). */
  adjacentRepetitionCount: number;
  /** واژه‌هایی که بیش از یک بار آمده‌اند (حداکثر ۲۰ مورد، به ترتیب ظهور). */
  repeatedTokens: string[];
  /** نامزدهای پاسخ مرتبط: واژه‌های یکتای نرمال‌شده به ترتیب ظهور. */
  relevantCandidates: string[];
  meanWordConfidence: number | null;
  lowTranscriptionConfidence: boolean;
};

const PAUSE_GAP_MS = 250;
const MAX_CANDIDATES = 100;

export function analyzeSpeech(input: {
  transcriptNormalized?: string | null;
  transcriptOriginal?: string | null;
  words?: readonly SpeechWordTiming[] | null;
  durationMs?: number | null;
  responseLatencyMs?: number | null;
  audioQuality?: AudioQualityReport | null;
  lowConfidenceThreshold?: number;
}): SpeechFeatures {
  const normalizedText =
    input.transcriptNormalized ?? (input.transcriptOriginal ? normalizePersianText(input.transcriptOriginal) : "");
  const tokens = tokenizePersian(normalizedText);

  const uniqueSeen = new Set<string>();
  const relevantCandidates: string[] = [];
  for (const token of tokens) {
    if (!uniqueSeen.has(token)) {
      uniqueSeen.add(token);
      if (relevantCandidates.length < MAX_CANDIDATES) relevantCandidates.push(token);
    }
  }

  let adjacentRepetitionCount = 0;
  for (let i = 1; i < tokens.length; i++) {
    if (tokens[i] === tokens[i - 1]) adjacentRepetitionCount++;
  }
  const frequencies = new Map<string, number>();
  for (const token of tokens) frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
  const repeatedTokens = [...frequencies.entries()].filter(([, count]) => count > 1).map(([token]) => token).slice(0, 20);

  const words = input.words ?? [];
  let pauseCount = 0;
  let pauseTotalMs = 0;
  let longestPauseMs = 0;
  let wordSpeechMs = 0;
  const confidences: number[] = [];
  words.forEach((word, index) => {
    wordSpeechMs += Math.max(0, word.endMs - word.startMs);
    if (typeof word.confidence === "number") confidences.push(word.confidence);
    if (index > 0) {
      const gap = word.startMs - words[index - 1].endMs;
      if (gap > PAUSE_GAP_MS) {
        pauseCount++;
        pauseTotalMs += gap;
        longestPauseMs = Math.max(longestPauseMs, gap);
      }
    }
  });

  const meanWordConfidence = confidences.length
    ? Math.round((confidences.reduce((sum, value) => sum + value, 0) / confidences.length) * 10000) / 10000
    : null;
  const threshold = input.lowConfidenceThreshold ?? 0.6;

  return {
    latencyMs: input.responseLatencyMs ?? null,
    speechDurationMs: Math.round(words.length ? wordSpeechMs : (input.durationMs ?? 0)),
    pauseCount,
    pauseTotalMs: Math.round(pauseTotalMs),
    longestPauseMs: Math.round(longestPauseMs),
    totalWordCount: tokens.length,
    uniqueWordCount: uniqueSeen.size,
    adjacentRepetitionCount,
    repeatedTokens,
    relevantCandidates,
    meanWordConfidence,
    lowTranscriptionConfidence: meanWordConfidence !== null && meanWordConfidence < threshold,
  };
}
