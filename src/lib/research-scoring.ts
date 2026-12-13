/**
 * نمره‌دهی آزمون‌های پژوهش از داده‌ی خام.
 * همه‌ی نمره‌ها سمت سرور و با همین توابع قابل آزمون محاسبه می‌شوند.
 */

import type { CptConfig, ResearchProtocolConfig, ResearchTaskKey, SstConfig, VsConfig } from "./research-types";
import type {
  CptPlan as CptPlanType,
  ResearchPlan,
  SstPlan as SstPlanType,
  VsPlan as VsPlanType,
} from "./research-plan";

export type ResearchQualityStatus = "OK" | "FLAGGED" | "INVALID";

export type ResearchRawEvent = {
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

export type ResearchScore = {
  scoreMain: number | null;
  qualityStatus: ResearchQualityStatus;
  qualityReason: string;
  validEvents: number;
  metrics: Record<string, number | string | boolean | null>;
};

/** Approximation of the inverse standard normal CDF (Acklam). */
export function inverseNormalCdf(p: number): number {
  if (!Number.isFinite(p)) return Number.NaN;
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1,
    2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968,
    2.938163982698783,
  ];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let q: number;
  let r: number;
  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > pHigh) {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  q = p - 0.5;
  r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function mean(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function nearestRankPercentile(sortedValues: number[], proportion: number): number | null {
  if (!sortedValues.length) return null;
  const p = Math.min(1, Math.max(0, proportion));
  // قاعده‌ی رتبه‌ی نزدیک: رتبه = ceil(p × n)، حداقل ۱ و حداکثر n.
  const rank = Math.min(sortedValues.length, Math.max(1, Math.ceil(p * sortedValues.length)));
  return sortedValues[rank - 1];
}

function round(value: number, digits = 4) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function hasAny(flags: string[], list: string[]) {
  return list.some((flag) => flags.includes(flag));
}

function excluded(event: ResearchRawEvent, config: { excludeFlags: string[] }) {
  return hasAny(event.flags, config.excludeFlags);
}

function flagList(event: ResearchRawEvent) {
  return Array.isArray(event.flags) ? event.flags : [];
}

function extraNumber(event: ResearchRawEvent, key: string): number | null {
  const value = event.extra?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function extraBoolean(event: ResearchRawEvent, key: string): boolean {
  return event.extra?.[key] === true;
}

function formal(events: ResearchRawEvent[], kind?: string) {
  return events.filter((event) => !event.practice && (!kind || event.kind === kind));
}

function quality(reasons: string[], warnings: string[]): { status: ResearchQualityStatus; reason: string } {
  if (reasons.length) return { status: "INVALID", reason: reasons.join("؛ ") };
  if (warnings.length) return { status: "FLAGGED", reason: warnings.join("؛ ") };
  return { status: "OK", reason: "" };
}

/** شاخص حساسیت ناپارامتریک A′ (گیلر): بین ۰٫۵ (تصادفی) و ۱ (بی‌نقص). */
export function aPrime(hitRate: number, faRate: number): number | null {
  if (!Number.isFinite(hitRate) || !Number.isFinite(faRate)) return null;
  const h = Math.min(1, Math.max(0, hitRate));
  const f = Math.min(1, Math.max(0, faRate));
  if (h >= f) {
    const denom = 4 * h * (1 - f);
    if (denom === 0) return h === 1 && f === 0 ? 1 : 0.5;
    return 0.5 + ((h - f) * (1 + h - f)) / denom;
  }
  const denom = 4 * f * (1 - h);
  if (denom === 0) return 0.5;
  return 0.5 - ((f - h) * (1 + f - h)) / denom;
}

export function scoreCpt(events: ResearchRawEvent[], config: CptConfig): ResearchScore {
  const all = formal(events, "TRIAL");
  const valid = all.filter((event) => !excluded(event, config));
  let hits = 0;
  let misses = 0;
  let falseAlarms = 0;
  let correctRejections = 0;
  const hitRts: number[] = [];
  let validTargets = 0;
  let validNonTargets = 0;

  for (const event of valid) {
    const responded = event.response.trim() !== "";
    if (event.isTarget) {
      validTargets++;
      if (responded) {
        hits++;
        if (typeof event.rtMs === "number" && Number.isFinite(event.rtMs)) hitRts.push(event.rtMs);
      } else {
        misses++;
      }
    } else {
      validNonTargets++;
      if (responded) falseAlarms++;
      else correctRejections++;
    }
  }

  const reasons: string[] = [];
  const warnings: string[] = [];
  if (validTargets < config.minValidTargets) {
    reasons.push(`کوشش معتبر هدف (${validTargets}) کمتر از حد پروتکل (${config.minValidTargets}) است`);
  }
  if (validNonTargets < config.minValidNonTargets) {
    reasons.push(`کوشش معتبر غیرهدف (${validNonTargets}) کمتر از حد پروتکل (${config.minValidNonTargets}) است`);
  }
  const removed = all.length - valid.length;
  if (removed > 0 && !reasons.length) warnings.push(`${removed} کوشش به دلیل پرچم کیفیت از نمره کنار گذاشته شد`);

  let dPrime: number | null = null;
  let aValue: number | null = null;
  if (!reasons.length) {
    // اصلاح log-linear برای نرخ‌های صفر/یک؛ A′ شاخص اصلی RVP طبق پروپوزال است
    const h = (hits + 0.5) / (validTargets + 1);
    const f = (falseAlarms + 0.5) / (validNonTargets + 1);
    dPrime = round(inverseNormalCdf(h) - inverseNormalCdf(f));
    const a = aPrime(h, f);
    aValue = a == null ? null : round(a);
  }

  const q = quality(reasons, warnings);
  const metrics: Record<string, number | string | boolean | null> = {
    hits,
    misses,
    falseAlarms,
    correctRejections,
    validTargets,
    validNonTargets,
    omissionRate: validTargets ? round(misses / validTargets) : null,
    falseAlarmRate: validNonTargets ? round(falseAlarms / validNonTargets) : null,
    aPrime: aValue,
    medianHitRtMs: median(hitRts) == null ? null : round(median(hitRts) as number),
    excludedEvents: removed,
    totalTrials: all.length,
  };
  return {
    scoreMain: dPrime,
    qualityStatus: q.status,
    qualityReason: q.reason,
    validEvents: valid.length,
    metrics,
  };
}

export function scoreVs(events: ResearchRawEvent[], config: VsConfig, plan: VsPlanType): ResearchScore {
  const selections = formal(events, "SELECTION");
  const valid = selections.filter((event) => !excluded(event, config));
  const reasons: string[] = [];
  const warnings: string[] = [];
  let betweenErrors = 0;
  let withinErrors = 0;
  let completeBlocks = 0;
  const errorsByLevel: Record<number, number> = {};
  const selectionsByLevel: Record<number, number> = {};
  const completeByLevel: Record<number, boolean> = {};
  let minOnset = Infinity;
  let maxOnset = -Infinity;

  for (const block of plan.blocks) {
    const blockEvents = valid
      .filter((event) => event.blockIndex === block.index)
      .sort((a, b) => a.sequence - b.sequence);
    const clickedByRound = new Map<number, Set<number>>();
    const foundRounds = new Set<number>();
    const rewardedTargets = new Set<number>();
    errorsByLevel[block.level] ??= 0;
    selectionsByLevel[block.level] ??= 0;

    for (const event of blockEvents) {
      const round = event.round;
      const position = event.position;
      if (round == null || position == null) continue;
      selectionsByLevel[block.level]++;
      minOnset = Math.min(minOnset, event.onsetMs);
      maxOnset = Math.max(maxOnset, event.onsetMs);
      const clicked = clickedByRound.get(round) ?? new Set<number>();
      clickedByRound.set(round, clicked);
      if (rewardedTargets.has(position)) {
        betweenErrors++;
        errorsByLevel[block.level]++;
      }
      if (clicked.has(position)) withinErrors++;
      clicked.add(position);
      const target = block.rounds.find((item) => item.round === round)?.targetPosition;
      if (event.outcome === "found" || position === target) {
        foundRounds.add(round);
        if (target != null) rewardedTargets.add(target);
      }
    }

    const complete = block.rounds.length > 0 && foundRounds.size === block.rounds.length;
    if (complete) {
      completeBlocks++;
      completeByLevel[block.level] = true;
    }
  }

  if (completeBlocks < config.minCompleteBlocks) {
    reasons.push(`بلوک کامل‌شده (${completeBlocks}) کمتر از حد پروتکل (${config.minCompleteBlocks}) است`);
  }
  if (completeBlocks < plan.blocks.length && !reasons.length) {
    warnings.push(`پوشش بلوک‌ها کامل نیست (${completeBlocks} از ${plan.blocks.length})`);
  }
  if (selections.length - valid.length > 0 && !reasons.length) {
    warnings.push(`${selections.length - valid.length} انتخاب به دلیل پرچم کیفیت از نمره کنار گذاشته شد`);
  }
  if (!valid.length) reasons.push("هیچ انتخاب معتبری ثبت نشده است");

  const q = quality(reasons, warnings);
  const metrics: Record<string, number | string | boolean | null> = {
    betweenSearchErrors: betweenErrors,
    withinSearchErrors: withinErrors,
    selections: valid.length,
    completeBlocks,
    totalBlocks: plan.blocks.length,
    coverageRate: plan.blocks.length ? round(completeBlocks / plan.blocks.length) : null,
    durationMs: Number.isFinite(minOnset) && Number.isFinite(maxOnset) ? round(maxOnset - minOnset, 1) : null,
    excludedSelections: selections.length - valid.length,
  };
  for (const level of [...new Set(plan.blocks.map((block) => block.level))]) {
    metrics[`errorsLevel${level}`] = errorsByLevel[level] ?? 0;
    metrics[`selectionsLevel${level}`] = selectionsByLevel[level] ?? 0;
    metrics[`completeLevel${level}`] = completeByLevel[level] === true;
  }
  return {
    scoreMain: reasons.length ? null : betweenErrors,
    qualityStatus: q.status,
    qualityReason: q.reason,
    validEvents: valid.length,
    metrics,
  };
}

export function scoreSst(events: ResearchRawEvent[], config: SstConfig): ResearchScore {
  const all = formal(events);
  const valid = all.filter((event) => !excluded(event, config));
  const go = valid.filter((event) => !extraBoolean(event, "isStop"));
  const stop = valid.filter((event) => extraBoolean(event, "isStop"));
  const reasons: string[] = [];
  const warnings: string[] = [];

  const goResponses = go.filter((event) => event.response.trim() !== "" && typeof event.rtMs === "number");
  const goOmissions = go.length - goResponses.length;
  const directionErrors = goResponses.filter((event) => {
    const direction = typeof event.extra.direction === "string" ? event.extra.direction : event.stimulus;
    return direction && event.response !== direction;
  }).length;
  const stopResponses = stop.filter((event) => extraBoolean(event, "stopResponded") || event.response.trim() !== "");

  const pRespond = stop.length ? stopResponses.length / stop.length : 0;
  const goOmissionRate = go.length ? goOmissions / go.length : 1;
  const directionErrorRate = goResponses.length ? directionErrors / goResponses.length : 0;
  const interrupted = all.filter((event) => hasAny(flagList(event), ["interruption", "blur"])).length;
  const interruptionRate = all.length ? interrupted / all.length : 1;

  if (go.length < config.minValidGo) reasons.push(`کوشش معتبر Go (${go.length}) کمتر از حد پروتکل (${config.minValidGo}) است`);
  if (stop.length < config.minValidStop) reasons.push(`کوشش معتبر Stop (${stop.length}) کمتر از حد پروتکل (${config.minValidStop}) است`);
  if (pRespond < config.minStopRespondRate) reasons.push(`نرخ پاسخ در کوشش‌های Stop (${round(pRespond)}) کمتر از حد مجاز است`);
  if (pRespond > config.maxStopRespondRate) reasons.push(`نرخ پاسخ در کوشش‌های Stop (${round(pRespond)}) بیشتر از حد مجاز است`);
  if (goOmissionRate > config.maxGoOmissionRate) reasons.push(`نرخ حذف Go (${round(goOmissionRate)}) بیشتر از حد مجاز است`);
  if (directionErrorRate > config.maxDirectionErrorRate) reasons.push(`نرخ خطای جهت (${round(directionErrorRate)}) بیشتر از حد مجاز است`);
  if (interruptionRate > config.maxInterruptionRate) reasons.push(`نرخ وقفه‌ی نمایش (${round(interruptionRate)}) بیشتر از حد مجاز است`);

  const goRts = goResponses.map((event) => event.rtMs as number).sort((a, b) => a - b);
  const replacedGoRts = go
    .map((event) => (typeof event.rtMs === "number" && event.response.trim() !== "" ? event.rtMs : config.responseWindowMs))
    .sort((a, b) => a - b);
  const ssdValues = stop
    .map((event) => extraNumber(event, "stopMeasuredSsdMs"))
    .filter((value): value is number => value != null);
  const meanSsd = mean(ssdValues);
  const stopFailureRts = stopResponses
    .map((event) => event.rtMs)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  const meanStopFailureRt = mean(stopFailureRts);
  const meanGoRt = mean(goRts);

  if (meanStopFailureRt != null && meanGoRt != null && meanStopFailureRt > meanGoRt) {
    reasons.push("میانگین زمان پاسخ Stop ناموفق از میانگین زمان Go بیشتر است؛ کنترل توقف برقرار نیست");
  }
  if (!ssdValues.length) reasons.push("SSD اندازه‌گیری‌شده برای کوشش‌های Stop معتبر وجود ندارد");

  let ssrt: number | null = null;
  if (!reasons.length) {
    const percentileRt = nearestRankPercentile(replacedGoRts, pRespond);
    if (percentileRt == null || meanSsd == null) {
      reasons.push("محاسبه‌ی SSRT ممکن نشد");
    } else {
      ssrt = round(percentileRt - meanSsd, 2);
    }
  }

  const q = quality(reasons, warnings);
  const metrics: Record<string, number | string | boolean | null> = {
    goValid: go.length,
    stopValid: stop.length,
    stopSuccessRate: stop.length ? round(1 - pRespond) : null,
    pRespondStop: stop.length ? round(pRespond) : null,
    goOmissionRate: go.length ? round(goOmissionRate) : null,
    directionErrorRate: goResponses.length ? round(directionErrorRate) : null,
    interruptionRate: all.length ? round(interruptionRate) : null,
    meanGoRtMs: meanGoRt == null ? null : round(meanGoRt),
    meanStopFailureRtMs: meanStopFailureRt == null ? null : round(meanStopFailureRt),
    meanSsdMs: meanSsd == null ? null : round(meanSsd),
    ssrtMs: q.status === "INVALID" ? null : ssrt,
    excludedEvents: all.length - valid.length,
    totalTrials: all.length,
  };
  return {
    scoreMain: q.status === "INVALID" ? null : ssrt,
    qualityStatus: q.status,
    qualityReason: q.reason,
    validEvents: valid.length,
    metrics,
  };
}

export function scoreResearchRun(
  taskKey: ResearchTaskKey,
  events: ResearchRawEvent[],
  config: ResearchProtocolConfig,
  plan: ResearchPlan,
): ResearchScore {
  if (taskKey === "cpt") return scoreCpt(events, config.tasks.cpt);
  if (taskKey === "sst") return scoreSst(events, config.tasks.sst);
  return scoreVs(events, config.tasks.vs, plan as VsPlanType);
}

// برای استفاده‌ی مستقیم در تست‌ها و seed
export type { CptPlanType, SstPlanType, VsPlanType };
