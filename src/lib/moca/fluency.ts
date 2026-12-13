/**
 * موتور گردآوری روانی کلامی (فاز ۳ دیجیتال) — استخراج ساخت‌یافته، بدون طبقه‌بندی.
 *
 * ورودی: واژه‌های زمان‌دار رونویسی (در صورت وجود) یا متن نرمال‌شده.
 * خروجی: نامزدهای واژه با زمان، تکرارها، بازه‌های سکوت و تأخیر پاسخ.
 * در فاز ۳ هیچ واژه‌ای درست/غلط طبقه‌بندی نمی‌شود؛ آماده‌سازی برای فاز ۴ است.
 */

import { normalizePersianText, tokenizePersian } from "./normalize-fa";
import type { MocaTranscriptionWord } from "./stt";

export type FluencyWordCandidate = {
  word: string;
  startMs: number | null;
  endMs: number | null;
};

export type FluencyCapture = {
  candidates: FluencyWordCandidate[];
  repeatedCandidates: string[];
  uniqueCandidateCount: number;
  totalCandidateCount: number;
  silenceIntervals: { startMs: number; endMs: number }[];
  totalSpeechMs: number;
  responseLatencyMs: number | null;
  durationMs: number;
};

const SILENCE_GAP_MS = 300;

export function analyzeFluency(input: {
  transcriptOriginal?: string | null;
  transcriptNormalized?: string | null;
  words?: readonly MocaTranscriptionWord[] | null;
  durationMs?: number | null;
  responseLatencyMs?: number | null;
}): FluencyCapture {
  const durationMs = input.durationMs ?? 0;
  const words = input.words ?? [];

  if (words.length) {
    const candidates: FluencyWordCandidate[] = words.map((word) => ({
      word: normalizePersianText(word.text),
      startMs: word.startMs,
      endMs: word.endMs,
    }));
    const silenceIntervals: { startMs: number; endMs: number }[] = [];
    let speechMs = 0;
    words.forEach((word, index) => {
      speechMs += Math.max(0, word.endMs - word.startMs);
      if (index > 0) {
        const gapStart = words[index - 1].endMs;
        const gapEnd = word.startMs;
        if (gapEnd - gapStart > SILENCE_GAP_MS) silenceIntervals.push({ startMs: gapStart, endMs: gapEnd });
      }
    });
    const frequencies = new Map<string, number>();
    for (const candidate of candidates) frequencies.set(candidate.word, (frequencies.get(candidate.word) ?? 0) + 1);
    return {
      candidates,
      repeatedCandidates: [...frequencies.entries()].filter(([, count]) => count > 1).map(([word]) => word),
      uniqueCandidateCount: frequencies.size,
      totalCandidateCount: candidates.length,
      silenceIntervals,
      totalSpeechMs: Math.round(speechMs),
      responseLatencyMs: input.responseLatencyMs ?? null,
      durationMs,
    };
  }

  const text = input.transcriptNormalized ?? (input.transcriptOriginal ? normalizePersianText(input.transcriptOriginal) : "");
  const tokens = tokenizePersian(text);
  const frequencies = new Map<string, number>();
  for (const token of tokens) frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
  return {
    candidates: tokens.map((word) => ({ word, startMs: null, endMs: null })),
    repeatedCandidates: [...frequencies.entries()].filter(([, count]) => count > 1).map(([word]) => word),
    uniqueCandidateCount: frequencies.size,
    totalCandidateCount: tokens.length,
    silenceIntervals: [],
    totalSpeechMs: durationMs,
    responseLatencyMs: input.responseLatencyMs ?? null,
    durationMs,
  };
}
