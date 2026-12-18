/**
 * موتور امتیازدهی قطعی و نسخه‌پذیر سامانه‌ی فرصت‌های شغلی.
 *
 * - سؤالات بسته (لیکرت، تک‌گزینه‌ای، چندگزینه‌ای، چهارگزینه‌ای، بله/خیر، طیف عددی، ماتریس مهارت)
 *   کاملاً قاعده‌محور و بدون هوش مصنوعی امتیازدهی می‌شوند.
 * - سؤالات تشریحی فقط زمانی وارد امتیاز می‌شوند که امتیاز پیشنهادی/تأییدشده‌ی مدیر
 *   (۰ تا ۵) برای آن‌ها ثبت شده باشد؛ در غیر این صورت مؤلفه «ناقص» می‌شود و هرگز صفر محسوب نمی‌گردد.
 * - صوت اختیاری هرگز در امتیاز اصلی وارد نمی‌شود.
 * - امتیاز هر مؤلفه با فرمول 100 × (raw − min) / (max − min) به بازه‌ی ۰ تا ۱۰۰ نرمال می‌شود.
 */
import { DEFAULT_SCORE_BANDS, type CareerAnswers, type CareerFormDefinition, type CareerQuestionDef, type ScoringConfig, type ScoreBandDef } from "./types";
import { isQuestionActive, isQuestionVisible } from "./validation";

export type ScoreLine = {
  questionKey: string;
  type: string;
  raw: number;
  min: number;
  max: number;
  weight: number;
  complete: boolean;
  reason?: string;
};

export type ComponentScore = {
  key: string;
  label: string;
  weightPct: number;
  applicable: boolean;
  complete: boolean;
  rawScore: number | null;
  minScore: number | null;
  maxScore: number | null;
  normalizedScore: number | null;
  weightedContribution: number | null;
  missingQuestionKeys: string[];
  details: ScoreLine[];
};

export type CareerScoringResult = {
  status: "COMPLETE" | "PARTIAL" | "NOT_SCORED";
  totalScore: number | null;
  bandKey: string | null;
  bandLabel: string | null;
  bandAction: string | null;
  completedWeightPct: number;
  components: ComponentScore[];
  /** سؤالات تشریحی امتیازدهی‌شونده که هنوز امتیاز معتبر ندارند */
  pendingOpenQuestionKeys: string[];
};

export type ScoreOptions = {
  /** امتیاز ۰ تا ۵ سؤالات تشریحی: اولویت با finalScore مدیر، سپس suggestedScore هوش مصنوعی */
  openScores?: Record<string, number>;
};

export function clampScore(value: number, min = 0, max = 100): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function normalizeScore(raw: number, min: number, max: number): number {
  if (!Number.isFinite(raw) || !Number.isFinite(min) || !Number.isFinite(max)) return 0;
  if (max <= min) return 100;
  return round2(clampScore((100 * (raw - min)) / (max - min)));
}

export function resolveBand(totalScore: number, bands?: ScoreBandDef[]): ScoreBandDef {
  const list = bands && bands.length ? bands : DEFAULT_SCORE_BANDS;
  const sorted = [...list].sort((a, b) => b.min - a.min);
  for (const band of sorted) {
    if (totalScore >= band.min && (totalScore < band.max || band.max > 100)) return band;
  }
  return sorted[sorted.length - 1];
}

function isBlank(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") return Object.keys(value as Record<string, unknown>).length === 0;
  return false;
}

type Accumulator = {
  key: string;
  label: string;
  weightPct: number;
  raw: number;
  min: number;
  max: number;
  missing: string[];
  details: ScoreLine[];
  assigned: boolean;
};

function markMissing(acc: Accumulator | undefined, questionKey: string, type: string) {
  if (!acc) return;
  acc.assigned = true;
  acc.missing.push(questionKey);
  acc.details.push({ questionKey, type, raw: 0, min: 0, max: 0, weight: 1, complete: false, reason: "پاسخ کامل یا امتیاز معتبر ثبت نشده است." });
}

function addLine(acc: Accumulator | undefined, line: Omit<ScoreLine, "complete">) {
  if (!acc) return;
  acc.assigned = true;
  acc.raw += line.raw;
  acc.min += line.min;
  acc.max += line.max;
  acc.details.push({ ...line, complete: true });
}

function optionScores(q: CareerQuestionDef): number[] {
  return (q.options ?? []).filter((o) => o.active !== false).map((o) => (Number.isFinite(o.score) ? o.score : 0));
}

/**
 * محاسبه‌ی امتیاز کامل برنامه بر اساس تعریف فرم و قواعد امتیازدهی.
 * خروجی خالص و قابل تکرار است.
 */
export function scoreApplication(
  def: CareerFormDefinition,
  scoring: ScoringConfig | null | undefined,
  answers: CareerAnswers,
  options: ScoreOptions = {},
): CareerScoringResult {
  const dimensions = scoring?.dimensions ?? [];
  if (!scoring || dimensions.length === 0) {
    return {
      status: "NOT_SCORED",
      totalScore: null,
      bandKey: null,
      bandLabel: null,
      bandAction: null,
      completedWeightPct: 0,
      components: [],
      pendingOpenQuestionKeys: [],
    };
  }

  const accs = new Map<string, Accumulator>();
  for (const d of dimensions) {
    accs.set(d.key, { key: d.key, label: d.label, weightPct: d.weightPct, raw: 0, min: 0, max: 0, missing: [], details: [], assigned: false });
  }

  const pending: string[] = [];
  const openScores = options.openScores ?? {};

  for (const section of def.sections) {
    for (const q of section.questions) {
      if (!isQuestionActive(q)) continue;
      if (!isQuestionVisible(q, answers)) continue;
      const value = answers[q.key];
      const isOptionalBlank = q.required === false && isBlank(value);

      // صوت و فایل هرگز وارد امتیاز نمی‌شوند.
      if (q.type === "AUDIO" || q.type === "FILE") continue;

      if (q.type === "SKILL_RATING") {
        const skills = q.skills ?? [];
        const scoped = skills.some((s) => (s.dimensionKey || q.dimensionKey) && accs.has((s.dimensionKey || q.dimensionKey)!));
        if (!scoped) continue;
        if (isOptionalBlank) continue;
        const obj = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
        if (!obj) {
          const seen = new Set<string>();
          for (const s of skills) {
            const dim = s.dimensionKey || q.dimensionKey;
            if (!dim || seen.has(dim) || !accs.has(dim)) continue;
            seen.add(dim);
            markMissing(accs.get(dim), q.key, q.type);
          }
          continue;
        }
        for (const skill of skills) {
          const dimKey = skill.dimensionKey || q.dimensionKey;
          const acc = dimKey ? accs.get(dimKey) : undefined;
          if (!acc) continue;
          const rawValue = obj[skill.key];
          const n = typeof rawValue === "number" ? rawValue : rawValue === null || rawValue === undefined || rawValue === "" ? NaN : Number(rawValue);
          const skillMin = skill.min ?? q.min ?? 1;
          const skillMax = skill.max ?? q.max ?? 5;
          if (!Number.isFinite(n) || n < skillMin || n > skillMax) {
            markMissing(acc, q.key, q.type);
            continue;
          }
          const weight = (q.weight ?? 1) * (skill.weight ?? 1);
          const effective = q.reverse ? skillMin + skillMax - n : n;
          addLine(acc, {
            questionKey: `${q.key}.${skill.key}`,
            type: "SKILL_ITEM",
            raw: effective * weight,
            min: skillMin * weight,
            max: skillMax * weight,
            weight,
          });
        }
        continue;
      }

      const dimKey = q.dimensionKey;
      const acc = dimKey ? accs.get(dimKey) : undefined;
      if (!acc) continue;
      const weight = Number.isFinite(q.weight) && (q.weight ?? 0) > 0 ? (q.weight as number) : 1;

      if (q.type === "LIKERT_5") {
        if (isOptionalBlank) continue;
        const n = typeof value === "number" ? value : Number(value);
        if (!Number.isInteger(n) || n < 1 || n > 5) {
          markMissing(acc, q.key, q.type);
          continue;
        }
        const effective = q.reverse ? 6 - n : n;
        addLine(acc, { questionKey: q.key, type: q.type, raw: effective * weight, min: weight, max: 5 * weight, weight });
        continue;
      }

      if (q.type === "NUMERIC_SCALE") {
        if (isOptionalBlank) continue;
        const n = typeof value === "number" ? value : Number(value);
        const min = q.min ?? 1;
        const max = q.max ?? 5;
        if (!Number.isFinite(n) || n < min || n > max) {
          markMissing(acc, q.key, q.type);
          continue;
        }
        const effective = q.reverse ? min + max - n : n;
        addLine(acc, { questionKey: q.key, type: q.type, raw: effective * weight, min: min * weight, max: max * weight, weight });
        continue;
      }

      if (q.type === "SINGLE_CHOICE" || q.type === "FOUR_OPTION" || q.type === "YES_NO") {
        if (isOptionalBlank) continue;
        const active = (q.options ?? []).filter((o) => o.active !== false);
        const chosen = active.find((o) => o.id === String(value ?? ""));
        const scores = optionScores(q);
        if (!chosen || !scores.length) {
          markMissing(acc, q.key, q.type);
          continue;
        }
        const min = Math.min(...scores);
        const max = Math.max(...scores);
        const score = Number.isFinite(chosen.score) ? chosen.score : 0;
        const effective = q.reverse ? min + max - score : score;
        addLine(acc, { questionKey: q.key, type: q.type, raw: effective * weight, min: min * weight, max: max * weight, weight });
        continue;
      }

      if (q.type === "MULTI_CHOICE") {
        if (isOptionalBlank) continue;
        const active = (q.options ?? []).filter((o) => o.active !== false);
        const chosenIds = Array.isArray(value) ? value.map(String) : typeof value === "string" ? [value] : [];
        const chosen = active.filter((o) => chosenIds.includes(o.id));
        const minSel = Math.max(q.required ? 1 : 0, q.minSelections ?? 0);
        const scores = active.map((o) => (Number.isFinite(o.score) ? o.score : 0)).sort((a, b) => a - b);
        if (chosen.length === 0 || chosen.length < minSel || chosenIds.some((id) => !active.some((o) => o.id === id))) {
          markMissing(acc, q.key, q.type);
          continue;
        }
        const maxSel = Math.min(scores.length, q.maxSelections ?? scores.length);
        const minSum = scores.slice(0, Math.min(minSel, scores.length)).reduce((a, b) => a + b, 0);
        const maxSum = scores.slice(Math.max(0, scores.length - maxSel)).reduce((a, b) => a + b, 0);
        const raw = chosen.reduce((sum, o) => sum + (Number.isFinite(o.score) ? o.score : 0), 0);
        let effective = raw;
        let min = minSum;
        let max = maxSum;
        if (q.reverse) {
          effective = minSum + maxSum - raw;
          [min, max] = [minSum, maxSum];
        }
        if (max < min) max = min;
        addLine(acc, { questionKey: q.key, type: q.type, raw: effective * weight, min: min * weight, max: max * weight, weight });
        continue;
      }

      if ((q.type === "TEXT" || q.type === "TEXTAREA") && q.dimensionKey) {
        const scorable = q.aiAnalysis || q.weight !== undefined;
        if (!scorable) continue;
        if (isOptionalBlank) continue;
        if (typeof value !== "string" || !value.trim()) {
          markMissing(acc, q.key, q.type);
          continue;
        }
        const open = openScores[q.key];
        if (typeof open !== "number" || !Number.isFinite(open) || open < 0 || open > 5) {
          pending.push(q.key);
          markMissing(acc, q.key, q.type);
          continue;
        }
        addLine(acc, { questionKey: q.key, type: q.type, raw: open * weight, min: 0, max: 5 * weight, weight });
        continue;
      }
    }
  }

  const components: ComponentScore[] = [];
  let applicableWeight = 0;
  let completedWeight = 0;
  let weightedSum = 0;

  for (const d of dimensions) {
    const acc = accs.get(d.key)!;
    const applicable = acc.assigned;
    const complete = applicable && acc.missing.length === 0;
    let normalized: number | null = null;
    let weightedContribution: number | null = null;
    if (complete) {
      normalized = normalizeScore(acc.raw, acc.min, acc.max);
      weightedContribution = round2((normalized * d.weightPct) / 100);
    }
    if (applicable) {
      applicableWeight += d.weightPct;
      if (complete && normalized !== null) {
        completedWeight += d.weightPct;
        weightedSum += (normalized * d.weightPct) / 100;
      }
    }
    components.push({
      key: d.key,
      label: d.label,
      weightPct: d.weightPct,
      applicable,
      complete,
      rawScore: applicable ? round2(acc.raw) : null,
      minScore: applicable ? round2(acc.min) : null,
      maxScore: applicable ? round2(acc.max) : null,
      normalizedScore: normalized,
      weightedContribution,
      missingQuestionKeys: [...new Set(acc.missing)],
      details: acc.details,
    });
  }

  if (applicableWeight <= 0) {
    return {
      status: "NOT_SCORED",
      totalScore: null,
      bandKey: null,
      bandLabel: null,
      bandAction: null,
      completedWeightPct: 0,
      components,
      pendingOpenQuestionKeys: [...new Set(pending)],
    };
  }

  // اگر وزن مؤلفه‌های تعریف‌شده ۱۰۰ نباشد، خروجی همچنان نسبت به وزن مؤلفه‌های قابل‌اعمال محاسبه می‌شود
  // تا امتیاز همیشه در بازه‌ی ۰ تا ۱۰۰ بماند. اعتبارسنجی فرم‌ساز مجموع ۱۰۰ را الزام می‌کند.
  const complete = Math.abs(completedWeight - applicableWeight) < 1e-9;
  let totalScore: number | null = null;
  let band: ScoreBandDef | null = null;
  if (completedWeight > 0) {
    totalScore = round2(clampScore((weightedSum / completedWeight) * 100));
    band = resolveBand(totalScore, scoring.bands);
  }

  return {
    status: complete ? "COMPLETE" : "PARTIAL",
    totalScore,
    bandKey: band?.key ?? null,
    bandLabel: band?.label ?? null,
    bandAction: band?.action ?? null,
    completedWeightPct: round2(completedWeight),
    components,
    pendingOpenQuestionKeys: [...new Set(pending)],
  };
}
