/**
 * خروجی CSV پژوهش: خلاصه‌ی طولی، داده‌ی خام، مقایسه‌ی پیش/پس و واژه‌نامه.
 * قواعد: UTF-8 با BOM، ستون‌های پایدار، زمان به میلی‌ثانیه، بدون اطلاعات هویتی،
 * و ایمن‌سازی متن در برابر اجرای فرمول در Excel.
 */

import { RESEARCH_QUALITY_LABEL, RESEARCH_TASK_SHORT } from "./research-types";

export type CsvPrimitive = string | number | boolean | null | undefined;

const FORMULA_START = /^[=+\-@\t\r]/;

/** متن را برای Excel ایمن می‌کند؛ اعداد منفی باید از نوع number عبور کنند تا فرمول تلقی نشوند. */
export function excelSafeText(value: string): string {
  return FORMULA_START.test(value) ? `'${value}` : value;
}

function csvValue(value: CsvPrimitive): string {
  if (value == null) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "1" : "0";
  const safe = excelSafeText(value);
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildCsv(headers: string[], rows: CsvPrimitive[][]): string {
  const lines = [headers.map(csvValue).join(",")];
  for (const row of rows) lines.push(row.map(csvValue).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export type ResearchMetricValue = number | string | boolean | null;

export type ResearchSummaryRow = {
  studyCode: string;
  studyTitle: string;
  researchCode: string;
  sessionLabel: string;
  sessionSequence: number | null;
  taskKey: string;
  runId: string;
  protocolVersion: number;
  scoringVersion: string;
  runStatus: string;
  qualityStatus: string;
  qualityReason: string;
  scoreMain: number | null;
  validEvents: number;
  selectedForAnalysis: boolean;
  startedAt: string | null;
  completedAt: string | null;
  deviceType: string;
  inputType: string;
  interventionGapDays: number | null;
  metrics: Record<string, ResearchMetricValue>;
};

const METRIC_COLUMNS = [
  "hits",
  "misses",
  "falseAlarms",
  "correctRejections",
  "validTargets",
  "validNonTargets",
  "omissionRate",
  "falseAlarmRate",
  "aPrime",
  "medianHitRtMs",
  "betweenSearchErrors",
  "withinSearchErrors",
  "selections",
  "completeBlocks",
  "totalBlocks",
  "coverageRate",
  "durationMs",
  "goValid",
  "stopValid",
  "stopSuccessRate",
  "pRespondStop",
  "goOmissionRate",
  "directionErrorRate",
  "interruptionRate",
  "meanGoRtMs",
  "meanStopFailureRtMs",
  "meanSsdMs",
  "ssrtMs",
  "excludedEvents",
  "excludedSelections",
  "totalTrials",
] as const;

export const SUMMARY_HEADERS = [
  "study_code",
  "study_title",
  "research_code",
  "session_label",
  "session_sequence",
  "task_key",
  "run_id",
  "protocol_version",
  "scoring_version",
  "run_status",
  "quality_status",
  "quality_reason",
  "score_main",
  "score_direction",
  "valid_events",
  "selected_for_analysis",
  "started_at",
  "completed_at",
  "device_type",
  "input_type",
  "intervention_gap_days",
  ...METRIC_COLUMNS.map((key) => `metric_${key}`),
];

export function scoreDirection(taskKey: string): string {
  if (taskKey === "vs") return "lower_is_better";
  return "higher_is_better";
}

export function buildSummaryCsv(rows: ResearchSummaryRow[]): string {
  return buildCsv(
    SUMMARY_HEADERS,
    rows.map((row) => [
      row.studyCode,
      row.studyTitle,
      row.researchCode,
      row.sessionLabel,
      row.sessionSequence,
      row.taskKey,
      row.runId,
      row.protocolVersion,
      row.scoringVersion,
      row.runStatus,
      row.qualityStatus,
      row.qualityReason,
      row.scoreMain,
      scoreDirection(row.taskKey),
      row.validEvents,
      row.selectedForAnalysis,
      row.startedAt,
      row.completedAt,
      row.deviceType,
      row.inputType,
      row.interventionGapDays,
      ...METRIC_COLUMNS.map((key) => row.metrics[key] ?? null),
    ]),
  );
}

export type ResearchRawRow = {
  runId: string;
  studyCode: string;
  researchCode: string;
  sessionLabel: string;
  taskKey: string;
  protocolVersion: number;
  scoringVersion: string;
  clientEventId: string;
  kind: string;
  practice: boolean;
  blockIndex: number;
  sequence: number;
  stimulus: string;
  isTarget: boolean | null;
  position: number | null;
  round: number | null;
  response: string;
  outcome: string;
  onsetMs: number;
  rtMs: number | null;
  flags: string[];
  extra: Record<string, unknown>;
};

export const RAW_HEADERS = [
  "run_id",
  "study_code",
  "research_code",
  "session_label",
  "task_key",
  "protocol_version",
  "scoring_version",
  "client_event_id",
  "event_kind",
  "practice",
  "block_index",
  "sequence",
  "stimulus",
  "is_target",
  "position",
  "round",
  "response",
  "outcome",
  "onset_ms",
  "rt_ms",
  "flags",
  "extra_json",
];

export function buildRawCsv(rows: ResearchRawRow[]): string {
  return buildCsv(
    RAW_HEADERS,
    rows.map((row) => [
      row.runId,
      row.studyCode,
      row.researchCode,
      row.sessionLabel,
      row.taskKey,
      row.protocolVersion,
      row.scoringVersion,
      row.clientEventId,
      row.kind,
      row.practice,
      row.blockIndex,
      row.sequence,
      row.stimulus,
      row.isTarget,
      row.position,
      row.round,
      row.response,
      row.outcome,
      row.onsetMs,
      row.rtMs,
      row.flags.join(";"),
      JSON.stringify(row.extra ?? {}),
    ]),
  );
}

export type ResearchComparisonRow = {
  studyCode: string;
  researchCode: string;
  taskKey: string;
  preRunId: string | null;
  postRunId: string | null;
  preScore: number | null;
  postScore: number | null;
  changePostMinusPre: number | null;
  preQuality: string | null;
  postQuality: string | null;
  status: string;
};

export const COMPARISON_HEADERS = [
  "study_code",
  "research_code",
  "task_key",
  "pre_run_id",
  "post_run_id",
  "pre_score",
  "post_score",
  "change_post_minus_pre",
  "pre_quality",
  "post_quality",
  "comparison_status",
];

export function buildComparisonCsv(rows: ResearchComparisonRow[]): string {
  return buildCsv(
    COMPARISON_HEADERS,
    rows.map((row) => [
      row.studyCode,
      row.researchCode,
      row.taskKey,
      row.preRunId,
      row.postRunId,
      row.preScore,
      row.postScore,
      row.changePostMinusPre,
      row.preQuality,
      row.postQuality,
      row.status,
    ]),
  );
}

type DictionaryRow = {
  column: string;
  section: string;
  description: string;
  unit: string;
  direction: string;
  codes: string;
};

function dictionaryRows(): DictionaryRow[] {
  const base: DictionaryRow[] = [
    ["study_code", "شناسه", "کد یکتای مطالعه", "", "", ""],
    ["study_title", "شناسه", "عنوان مطالعه", "", "", ""],
    ["research_code", "شناسه", "کد پژوهشی شرکت‌کننده (بدون نام یا اطلاعات هویتی)", "", "", ""],
    ["session_label", "نوبت", "نوع نوبت ارزیابی", "", "", "PRE=پیش‌آزمون؛ POST=پس‌آزمون؛ FOLLOW_UP=پیگیری؛ CUSTOM=سفارشی"],
    ["session_sequence", "نوبت", "شماره ترتیبی نوبت در همان نوع", "شماره", "", ""],
    ["task_key", "تکلیف", "شناسه آزمون", "", "", "cpt؛ vs؛ sst"],
    ["run_id", "اجرا", "شناسه یکتای اجرا؛ کلید اتصال خلاصه و داده خام", "", "", ""],
    ["protocol_version", "اجرا", "شماره نسخه پروتکل که در شروع اجرا ثابت شده است", "شماره", "", ""],
    ["scoring_version", "اجرا", "نسخه الگوریتم نمره‌دهی", "", "", "research-1"],
    ["run_status", "اجرا", "وضعیت اجرا", "", "", "RUNNING؛ COMPLETED؛ INCOMPLETE"],
    ["quality_status", "کیفیت", "وضعیت کیفیت داده", "", "", "OK؛ FLAGGED؛ INVALID"],
    ["quality_reason", "کیفیت", "دلیل پرچم یا نامعتبر بودن", "", "", ""],
    ["score_main", "نمره", "نمره اصلی آزمون", "", "بسته به آزمون", "CPT: d′ (بالاتر بهتر)؛ VS: خطای بین‌جست‌وجو (کمتر بهتر)؛ SST: SSRT (کمتر بهتر)"],
    ["score_direction", "نمره", "جهت مطلوب نمره اصلی", "", "", "higher_is_better؛ lower_is_better"],
    ["valid_events", "کیفیت", "تعداد کوشش/انتخاب معتبر واردشده در نمره", "تعداد", "", ""],
    ["selected_for_analysis", "انتخاب", "اجرای منتخب برای تحلیل", "", "", "1=منتخب؛ 0=غیرمنتخب"],
    ["started_at", "زمان", "زمان شروع اجرا (ISO 8601)", "", "", ""],
    ["completed_at", "زمان", "زمان تکمیل اجرا (ISO 8601)", "", "", ""],
    ["device_type", "دستگاه", "نوع دستگاه ثبت‌شده", "", "", ""],
    ["input_type", "دستگاه", "نوع ورودی ثبت‌شده", "", "", "keyboard؛ touch؛ mouse"],
    ["intervention_gap_days", "زمان", "فاصله روز از آخرین جلسه مداخله تا تکمیل نوبت", "روز", "", ""],
  ].map(([column, section, description, unit, direction, codes]) => ({ column, section, description, unit, direction, codes }));

  const metrics: Record<string, [string, string, string]> = {
    hits: ["CPT: تعداد تشخیص درست هدف", "تعداد", ""],
    misses: ["CPT: تعداد حذف هدف", "تعداد", ""],
    falseAlarms: ["CPT: پاسخ اشتباه به غیرهدف", "تعداد", ""],
    correctRejections: ["CPT: رد صحیح غیرهدف", "تعداد", ""],
    validTargets: ["CPT: کوشش معتبر هدف", "تعداد", ""],
    validNonTargets: ["CPT: کوشش معتبر غیرهدف", "تعداد", ""],
    omissionRate: ["CPT: نرخ حذف هدف", "نسبت ۰ تا ۱", "کمتر بهتر"],
    falseAlarmRate: ["CPT: نرخ پاسخ اشتباه", "نسبت ۰ تا ۱", "کمتر بهتر"],
    aPrime: ["CPT/RVP: شاخص حساسیت تشخیص هدف A′ (شاخص اصلی پروپوزال)", "۰ تا ۱", "بالاتر بهتر"],
    medianHitRtMs: ["CPT: میانه زمان واکنش پاسخ‌های درست", "میلی‌ثانیه", ""],
    betweenSearchErrors: ["VS: مجموع خطاهای بین جست‌وجوها (نمره اصلی)", "تعداد", "کمتر بهتر"],
    withinSearchErrors: ["VS: خطاهای بازگشت به مکان بررسی‌شده در همان جست‌وجو", "تعداد", "کمتر بهتر"],
    selections: ["VS: تعداد انتخاب معتبر", "تعداد", ""],
    completeBlocks: ["VS: تعداد بلوک کامل‌شده", "تعداد", ""],
    totalBlocks: ["VS: تعداد کل بلوک‌های رسمی", "تعداد", ""],
    coverageRate: ["VS: نسبت بلوک‌های کامل‌شده", "نسبت ۰ تا ۱", ""],
    durationMs: ["VS: مدت اجرای رسمی", "میلی‌ثانیه", ""],
    goValid: ["SST: تعداد کوشش معتبر Go", "تعداد", ""],
    stopValid: ["SST: تعداد کوشش معتبر Stop", "تعداد", ""],
    stopSuccessRate: ["SST: نرخ توقف موفق", "نسبت ۰ تا ۱", "بالاتر بهتر"],
    pRespondStop: ["SST: نرخ پاسخ در کوشش‌های Stop", "نسبت ۰ تا ۱", ""],
    goOmissionRate: ["SST: نرخ حذف Go", "نسبت ۰ تا ۱", "کمتر بهتر"],
    directionErrorRate: ["SST: نرخ خطای جهت در پاسخ‌های Go", "نسبت ۰ تا ۱", "کمتر بهتر"],
    interruptionRate: ["SST: نرخ کوشش‌های دارای وقفه/از دست رفتن تمرکز", "نسبت ۰ تا ۱", "کمتر بهتر"],
    meanGoRtMs: ["SST: میانگین زمان واکنش Go", "میلی‌ثانیه", ""],
    meanStopFailureRtMs: ["SST: میانگین زمان پاسخ Stop ناموفق", "میلی‌ثانیه", ""],
    meanSsdMs: ["SST: میانگین SSD اندازه‌گیری‌شده در Stop معتبر", "میلی‌ثانیه", ""],
    ssrtMs: ["SST: SSRT به روش integration (نمره اصلی)", "میلی‌ثانیه", "کمتر بهتر"],
    excludedEvents: ["تعداد رویداد حذف‌شده به دلیل پرچم کیفیت", "تعداد", ""],
    excludedSelections: ["VS: انتخاب حذف‌شده به دلیل پرچم کیفیت", "تعداد", ""],
    totalTrials: ["تعداد کل کوشش/رویداد رسمی", "تعداد", ""],
  };
  return [
    ...base,
    ...Object.entries(metrics).map(([column, [description, unit, direction]]) => ({
      column: `metric_${column}`,
      section: "شاخص",
      description,
      unit,
      direction,
      codes: "",
    })),
    {
      column: "flags",
      section: "کیفیت",
      description: "پرچم‌های کیفیت هر رویداد خام",
      unit: "",
      direction: "",
      codes: "late؛ early؛ held؛ repeated؛ blur؛ interruption؛ timing-error؛ direction-error",
    },
    {
      column: "extra_json",
      section: "خام",
      description: "داده تکمیلی هر کوشش (SSD برنامه‌ریزی‌شده/اندازه‌گیری‌شده، جهت و ...)",
      unit: "",
      direction: "",
      codes: "",
    },
    {
      column: "practice",
      section: "خام",
      description: "آیا رویداد مربوط به مرحله تمرینی است؟ برای نمره رسمی فقط practice=0 را استفاده کنید.",
      unit: "",
      direction: "",
      codes: "0=رسمی؛ 1=تمرین",
    },
    {
      column: "comparison_status",
      section: "مقایسه",
      description: "وضعیت مقایسه پیش/پس اجراهای منتخب",
      unit: "",
      direction: "",
      codes: "complete؛ missing_pre؛ missing_post؛ invalid_pre؛ invalid_post",
    },
  ];
}

export function buildDictionaryCsv(): string {
  const rows = dictionaryRows();
  return buildCsv(
    ["column", "section", "description_fa", "unit", "direction", "codes"],
    rows.map((row) => [row.column, row.section, row.description, row.unit, row.direction, row.codes]),
  );
}

export function qualityLabel(status: string): string {
  return RESEARCH_QUALITY_LABEL[status] ?? status;
}

export function taskShort(taskKey: string): string {
  return RESEARCH_TASK_SHORT[taskKey as keyof typeof RESEARCH_TASK_SHORT] ?? taskKey;
}
