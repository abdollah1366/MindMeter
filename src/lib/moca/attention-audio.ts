/**
 * تکلیف توجه شنیداری (فاز ۳ دیجیتال) — توالی تن قطعی و ارزیابی ضربه‌ها.
 *
 * محرک فقط صوتی است (تن استاندارد در برابر تن هدف)؛ هیچ سرنخ دیداری برای
 * هدف وجود ندارد. زمان‌بندی محرک‌ها بر حسب میلی‌ثانیه‌ی نسبی از شروع
 * توالی ثبت می‌شود تا پاسخ لمسی/کلید با آن مقایسه شود. طبقه‌بندی شناختی
 * در این فاز انجام نمی‌شود — فقط ثبت فنی ضربه‌ها (hit/miss برای گزارش خام).
 */

import { createResearchRng } from "../research-plan";

export type AuditoryTone = {
  index: number;
  /** زمان برنامه‌ریزی‌شده‌ی شروع تن (ms از شروع توالی) */
  startMs: number;
  durationMs: number;
  frequencyHz: number;
  isTarget: boolean;
};

export type AuditoryAttentionConfig = {
  tones: number;
  intervalMs: number;
  toneDurationMs: number;
  targetRatio: number;
  standardHz: number;
  targetHz: number;
};

export const DEFAULT_AUDITORY_ATTENTION_CONFIG: AuditoryAttentionConfig = {
  tones: 24,
  intervalMs: 950,
  toneDurationMs: 220,
  targetRatio: 0.2,
  standardHz: 660,
  targetHz: 990,
};

export function buildAuditoryToneSequence(
  seed: string,
  config: AuditoryAttentionConfig = DEFAULT_AUDITORY_ATTENTION_CONFIG,
): AuditoryTone[] {
  const rng = createResearchRng(seed);
  const targetCount = Math.max(1, Math.round(config.tones * config.targetRatio));
  const flags = Array.from({ length: config.tones }, (_, i) => i < targetCount);
  for (let i = flags.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [flags[i], flags[j]] = [flags[j], flags[i]];
  }
  return flags.map((isTarget, index) => ({
    index,
    startMs: index * config.intervalMs,
    durationMs: config.toneDurationMs,
    frequencyHz: isTarget ? config.targetHz : config.standardHz,
    isTarget,
  }));
}

export type ToneTap = { atMs: number; source: "touch" | "keyboard" };

export type AuditoryPlaybackEvent = {
  type: "playback-started" | "tone-presented" | "playback-completed" | "playback-interrupted";
  /** میلی‌ثانیه از شروع توالی بر اساس ساعت یکنوا (performance.now) */
  atMs: number;
  toneIndex?: number;
  scheduledMs?: number;
};

export type AuditoryAttentionResult = {
  hits: number;
  misses: number;
  falseAlarms: number;
  taps: ToneTap[];
  /** پنجره‌ی پذیرش پاسخ حول هر تن هدف (ms)؛ پارامتر پروتکل است، نه قاعده‌ی بالینی جدید. */
  windowMs: number;
  /** رویدادهای پخش (فاز ۱۱) — وقفه فنی هرگز به‌عنوان خطای شناختی شمرده نمی‌شود. */
  playbackEvents?: AuditoryPlaybackEvent[];
};

/**
 * امتیاز خام ضربه‌ها (فقط گزارش فنی): ضربه داخل پنجره‌ی تن هدف = hit؛
 * تن هدف بدون ضربه = miss؛ ضربه خارج از پنجره = false alarm.
 */
export function evaluateToneTaps(
  tones: readonly AuditoryTone[],
  taps: readonly ToneTap[],
  windowMs = 600,
): AuditoryAttentionResult {
  const targetTones = tones.filter((tone) => tone.isTarget);
  const usedTapIndexes = new Set<number>();
  let hits = 0;
  for (const tone of targetTones) {
    const matchIndex = taps.findIndex(
      (tap, tapIndex) => !usedTapIndexes.has(tapIndex) && tap.atMs >= tone.startMs && tap.atMs <= tone.startMs + tone.durationMs + windowMs,
    );
    if (matchIndex >= 0) {
      usedTapIndexes.add(matchIndex);
      hits++;
    }
  }
  const falseAlarms = taps.length - usedTapIndexes.size;
  return {
    hits,
    misses: targetTones.length - hits,
    falseAlarms,
    taps: [...taps],
    windowMs,
  };
}
