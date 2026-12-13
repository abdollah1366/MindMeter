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
];

export const MOCA_DICTIONARY_HEADERS = ["column", "section", "description_fa", "unit_or_codes"];

export function buildMocaDictionaryCsv(): string {
  return buildCsv(MOCA_DICTIONARY_HEADERS, MOCA_DICTIONARY_ROWS);
}
