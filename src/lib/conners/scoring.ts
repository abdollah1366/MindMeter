/**
 * موتور قطعی نمره‌گذاری کانرز (بدون هوش مصنوعی).
 *
 * قواعد (نسخه نمایشی — با راهنمای رسمی جایگزین می‌شود):
 * - نمره خام هر شاخص = جمع پاسخ‌های گویه‌های همان شاخص (مقیاس ۰ تا ۳).
 * - پاسخ ناقص/نامعتبر در یک شاخص ⇒ نمره آن شاخص null (هرگز صفر حساب نمی‌شود).
 * - ADHD Index مجموعه گویه مستقل خود را دارد و از جمع خرده‌مقیاس‌های دیگر ساخته نمی‌شود.
 * - تبدیل خام→T فقط از جدول هنجاری (از مسیر resolveNorm)؛ بدون هنجار معتبر، T/صدک/طبقه نمایش داده نمی‌شود.
 * - سن خارج از محدوده نسخه ⇒ نمره استاندارد محاسبه نمی‌شود.
 * - گویه معکوس (در صورت وجود در کلید): نمره مؤثر = (کمینه+بیشینه گزینه‌ها) − پاسخ، سپس صفر-مبنا.
 */
import type { PsychTest } from "@/lib/types";
import {
  CONNERS_ENGINE_VERSION,
  bandForT,
  type ConnersDefinitionMeta,
  type ConnersSex,
} from "./types";

export type ConnersNormHit = {
  tScore: number;
  percentile: number | null;
  groupLabel: string;
  isDemo: boolean;
};

export type ConnersNormResolver = (args: {
  testSlug: string;
  scaleKey: string;
  rawScore: number;
  sex: ConnersSex;
  ageYears: number;
}) => ConnersNormHit | null;

export type ConnersScaleScore = {
  key: string;
  title: string;
  raw: number | null;
  maxRaw: number;
  answeredCount: number;
  totalItems: number;
  missingItemIds: string[];
  tScore: number | null;
  percentile: number | null;
  bandKey: string | null;
  bandLabel: string | null;
  normGroupLabel: string | null;
  isDemoNorm: boolean;
};

export type ConnersScoringOutput = {
  engineVersion: string;
  scales: ConnersScaleScore[];
  /** همه شاخص‌ها نمره خام کامل دارند */
  complete: boolean;
  ageOutOfRange: boolean;
};

/** تقریب تابع توزیع نرمال استاندارد (Abramowitz–Stegun) برای صدک از روی T */
function normCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const poly = t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const tail = Math.exp(-(z * z) / 2) / Math.sqrt(2 * Math.PI) * poly;
  return z >= 0 ? 1 - tail : tail;
}

export function percentileFromT(tScore: number): number {
  return Math.round(Math.min(99.9, Math.max(0.1, normCdf((tScore - 50) / 10) * 100)) * 10) / 10;
}

/** سن کامل (سال) در تاریخ اجرا */
export function ageYearsAt(birthDate: Date, at: Date): number {
  let age = at.getFullYear() - birthDate.getFullYear();
  const m = at.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && at.getDate() < birthDate.getDate())) age -= 1;
  return age;
}

export type ConnersNormGroupLike = { sex: string; ageMin: number; ageMax: number };

/**
 * انتخاب گروه هنجار: جنس دقیق + بازه سنی، سپس جنس ALL + بازه سنی، در غیر این صورت null.
 * (سن خارج از همه بازه‌ها یا نبود گروه یعنی «بدون هنجار معتبر» و T محاسبه نمی‌شود.)
 */
export function pickConnersNormGroup<T extends ConnersNormGroupLike>(
  groups: T[],
  sex: ConnersSex,
  ageYears: number,
): T | null {
  const inAge = (g: T) => ageYears >= g.ageMin && ageYears <= g.ageMax;
  if (sex === "MALE" || sex === "FEMALE") {
    const exact = groups.find((g) => g.sex === sex && inAge(g));
    if (exact) return exact;
  }
  return groups.find((g) => g.sex === "ALL" && inAge(g)) ?? null;
}

export function scoreConners(
  test: PsychTest,
  meta: ConnersDefinitionMeta,
  answers: Record<string, unknown>,
  ctx: { ageYears: number | null; sex: ConnersSex },
  resolveNorm: ConnersNormResolver | null,
): ConnersScoringOutput {
  const optionValues = test.options.map((o) => o.value);
  const minVal = Math.min(...optionValues);
  const maxVal = Math.max(...optionValues);
  const validValues = new Set(optionValues);
  const questionById = new Map(test.questions.map((q) => [q.id, q]));

  const ageInRange =
    ctx.ageYears !== null && ctx.ageYears >= meta.ageMin && ctx.ageYears <= meta.ageMax;

  const scales: ConnersScaleScore[] = meta.scales.map((plan) => {
    const missing: string[] = [];
    let raw = 0;
    let answered = 0;
    for (const itemId of plan.itemIds) {
      const value = answers[itemId];
      const question = questionById.get(itemId);
      if (
        typeof value !== "number" ||
        !Number.isInteger(value) ||
        !validValues.has(value) ||
        !question
      ) {
        missing.push(itemId);
        continue;
      }
      const effective = question.reverse ? minVal + maxVal - value : value;
      raw += effective - minVal;
      answered += 1;
    }
    const maxRaw = plan.itemIds.length * (maxVal - minVal);
    const completeScale = missing.length === 0;
    const rawScore = completeScale ? raw : null;

    let hit: ConnersNormHit | null = null;
    if (completeScale && ageInRange && ctx.ageYears !== null && resolveNorm) {
      hit = resolveNorm({ testSlug: meta.slug, scaleKey: plan.key, rawScore: raw, sex: ctx.sex, ageYears: ctx.ageYears });
    }
    const tScore = hit ? Math.round(hit.tScore * 10) / 10 : null;
    const band = tScore !== null ? bandForT(tScore) : null;
    return {
      key: plan.key,
      title: plan.title,
      raw: rawScore,
      maxRaw,
      answeredCount: answered,
      totalItems: plan.itemIds.length,
      missingItemIds: missing,
      tScore,
      percentile: hit ? (hit.percentile ?? (tScore !== null ? percentileFromT(tScore) : null)) : null,
      bandKey: band?.key ?? null,
      bandLabel: band?.label ?? null,
      normGroupLabel: hit?.groupLabel ?? null,
      isDemoNorm: hit?.isDemo ?? false,
    };
  });

  return {
    engineVersion: CONNERS_ENGINE_VERSION,
    scales,
    complete: scales.every((s) => s.raw !== null),
    ageOutOfRange: ctx.ageYears === null || !ageInRange,
  };
}
