export const SPEECH_FLUENCY_SAMPLES = [
  {
    id: "S1",
    label: "گفتار خودانگیخته",
    prompt: "از مراجع بخواهید ۲ تا ۳ دقیقه درباره‌ی یک روز معمولی یا آخرین سفرش صحبت کند.",
  },
  {
    id: "S2",
    label: "توصیف تصویر",
    prompt: "یک تصویر صحنه‌دار نشان دهید و از مراجع بخواهید آن را با جزئیات توصیف کند.",
  },
  {
    id: "S3",
    label: "بازگویی داستان",
    prompt: "داستان کوتاهی را برای مراجع بخوانید و از او بخواهید آن را با کلمات خودش بازگو کند.",
  },
] as const;

export const SPEECH_FLUENCY_DOMAINS = [
  {
    id: "F1",
    domain: "overall_fluency",
    label: "روانی کلی",
    description: "پیوستگی و روانی جریان گفتار",
  },
  {
    id: "F2",
    domain: "rate",
    label: "سرعت گفتار",
    description: "تناسب سرعت گفتار با بافت و سن",
  },
  {
    id: "F3",
    domain: "rhythm",
    label: "ریتم و آهنگ",
    description: "آهنگ، تکیه و مکث‌های طبیعی",
  },
  {
    id: "F4",
    domain: "effort",
    label: "کوشش و تنش گفتاری",
    description: "تلاش و تنش قابل مشاهده هنگام گفتار",
  },
] as const;

export const SPEECH_FLUENCY_SCALE = [
  { score: 0, label: "طبیعی" },
  { score: 1, label: "خفیف" },
  { score: 2, label: "متوسط" },
  { score: 3, label: "شدید" },
  { score: 4, label: "بسیار شدید" },
] as const;

export const SPEECH_FLUENCY_SEVERITY_LABELS = [
  "طبیعی",
  "خفیف",
  "متوسط",
  "شدید",
  "بسیار شدید",
] as const;

export type SpeechFluencyPerformance = {
  durationSeconds: number;
  wordsSpoken: number;
  repetitions: number;
  prolongations: number;
  blocks: number;
  interjections: number;
  revisions: number;
};

export type SpeechFluencySummary = {
  stutteredEvents: number;
  otherDisfluencies: number;
  wordsPerMinute: number;
  disfluencyPercent: number;
};

export type SpeechFluencyStoredResult = {
  key: "speech-fluency";
  version: 1;
  sample: { id: string; label: string };
  performance: SpeechFluencyPerformance;
  ratings: { id: string; domain: string; label: string; score: number }[];
  overallSeverity: number;
  summary: SpeechFluencySummary;
  notes: string | null;
  evaluator: {
    clinicianProfileId: string;
    clinicianUserId: string;
    kind: "PSYCHOLOGIST" | "PHYSICIAN";
  };
  assessedAt: string;
};
