/**
 * تحلیل پژوهش MoCA (فاز ۹) — توابع خالص و بازتولیدپذیر.
 *
 * قواعد صداقت:
 *  - آزمون‌های این فایل فقط با داده‌های مصنوعیِ با جواب معلوم اعتبارسنجی می‌شوند؛
 *    خروجی آن‌ها هرگز «یافته پژوهشی» محسوب نمی‌شود.
 *  - RCI فقط وقتی محاسبه می‌شود که پارامترهای پایاییِ معتبر صریحاً داده شوند.
 *  - دقت تشخیصی فقط با مرجع مستقل (referenceStandard) معنادار است، نه توافق نمره‌ای.
 */

import { createResearchRng } from "../research-plan";
import { normalizePersianText } from "./normalize-fa";

/* ---------------- تخصیص متوازن (counterbalancing) ---------------- */

/**
 * توالی بازتولیدپذیر A/B با بذر مطالعه: A = کاغذی اول، B = دیجیتال اول.
 * یک جریان RNG واحد برای کل مطالعه تا ترتیب تخصیص مستقل از ترتیب فراخوانی نباشد.
 */
export function allocateSequenceStream(seed: string, count: number): Array<"A" | "B"> {
  const rng = createResearchRng(seed);
  return Array.from({ length: Math.max(0, count) }, () => (rng() < 0.5 ? "A" : "B"));
}

export function nextPseudonymCode(existing: readonly string[]): string {
  let max = 0;
  for (const code of existing) {
    const match = /^MOCA-R-(\d+)$/.exec(code);
    if (match) max = Math.max(max, parseInt(match[1], 10));
  }
  return `MOCA-R-${String(max + 1).padStart(4, "0")}`;
}

/* ---------------- WER/CER با تفکیک خطا ---------------- */

export type WerBreakdown = {
  words: number;
  insertions: number;
  deletions: number;
  substitutions: number;
  wer: number;
  errors: number;
};

function tokenize(text: string): string[] {
  return normalizePersianText(text).split(/\s+/).filter(Boolean);
}

/** فاصله ویرایشی واژه‌ای با backtrace برای شمارش ins/del/sub. */
export function werBreakdown(reference: string, hypothesis: string): WerBreakdown {
  const ref = tokenize(reference);
  const hyp = tokenize(hypothesis);
  const m = ref.length;
  const n = hyp.length;
  const dp: number[][] = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        ref[i - 1] === hyp[j - 1]
          ? dp[i - 1][j - 1]
          : Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + 1);
    }
  }
  let insertions = 0;
  let deletions = 0;
  let substitutions = 0;
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && ref[i - 1] === hyp[j - 1] && dp[i][j] === dp[i - 1][j - 1]) {
      i--; j--;
    } else if (j > 0 && dp[i][j] === dp[i][j - 1] + 1) {
      insertions++; j--;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      deletions++; i--;
    } else if (i > 0 && j > 0) {
      substitutions++; i--; j--;
    } else if (j > 0) {
      insertions++; j--;
    } else {
      deletions++; i--;
    }
  }
  const errors = insertions + deletions + substitutions;
  return {
    words: m,
    insertions,
    deletions,
    substitutions,
    errors,
    wer: m === 0 ? (errors === 0 ? 0 : errors) : errors / m,
  };
}

export function cerBreakdown(reference: string, hypothesis: string): WerBreakdown {
  const ref = [...normalizePersianText(reference).replace(/\s+/g, "")];
  const hyp = [...normalizePersianText(hypothesis).replace(/\s+/g, "")];
  // reuse word machinery on character tokens
  const sub = werBreakdown(ref.join(" "), hyp.join(" "));
  return { ...sub, words: ref.length };
}

export type WerAggregateRow = { reference: string; hypothesis: string; group: string };

export type WerAggregate = {
  n: number;
  totalWords: number;
  insertions: number;
  deletions: number;
  substitutions: number;
  wer: number;
  exactMatchRate: number;
};

function aggregateRows(rows: readonly WerAggregateRow[]): WerAggregate {
  let words = 0, ins = 0, del = 0, sub = 0, exact = 0;
  for (const row of rows) {
    const b = werBreakdown(row.reference, row.hypothesis);
    words += b.words; ins += b.insertions; del += b.deletions; sub += b.substitutions;
    if (tokenize(row.reference).join(" ") === tokenize(row.hypothesis).join(" ")) exact++;
  }
  const errors = ins + del + sub;
  return {
    n: rows.length,
    totalWords: words,
    insertions: ins,
    deletions: del,
    substitutions: sub,
    wer: words === 0 ? (errors === 0 ? 0 : errors) : errors / words,
    exactMatchRate: rows.length ? exact / rows.length : 0,
  };
}

export function aggregateWerByGroup(rows: readonly WerAggregateRow[]): { overall: WerAggregate; byGroup: Record<string, WerAggregate> } {
  const groups = [...new Set(rows.map((r) => r.group))].sort();
  const byGroup: Record<string, WerAggregate> = {};
  for (const g of groups) byGroup[g] = aggregateRows(rows.filter((r) => r.group === g));
  return { overall: aggregateRows(rows), byGroup };
}

/* ---------------- SEM و RCI (فقط با پارامتر معتبر) ---------------- */

/** خطای استاندارد اندازه‌گیری: SEM = SD × √(1 − reliability). reliability نامعتبر → null. */
export function standardErrorOfMeasurement(sd: number, reliability: number | null): number | null {
  if (!Number.isFinite(sd) || sd <= 0 || reliability === null || !Number.isFinite(reliability)) return null;
  if (reliability < 0 || reliability > 1) return null;
  return Math.round(sd * Math.sqrt(1 - reliability) * 10000) / 10000;
}

/**
 * شاخص تغییر پایا — فقط وقتی SEMِ مبتنی بر پایایی معتبر داده شود.
 * نتیجه صرفاً توصیفی است (آستانه ۱٫۹۶ ≈ ۹۵٪) و معناداری بالینی را ثابت نمی‌کند.
 */
export function reliableChangeIndex(
  scoreChange: number,
  sem: number | null,
): { rci: number; beyond95: boolean } | null {
  if (sem === null || !Number.isFinite(sem) || sem <= 0 || !Number.isFinite(scoreChange)) return null;
  const rci = scoreChange / (Math.sqrt(2) * sem);
  return { rci: Math.round(rci * 10000) / 10000, beyond95: Math.abs(rci) > 1.96 };
}

/* ---------------- دقت تشخیصی با فاصله Wilson ---------------- */

export function wilsonInterval(successes: number, total: number, z = 1.96): { estimate: number; lower: number; upper: number } | null {
  if (total <= 0 || successes < 0 || successes > total) return null;
  const p = successes / total;
  const denom = 1 + (z * z) / total;
  const center = (p + (z * z) / (2 * total)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / denom;
  const round4 = (v: number) => Math.round(v * 10000) / 10000;
  return { estimate: round4(p), lower: round4(Math.max(0, center - half)), upper: round4(Math.min(1, center + half)) };
}

export type DiagnosticAccuracy = {
  sensitivity: { estimate: number; lower: number; upper: number } | null;
  specificity: { estimate: number; lower: number; upper: number } | null;
  ppv: { estimate: number; lower: number; upper: number } | null;
  npv: { estimate: number; lower: number; upper: number } | null;
  tp: number; fp: number; tn: number; fn: number;
};

/** فقط با مرجع مستقل POS/NEG معنا دارد؛ ورودی باید از clinical reference واقعی بیاید. */
export function diagnosticAccuracy(tp: number, fp: number, tn: number, fn: number): DiagnosticAccuracy {
  return {
    sensitivity: wilsonInterval(tp, tp + fn),
    specificity: wilsonInterval(tn, tn + fp),
    ppv: wilsonInterval(tp, tp + fp),
    npv: wilsonInterval(tn, tn + fn),
    tp, fp, tn, fn,
  };
}

/* ---------------- کنترل کیفیت داده پژوهشی ---------------- */

export type ResearchQualityIssue = { code: string; severity: "error" | "warning"; detail: string };

export function assessResearchDataQuality(input: {
  participants: readonly { id: string; pseudonymCode: string; studyId: string; createdAt: Date }[];
  consents: readonly { participantId: string; consentType: string; withdrawnAt: Date | null }[];
  validationRecords: readonly {
    subjectCode: string;
    paperTotal: number | null;
    digitalTotal: number | null;
    intervalDays: number | null;
    observationStatus: string;
  }[];
}): ResearchQualityIssue[] {
  const issues: ResearchQualityIssue[] = [];

  const seen = new Map<string, number>();
  for (const p of input.participants) {
    const key = `${p.studyId}:${p.pseudonymCode}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  for (const [key, count] of seen) {
    if (count > 1) issues.push({ code: "duplicate-pseudonym", severity: "error", detail: `${key} ×${count}` });
  }

  const grantedResearch = new Set(
    input.consents.filter((c) => c.consentType === "RESEARCH" && !c.withdrawnAt).map((c) => c.participantId),
  );
  for (const p of input.participants) {
    if (!grantedResearch.has(p.id)) {
      issues.push({ code: "missing-research-consent", severity: "warning", detail: p.pseudonymCode });
    }
  }

  for (const r of input.validationRecords) {
    for (const [label, value] of [["paper", r.paperTotal], ["digital", r.digitalTotal]] as const) {
      if (value !== null && (!Number.isInteger(value) || value < 0 || value > 30)) {
        issues.push({ code: "score-out-of-range", severity: "error", detail: `${r.subjectCode} ${label}=${value}` });
      }
    }
    if (r.intervalDays !== null && r.intervalDays < 0) {
      issues.push({ code: "invalid-interval", severity: "error", detail: `${r.subjectCode} interval=${r.intervalDays}` });
    }
    if (r.paperTotal === null && r.digitalTotal === null && r.observationStatus === "included") {
      issues.push({ code: "missing-reference-rating", severity: "warning", detail: `${r.subjectCode} هر دو نمره خالی ولی included است` });
    }
  }
  return issues;
}
