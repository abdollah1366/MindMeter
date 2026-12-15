/**
 * شاخص‌های دیجیتال پژوهشی MoCA (فاز ۱۳) — تعاریف + محاسبه از داده‌ی ذخیره‌شده‌ی واقعی.
 *
 * قواعد: فقط چیزی محاسبه می‌شود که واقعاً ثبت شده است؛ داده‌ی غایب null می‌ماند
 * (هرگز صفر). هیچ شاخصی وارد نمره‌ی استاندارد ۳۰ نمی‌شود و هیچ «سن مغزی/احتمال
 * زوال» ساخته نمی‌شود. وضعیت همه: exploratory / NOT_VALIDATED.
 */

export type MetricDefinition = {
  id: string;
  labelFa: string;
  definitionFa: string;
  unit: string;
  methodFa: string;
  dataSource: string;
  validationStatus: "exploratory-not-validated";
};

export const COGNITIVE_METRIC_DEFINITIONS: readonly MetricDefinition[] = [
  {
    id: "speech-duration",
    labelFa: "مدت گفتار",
    definitionFa: "مدت ضبط صوتی پاسخ به ثانیه",
    unit: "s",
    methodFa: "مدت فایل ضبط‌شده (durationMs)",
    dataSource: "MocaAudioRecording.durationMs",
    validationStatus: "exploratory-not-validated",
  },
  {
    id: "speech-rate",
    labelFa: "سرعت گفتار",
    definitionFa: "تعداد واژه‌ی رونویسی تقسیم بر مدت گفتار",
    unit: "واژه/دقیقه",
    methodFa: "واژه‌های متن رونویسی‌شده ÷ مدت ضبط",
    dataSource: "transcript + recording duration",
    validationStatus: "exploratory-not-validated",
  },
  {
    id: "repetition-frequency",
    labelFa: "بسشامد تکرار واژه در پاسخ",
    definitionFa: "بیشترین تکرار پیاپی یک واژه در متن پاسخ",
    unit: "بار",
    methodFa: "اسکن توالی واژه‌های نرمال‌شده",
    dataSource: "transcriptNormalized",
    validationStatus: "exploratory-not-validated",
  },
  {
    id: "drawing-duration",
    labelFa: "مدت نقاشی",
    definitionFa: "بازه‌ی زمانی اولین تا آخرین نقطه‌ی نقاشی",
    unit: "s",
    methodFa: "max(t) − min(t) روی همه‌ی نقاط ضربه‌ها",
    dataSource: "MocaDrawingRecord.strokesJson",
    validationStatus: "exploratory-not-validated",
  },
  {
    id: "stroke-count",
    labelFa: "تعداد ضربه‌ها",
    definitionFa: "تعداد سکته‌های قلم (strokes)",
    unit: "عدد",
    methodFa: "شمارش strokeهای ذخیره‌شده",
    dataSource: "MocaDrawingRecord.strokesJson",
    validationStatus: "exploratory-not-validated",
  },
  {
    id: "pen-lifts",
    labelFa: "بلندکردن قلم",
    definitionFa: "تعداد پایان سکته‌ها (هر سکته یک بلندکردن در انتها)",
    unit: "عدد",
    methodFa: "stroke count − ۱ (در صورت وجود سکته)",
    dataSource: "MocaDrawingRecord.strokesJson",
    validationStatus: "exploratory-not-validated",
  },
  {
    id: "drawing-path-length",
    labelFa: "طول مسیر نقاشی",
    definitionFa: "مجموع طول سگمنت‌های داخل هر سکته (مختصات نرمال‌شده)",
    unit: "نسبی (۰..۱)",
    methodFa: "جمع فاصله‌های اقلیدسی نقاط متوالی هر سکته",
    dataSource: "MocaDrawingRecord.strokesJson",
    validationStatus: "exploratory-not-validated",
  },
  {
    id: "trail-completion-time",
    labelFa: "زمان تکمیل Trail Making",
    definitionFa: "زمان اولین انتخاب تا انتخاب گره پایانی",
    unit: "s",
    methodFa: "completionMs ذخیره‌شده در نتیجه‌ی تعاملی",
    dataSource: "rawResponseJson.trail.completionMs",
    validationStatus: "exploratory-not-validated",
  },
  {
    id: "trail-incorrect-connections",
    labelFa: "اتصال‌های نادرست Trail",
    definitionFa: "تعداد ضربه روی گره‌ی نادرست نسبت به توالی موردانتظار",
    unit: "عدد",
    methodFa: "شمارش رویدادهای ناموفق در کامپوننت تعاملی",
    dataSource: "rawResponseJson.trail.incorrectConnections",
    validationStatus: "exploratory-not-validated",
  },
  {
    id: "task-completion-time",
    labelFa: "مدت کل اجرا",
    definitionFa: "فاصله‌ی شروع تا پایان جلسه",
    unit: "s",
    methodFa: "completedAt − startedAt جلسه",
    dataSource: "MocaSession",
    validationStatus: "exploratory-not-validated",
  },
];

export type StrokeLike = { points?: { x: number; y: number; t?: number }[] };

export function drawingMetrics(strokes: readonly StrokeLike[] | null | undefined): {
  durationMs: number | null;
  strokeCount: number | null;
  penLifts: number | null;
  pathLength: number | null;
} {
  if (!strokes || !strokes.length) return { durationMs: null, strokeCount: null, penLifts: null, pathLength: null };
  let minT = Infinity;
  let maxT = -Infinity;
  let length = 0;
  let points = 0;
  for (const stroke of strokes) {
    const pts = stroke.points ?? [];
    points += pts.length;
    for (let i = 0; i < pts.length; i++) {
      const t = pts[i].t;
      if (typeof t === "number") {
        minT = Math.min(minT, t);
        maxT = Math.max(maxT, t);
      }
      if (i > 0) length += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    }
  }
  return {
    durationMs: points && Number.isFinite(minT) && maxT > minT ? Math.round(maxT - minT) : null,
    strokeCount: strokes.length,
    penLifts: Math.max(0, strokes.length - 1),
    pathLength: points > 1 ? Math.round(length * 10000) / 10000 : null,
  };
}

export function speechRateWpm(transcript: string | null | undefined, durationMs: number | null | undefined): number | null {
  if (!transcript?.trim() || !durationMs || durationMs <= 0) return null;
  const words = transcript.trim().split(/\s+/).filter(Boolean).length;
  return Math.round((words / (durationMs / 60000)) * 10) / 10;
}

export function maxRepeatedTokenRun(transcript: string | null | undefined): number | null {
  if (!transcript?.trim()) return null;
  const tokens = transcript.trim().split(/\s+/);
  let best = 1;
  let run = 1;
  for (let i = 1; i < tokens.length; i++) {
    run = tokens[i] === tokens[i - 1] ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

export type CognitiveMetricRow = MetricDefinition & { value: number | null };

export function buildCognitiveMetrics(input: {
  strokes?: readonly StrokeLike[] | null;
  speechDurationMs?: number | null;
  transcriptNormalized?: string | null;
  trail?: { completionMs?: number | null; incorrectConnections?: number | null } | null;
  sessionDurationMs?: number | null;
}): CognitiveMetricRow[] {
  const drawing = drawingMetrics(input.strokes ?? null);
  const values: Record<string, number | null> = {
    "speech-duration": input.speechDurationMs ?? null,
    "speech-rate": speechRateWpm(input.transcriptNormalized, input.speechDurationMs),
    "repetition-frequency": maxRepeatedTokenRun(input.transcriptNormalized),
    "drawing-duration": drawing.durationMs,
    "stroke-count": drawing.strokeCount,
    "pen-lifts": drawing.penLifts,
    "drawing-path-length": drawing.pathLength,
    "trail-completion-time": input.trail?.completionMs ?? null,
    "trail-incorrect-connections": input.trail?.incorrectConnections ?? null,
    "task-completion-time": input.sessionDurationMs ?? null,
  };
  return COGNITIVE_METRIC_DEFINITIONS.map((def) => ({ ...def, value: values[def.id] ?? null }));
}
