/**
 * تحلیل کیفیت صدای ضبط‌شده (فاز ۳) — تشخیص فعالیت گفتار، سکوت و نویز.
 *
 * ورودی: نمونه‌های سطح صدا (RMS نرمال‌شده‌ی ۰..۱) با زمان نسبی که ضبط‌کننده
 * در طول ضبط جمع می‌کند. خروجی کاملاً قطعی است و فقط پرچم‌های فنی می‌سازد؛
 * نبود گفتار به‌عنوان نقص شناختی تفسیر نمی‌شود (ثبت به‌صورت missing در کنترلر).
 */

export type AudioLevelSample = { tMs: number; rms: number };

export type AudioQualityConfig = {
  voiceThresholdRms: number;
  silenceThresholdRms: number;
  minSpeechMs: number;
  excessiveNoiseRms: number;
};

export const DEFAULT_AUDIO_QUALITY_CONFIG: AudioQualityConfig = {
  voiceThresholdRms: 0.08,
  silenceThresholdRms: 0.02,
  minSpeechMs: 300,
  excessiveNoiseRms: 0.85,
};

export type AudioQualityFlag = "no-speech-detected" | "excessive-noise" | "mostly-silence" | "audio-clipping";

export type AudioQualityReport = {
  durationMs: number;
  speechMs: number;
  silenceMs: number;
  longestSilenceMs: number;
  peakRms: number;
  meanRms: number;
  voiceDetected: boolean;
  quality: "good" | "noisy" | "silent" | "low-speech";
  flags: AudioQualityFlag[];
};

function round2(value: number) {
  return Math.round(value * 10000) / 10000;
}

export function analyzeAudioLevels(
  samples: readonly AudioLevelSample[],
  config: AudioQualityConfig = DEFAULT_AUDIO_QUALITY_CONFIG,
): AudioQualityReport {
  const sorted = [...samples].filter((s) => Number.isFinite(s.tMs) && Number.isFinite(s.rms)).sort((a, b) => a.tMs - b.tMs);

  if (!sorted.length) {
    return {
      durationMs: 0,
      speechMs: 0,
      silenceMs: 0,
      longestSilenceMs: 0,
      peakRms: 0,
      meanRms: 0,
      voiceDetected: false,
      quality: "silent",
      flags: ["no-speech-detected"],
    };
  }

  // مدت هر نمونه از فاصله تا نمونه‌ی بعدی؛ نمونه‌ی آخر از فاصله‌ی قبلی (یا ۱۰۰ms) ارث می‌برد.
  const intervals: number[] = sorted.map((sample, index) => {
    if (index + 1 < sorted.length) return Math.max(0, sorted[index + 1].tMs - sample.tMs);
    if (index > 0) return Math.max(0, sample.tMs - sorted[index - 1].tMs);
    return 100;
  });

  let speechMs = 0;
  let silenceMs = 0;
  let longestSilenceMs = 0;
  let silenceRun = 0;
  let peakRms = 0;
  let weightedSum = 0;
  sorted.forEach((sample, index) => {
    const rms = Math.min(1, Math.max(0, sample.rms));
    const dt = intervals[index];
    peakRms = Math.max(peakRms, rms);
    weightedSum += rms * dt;
    if (rms >= config.voiceThresholdRms) {
      speechMs += dt;
      silenceRun = 0;
    } else {
      silenceRun += dt;
      longestSilenceMs = Math.max(longestSilenceMs, silenceRun);
      if (rms < config.silenceThresholdRms) silenceMs += dt;
    }
  });

  const durationMs = Math.round(intervals.reduce((sum, value) => sum + value, 0));
  const meanRms = durationMs ? round2(weightedSum / durationMs) : 0;
  const voiceDetected = speechMs >= config.minSpeechMs;

  const flags: AudioQualityFlag[] = [];
  if (!voiceDetected) flags.push("no-speech-detected");
  if (peakRms >= config.excessiveNoiseRms) flags.push("excessive-noise");
  if (peakRms >= 0.99) flags.push("audio-clipping");
  if (durationMs > 0 && silenceMs > durationMs * 0.8) flags.push("mostly-silence");

  const quality: AudioQualityReport["quality"] = flags.includes("excessive-noise")
    ? "noisy"
    : !voiceDetected
      ? "silent"
      : speechMs < config.minSpeechMs * 2
        ? "low-speech"
        : "good";

  return {
    durationMs,
    speechMs: Math.round(speechMs),
    silenceMs: Math.round(silenceMs),
    longestSilenceMs: Math.round(longestSilenceMs),
    peakRms: round2(peakRms),
    meanRms,
    voiceDetected,
    quality,
    flags,
  };
}
