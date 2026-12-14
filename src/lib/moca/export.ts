/**
 * خروجی پژوهشی ناشناس MoCA (فاز ۵): خلاصه، قلم‌ها و نشانگرهای آزمایشی جدا.
 *
 * ناشناس‌سازی: شناسه‌ی بیمار با هش SHA-256 نمک‌دار جایگزین می‌شود
 * (P-<12 hex>)؛ نام/موبایل/شناسه‌ی کاربر هرگز در خروجی نیست. رونویسی و
 * ارجاع فایل صوتی عمداً صادر نمی‌شوند. نمرات استاندارد (خلاصه/قلم‌ها) از
 * نشانگرهای آزمایشی (بایومارکرها) در فایل جدا صادر می‌شوند تا هیچ تحلیل
 * پژوهشی ناخواسته آن‌ها را با نمره‌ی MoCA خلط نکند.
 * CSV با BOM و ایمن‌سازی فرمول Excel از buildCsv مشترک استفاده می‌کند.
 */

import { createHash } from "node:crypto";
import { buildCsv } from "../research-export";
import type { MocaDomainKey } from "./types";

export type MocaResearchSessionRow = {
  patientId: string;
  contentVersion: string;
  administrationMode: string;
  status: string;
  age: number | null;
  educationYears: number | null;
  startedAt: Date | string;
  completedAt: Date | string | null;
  rawTotalScore: number | null;
  educationAdjustment: number;
  adjustedTotalScore: number | null;
  interruptionFlagged: boolean;
  domainScores: Partial<Record<MocaDomainKey, number | null>>;
};

export function mocaResearchPseudonym(patientId: string, salt: string): string {
  const hex = createHash("sha256").update(`${salt}:${patientId}`).digest("hex");
  return `P-${hex.slice(0, 12)}`;
}

const SUMMARY_HEADERS = [
  "subject_pseudonym",
  "content_version",
  "administration_mode",
  "session_status",
  "age_years",
  "education_years",
  "started_at",
  "completed_at",
  "raw_total_score",
  "education_adjustment",
  "adjusted_total_score",
  "interruption_flagged",
  "domain_visuospatial_executive",
  "domain_naming",
  "domain_attention",
  "domain_language",
  "domain_abstraction",
  "domain_delayed_recall",
  "domain_orientation",
];

export const MOCA_SUMMARY_HEADERS = SUMMARY_HEADERS;

function isoDateOnly(value: Date | string | null): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

export function buildMocaSummaryRows(sessions: readonly MocaResearchSessionRow[], salt: string): (string | number | boolean | null)[][] {
  return sessions.map((session) => {
    const d = session.domainScores ?? {};
    return [
      mocaResearchPseudonym(session.patientId, salt),
      session.contentVersion,
      session.administrationMode,
      session.status,
      session.age,
      session.educationYears,
      isoDateOnly(session.startedAt),
      isoDateOnly(session.completedAt),
      session.rawTotalScore,
      session.educationAdjustment,
      session.adjustedTotalScore,
      session.interruptionFlagged ? 1 : 0,
      d.visuospatialExecutive ?? null,
      d.naming ?? null,
      d.attention ?? null,
      d.language ?? null,
      d.abstraction ?? null,
      d.delayedRecall ?? null,
      d.orientation ?? null,
    ];
  });
}

export function buildMocaSummaryCsv(sessions: readonly MocaResearchSessionRow[], salt: string): string {
  return buildCsv(SUMMARY_HEADERS, buildMocaSummaryRows(sessions, salt));
}

export type MocaResearchItemRow = {
  patientId: string;
  itemKey: string;
  domain: string;
  maxScore: number;
  score: number | null;
  missing: boolean;
  cueLevel: string | null;
  qualityFlags: string[];
};

export const MOCA_ITEM_HEADERS = [
  "subject_pseudonym",
  "item_key",
  "domain",
  "max_score",
  "score",
  "missing",
  "cue_level",
  "quality_flags",
];

export function buildMocaItemRows(rows: readonly MocaResearchItemRow[], salt: string): (string | number | null)[][] {
  return rows.map((row) => [
    mocaResearchPseudonym(row.patientId, salt),
    row.itemKey,
    row.domain,
    row.maxScore,
    row.score,
    row.missing ? 1 : 0,
    row.cueLevel ?? "",
    row.qualityFlags.join(";"),
  ]);
}

export function buildMocaItemsCsv(rows: readonly MocaResearchItemRow[], salt: string): string {
  return buildCsv(MOCA_ITEM_HEADERS, buildMocaItemRows(rows, salt));
}

export type MocaResearchBiomarkerRow = {
  patientId: string;
  itemKey: string;
  biomarker: string;
  value: number | string | boolean | null;
};

export const MOCA_BIOMARKER_HEADERS = ["subject_pseudonym", "item_key", "biomarker", "value", "kind"];

export function buildMocaBiomarkerRows(rows: readonly MocaResearchBiomarkerRow[], salt: string): (string | number | boolean | null)[][] {
  return rows.map((row) => [
    mocaResearchPseudonym(row.patientId, salt),
    row.itemKey,
    row.biomarker,
    row.value,
    "experimental-biomarker-not-a-score",
  ]);
}

export function buildMocaBiomarkersCsv(rows: readonly MocaResearchBiomarkerRow[], salt: string): string {
  return buildCsv(MOCA_BIOMARKER_HEADERS, buildMocaBiomarkerRows(rows, salt));
}

export type MocaValidationExportRow = {
  subjectCode: string;
  timepoint: string;
  contentVersion: string | null;
  assessmentOrder: number | null;
  intervalDays: number | null;
  blinded: boolean;
  observationStatus: string;
  paperTotal: number | null;
  digitalTotal: number | null;
  aiAssistedTotal: number | null;
  inclusionCriteria: string;
  exclusionCriteria: string;
  sequence?: string | null;
  paperForm?: string | null;
  digitalForm?: string | null;
  adjudicatedTotal?: number | null;
  referenceStandard?: string | null;
  studyProtocolVersion?: string | null;
};

export const MOCA_VALIDATION_HEADERS = [
  "subject_code",
  "timepoint",
  "content_version",
  "assessment_order",
  "interval_days",
  "blinded",
  "observation_status",
  "paper_total",
  "digital_total",
  "ai_assisted_total",
  "inclusion_criteria",
  "exclusion_criteria",
  "sequence",
  "paper_form",
  "digital_form",
  "adjudicated_total",
  "reference_standard",
  "study_protocol_version",
];

export function buildMocaValidationRows(rows: readonly MocaValidationExportRow[]): (string | number | boolean | null)[][] {
  return rows.map((row) => [
    row.subjectCode,
    row.timepoint,
    row.contentVersion ?? "",
    row.assessmentOrder,
    row.intervalDays,
    row.blinded ? 1 : 0,
    row.observationStatus,
    row.paperTotal,
    row.digitalTotal,
    row.aiAssistedTotal,
    row.inclusionCriteria,
    row.exclusionCriteria,
    row.sequence ?? "",
    row.paperForm ?? "",
    row.digitalForm ?? "",
    row.adjudicatedTotal ?? null,
    row.referenceStandard ?? "",
    row.studyProtocolVersion ?? "",
  ]);
}

export function buildMocaValidationCsv(rows: readonly MocaValidationExportRow[]): string {
  return buildCsv(MOCA_VALIDATION_HEADERS, buildMocaValidationRows(rows));
}

export const MOCA_DICTIONARY_ROWS: [string, string, string, string][] = [
  ["subject_pseudonym", "identity", "شناسه‌ی شبه‌نام پژوهشی (هش نمک‌دار شناسه‌ی بیمار؛ برگشت‌ناپذیر)", ""],
  ["content_version", "assessment", "نسخه‌ی محتوای جلسه", ""],
  ["administration_mode", "assessment", "شیوه‌ی اجرا: SPECIALIST | AI_SUPERVISED | RESEARCH_DEMO", ""],
  ["session_status", "assessment", "وضعیت ماشین حالت جلسه", "CREATED…FINALIZED, CANCELLED"],
  ["age_years", "demographics", "سن هنگام جلسه (سال)", "سال"],
  ["education_years", "demographics", "سال‌های تحصیلات ثبت‌شده در جلسه", "سال"],
  ["raw_total_score", "scores", "نمره‌ی خام استاندارد (فقط نهایی‌شده)", "نمره"],
  ["education_adjustment", "scores", "اصلاح تحصیلات نسخه‌محور", "نمره"],
  ["adjusted_total_score", "scores", "نمره‌ی نهایی تعدیل‌شده (سقف ۳۰)", "نمره"],
  ["domain_*", "scores", "نمره‌ی هر حوزه (جدول خلاصه)؛ نام حوزه در سرستون آمده است", "نمره"],
  ["score (items)", "scores", "نمره‌ی تأییدشده/ثبت‌شده‌ی قلم؛ null یعنی حل‌نشده یا غایب", "نمره"],
  ["missing (items)", "scores", "۱ اگر پاسخ قلم غایب ثبت شده باشد", "۰/۱"],
  ["cue_level (items)", "scores", "سطح سرنخ: spontaneous (خودانگیخته) جدا از category/multiple-choice", ""],
  ["value (biomarkers)", "experimental", "مقدار نشانگر آزمایشی دیجیتال؛ هرگز جزئی از نمره‌ی استاندارد نیست", "متغیر"],
  ["kind (biomarkers)", "experimental", "همیشه experimental-biomarker-not-a-score", ""],
  ["paper_total/digital_total/ai_assisted_total", "validation", "نمره‌های کل سه شیوه در رکورد اعتبارسنجی", "نمره"],
  ["sequence", "validation", "ترتیب متوازن: A=کاغذی اول، B=دیجیتال اول", "A/B"],
  ["adjudicated_total", "validation", "نمره کل نهایی پس از داوری متخصصان", "نمره"],
  ["reference_standard", "validation", "مرجع تشخیصی مستقل POS/NEG (هرگز از نمره کاغذی مشتق نمی‌شود)", "POS/NEG"],
  ["pseudonym_code", "participants", "کد شبه‌نام شرکت‌کننده پژوهشی (MOCA-R-####)؛ بدون شناسه مستقیم", ""],
  ["consent_type/version", "participants", "نوع و نسخه رضایت ثبت‌شده برای هر هدف", ""],
  ["sample_id", "speech", "شناسه کوتاه نمونه گفتار بنچمارک (بدون فایل صوتی)", ""],
  ["human_transcript", "speech", "رونویسی انسانی ارزیاب (نسخه‌ها حفظ می‌شوند)", ""],
  ["ai_transcript/model_id", "speech", "خروجی خام مدل رونویسی + شناسه مدل", ""],
  ["wer/cer", "speech", "خطای واژه/نویسه در برابر رونویسی داوری‌شده انسانی", "نسبت"],
  ["sus_score", "usability", "نمره SUS (۰ تا ۱۰۰) جدا از عملکرد شناختی", "نمره"],
  ["device_class/browser", "devices", "ترکیب دستگاه و مرورگر در رجیستری سازگاری", ""],
];

export const MOCA_DICTIONARY_HEADERS = ["column", "section", "description_fa", "unit_or_codes"];

export function buildMocaDictionaryCsv(): string {
  return buildCsv(MOCA_DICTIONARY_HEADERS, MOCA_DICTIONARY_ROWS);
}

/* ---------------- مجموعه‌داده‌های پژوهشی فاز ۹ ---------------- */

export type MocaParticipantExportRow = {
  pseudonymCode: string;
  studyProtocolVersion: string;
  age: number | null;
  sex: string | null;
  educationYears: number | null;
  educationLevel: string | null;
  primaryLanguage: string;
  accent: string | null;
  hearingLimitation: boolean;
  visualLimitation: boolean;
  motorLimitation: boolean;
  speechLimitation: boolean;
  digitalLiteracy: string | null;
  deviceType: string | null;
};

export const MOCA_PARTICIPANT_HEADERS = [
  "pseudonym_code", "study_protocol_version", "age_years", "sex", "education_years",
  "education_level", "primary_language", "accent", "hearing_limitation", "visual_limitation",
  "motor_limitation", "speech_limitation", "digital_literacy", "device_type",
];

export function buildMocaParticipantRows(rows: readonly MocaParticipantExportRow[]) {
  return rows.map((r) => [
    r.pseudonymCode, r.studyProtocolVersion, r.age, r.sex ?? "", r.educationYears,
    r.educationLevel ?? "", r.primaryLanguage, r.accent ?? "",
    r.hearingLimitation ? 1 : 0, r.visualLimitation ? 1 : 0, r.motorLimitation ? 1 : 0, r.speechLimitation ? 1 : 0,
    r.digitalLiteracy ?? "", r.deviceType ?? "",
  ]);
}

export type MocaSpeechSampleExportRow = {
  sampleId: string;
  category: string;
  datasetSplit: string;
  promptText: string;
  durationMs: number | null;
  ageGroup: string | null;
  accent: string | null;
  deviceType: string | null;
  speechRate: string | null;
};

export const MOCA_SPEECH_SAMPLE_HEADERS = [
  "sample_id", "category", "dataset_split", "prompt_text", "duration_ms",
  "age_group", "accent", "device_type", "speech_rate",
];

export function buildMocaSpeechSampleRows(rows: readonly MocaSpeechSampleExportRow[]) {
  return rows.map((r) => [r.sampleId, r.category, r.datasetSplit, r.promptText, r.durationMs, r.ageGroup ?? "", r.accent ?? "", r.deviceType ?? "", r.speechRate ?? ""]);
}

export type MocaHumanTranscriptExportRow = {
  sampleId: string;
  raterPseudonym: string;
  version: number;
  text: string;
  marksJson: string;
  isAdjudicated: boolean;
};

export const MOCA_HUMAN_TRANSCRIPT_HEADERS = ["sample_id", "rater_pseudonym", "version", "transcript", "marks_json", "adjudicated"];

export function buildMocaHumanTranscriptRows(rows: readonly MocaHumanTranscriptExportRow[]) {
  return rows.map((r) => [r.sampleId, r.raterPseudonym, r.version, r.text, r.marksJson, r.isAdjudicated ? 1 : 0]);
}

export type MocaSpeechRunExportRow = {
  sampleId: string;
  modelId: string;
  rawTranscript: string;
  normalizedTranscript: string;
  qualityFlagsJson: string;
  processingMs: number | null;
  wer: number | null;
  cer: number | null;
};

export const MOCA_SPEECH_RUN_HEADERS = [
  "sample_id", "model_id", "raw_transcript", "normalized_transcript", "quality_flags_json",
  "processing_ms", "wer_vs_human", "cer_vs_human",
];

export function buildMocaSpeechRunRows(rows: readonly MocaSpeechRunExportRow[]) {
  return rows.map((r) => [r.sampleId, r.modelId, r.rawTranscript, r.normalizedTranscript, r.qualityFlagsJson, r.processingMs, r.wer, r.cer]);
}

export type MocaUsabilityExportRow = {
  pseudonymCode: string;
  susScore: number | null;
  completed: boolean;
  abandoned: boolean;
  assistanceCount: number;
  micFailures: number;
  playbackFailures: number;
  drawingProblems: number;
  participantSatisfaction: number | null;
  specialistSatisfaction: number | null;
  deviceType: string | null;
};

export const MOCA_USABILITY_HEADERS = [
  "pseudonym_code", "sus_score", "completed", "abandoned", "assistance_count",
  "mic_failures", "playback_failures", "drawing_problems", "participant_satisfaction",
  "specialist_satisfaction", "device_type",
];

export function buildMocaUsabilityRows(rows: readonly MocaUsabilityExportRow[]) {
  return rows.map((r) => [
    r.pseudonymCode, r.susScore, r.completed ? 1 : 0, r.abandoned ? 1 : 0, r.assistanceCount,
    r.micFailures, r.playbackFailures, r.drawingProblems, r.participantSatisfaction, r.specialistSatisfaction, r.deviceType ?? "",
  ]);
}

export type MocaDeviceExportRow = {
  deviceClass: string;
  browser: string;
  micStatus: string;
  playbackStatus: string;
  touchStatus: string;
  canvasStatus: string;
  networkRecoveryStatus: string;
  rtlStatus: string;
  testedAt: string | null;
};

export const MOCA_DEVICE_HEADERS = [
  "device_class", "browser", "mic_status", "playback_status", "touch_status",
  "canvas_status", "network_recovery_status", "rtl_status", "tested_at",
];

export function buildMocaDeviceRows(rows: readonly MocaDeviceExportRow[]) {
  return rows.map((r) => [r.deviceClass, r.browser, r.micStatus, r.playbackStatus, r.touchStatus, r.canvasStatus, r.networkRecoveryStatus, r.rtlStatus, r.testedAt ?? ""]);
}

export type MocaRetestExportRow = {
  subjectCode: string;
  baselineDigital: number | null;
  retestDigital: number | null;
  intervalDays: number | null;
  contentVersion: string | null;
  sequence: string | null;
};

export const MOCA_RETEST_HEADERS = ["subject_code", "baseline_digital", "retest_digital", "interval_days", "content_version", "sequence"];

export function buildMocaRetestRows(rows: readonly MocaRetestExportRow[]) {
  return rows.map((r) => [r.subjectCode, r.baselineDigital, r.retestDigital, r.intervalDays, r.contentVersion ?? "", r.sequence ?? ""]);
}
