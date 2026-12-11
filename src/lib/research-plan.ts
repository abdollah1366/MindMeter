/**
 * تولید نسخه‌دار و بازتولیدپذیر برنامه‌ی محرک‌ها برای آزمون‌های پژوهش.
 * هر اجرا یک seed دارد و ترتیب واقعی محرک‌ها در planJson ذخیره می‌شود.
 * این فایل عمداً «خالص» است تا در تست‌ها بدون مرورگر/سرور اجرا شود.
 */

import type { CptConfig, ResearchProtocolConfig, ResearchTaskKey, SstConfig, VsConfig } from "./research-types";

export type ResearchLayoutPosition = { index: number; xPct: number; yPct: number };

export type CptTrial = {
  id: string;
  /** شماره ترتیبی در همان مرحله (تمرین یا رسمی) */
  sequence: number;
  blockIndex: number;
  practice: boolean;
  shape: string;
  isTarget: boolean;
};

export type CptPlan = {
  version: 1;
  seed: string;
  practice: CptTrial[];
  blocks: { index: number; trials: CptTrial[] }[];
};

export type VsRound = { round: number; targetPosition: number };
export type VsBlock = {
  practice: boolean;
  index: number;
  level: number;
  layout: ResearchLayoutPosition[];
  rounds: VsRound[];
};
export type VsPlan = {
  version: 1;
  seed: string;
  practice: VsBlock[];
  blocks: VsBlock[];
};

export type SstDirection = "left" | "right";
export type SstTrial = {
  id: string;
  sequence: number;
  blockIndex: number;
  practice: boolean;
  direction: SstDirection;
  isStop: boolean;
};
export type SstPlan = {
  version: 1;
  seed: string;
  initialSsdMs: number;
  practice: SstTrial[];
  blocks: { index: number; trials: SstTrial[] }[];
};

export type ResearchPlan = CptPlan | VsPlan | SstPlan;

/** xmur3 + mulberry32: PRNG کوچک، قطعی و قابل آزمون */
function hashSeed(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

export function createResearchRng(seed: string) {
  let a = hashSeed(seed);
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pick<T>(items: readonly T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)];
}

function nonTargetShapes(config: CptConfig) {
  const others = config.shapes.filter((shape) => shape !== config.targetShape);
  return others.length ? others : ["●"];
}

function countFor(total: number, ratio: number, allowZero = false) {
  const raw = Math.round(total * ratio);
  const min = allowZero ? 0 : total > 0 ? 1 : 0;
  return Math.min(Math.max(min, raw), total);
}

function makeCptTrials(config: CptConfig, total: number, blockIndex: number, practice: boolean, rng: () => number, startSequence: number) {
  const targetCount = countFor(total, config.targetRatio, practice && total === 0);
  const flags = Array.from({ length: total }, (_, index) => index < targetCount);
  const order = shuffled(flags, rng);
  const others = nonTargetShapes(config);
  return order.map((isTarget, index): CptTrial => ({
    id: `cpt-${practice ? "p" : "f"}-${startSequence + index}`,
    sequence: startSequence + index,
    blockIndex,
    practice,
    shape: isTarget ? config.targetShape : pick(others, rng),
    isTarget,
  }));
}

export function generateCptPlan(config: CptConfig, seed: string): CptPlan {
  const rng = createResearchRng(seed);
  const practice = makeCptTrials(config, config.practiceTrials, -1, true, rng, 1);
  let sequence = 1;
  const blocks = Array.from({ length: config.blocks }, (_, index) => {
    const trials = makeCptTrials(config, config.trialsPerBlock, index, false, rng, sequence);
    sequence += trials.length;
    return { index, trials };
  });
  return { version: 1, seed, practice, blocks };
}

/** چیدمان ثابت موقعیت‌ها روی یک دایره؛ موقعیت ۰ بالای دایره و بقیه در جهت حرکت عقربه‌های ساعت */
export function layoutForLevel(level: number): ResearchLayoutPosition[] {
  const safeLevel = Math.max(2, level);
  const radius = 36;
  return Array.from({ length: safeLevel }, (_, index) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / safeLevel;
    return {
      index,
      xPct: Math.round((50 + radius * Math.cos(angle)) * 100) / 100,
      yPct: Math.round((50 + radius * Math.sin(angle)) * 100) / 100,
    };
  });
}

function targetOrder(level: number, searches: number, rng: () => number) {
  const positions = Array.from({ length: level }, (_, index) => index);
  const order: number[] = [];
  while (order.length < searches) {
    order.push(...shuffled(positions, rng));
  }
  return order.slice(0, searches);
}

export function generateVsPlan(config: VsConfig, seed: string): VsPlan {
  const rng = createResearchRng(seed);
  const practiceLevel = Math.max(2, config.practiceLevel);
  // در تمرین هر موقعیت حداکثر یک بار هدف می‌شود تا قاعده‌ی «هدف یکتا در هر جست‌وجو» حفظ شود.
  const practiceSearches = Math.min(Math.max(0, config.practiceSearches), practiceLevel);
  const practice: VsBlock[] = practiceSearches
    ? [
        {
          practice: true,
          index: -1,
          level: practiceLevel,
          layout: layoutForLevel(practiceLevel),
          rounds: targetOrder(practiceLevel, practiceSearches, rng).map((targetPosition, round) => ({ round, targetPosition })),
        },
      ]
    : [];

  const blocks = config.blocks.map((level, index) => ({
    practice: false,
    index,
    level,
    layout: layoutForLevel(level),
    // در هر بلوک هر موقعیت دقیقاً یک بار هدف می‌شود.
    rounds: targetOrder(level, level, rng).map((targetPosition, round) => ({ round, targetPosition })),
  }));
  return { version: 1, seed, practice, blocks };
}

function hasRunOfStops(flags: boolean[], maxRun = 2) {
  let run = 0;
  for (const stop of flags) {
    run = stop ? run + 1 : 0;
    if (run > maxRun) return true;
  }
  return false;
}

function makeSstBlock(
  count: number,
  stopCount: number,
  blockIndex: number,
  practice: boolean,
  rng: () => number,
  startSequence: number,
): SstTrial[] {
  const stops = Array.from({ length: count }, (_, index) => index < stopCount);
  let stopFlags = shuffled(stops, rng);
  // توزیع Stop را کنترل می‌کنیم تا بیش از دو Stop پیاپی رخ ندهد.
  for (let attempt = 0; attempt < 60 && hasRunOfStops(stopFlags); attempt++) {
    stopFlags = shuffled(stops, rng);
  }
  const directions = Array.from({ length: count }, (_, index) => (index % 2 === 0 ? "left" : "right") as SstDirection);
  const shuffledDirections = shuffled(directions, rng);
  return stopFlags.map((isStop, index) => ({
    id: `sst-${practice ? "p" : "f"}-${startSequence + index}`,
    sequence: startSequence + index,
    blockIndex,
    practice,
    direction: shuffledDirections[index],
    isStop,
  }));
}

function splitCounts(total: number, parts: number) {
  const base = Math.floor(total / parts);
  const extra = total % parts;
  return Array.from({ length: parts }, (_, index) => base + (index < extra ? 1 : 0));
}

export function generateSstPlan(config: SstConfig, seed: string): SstPlan {
  const rng = createResearchRng(seed);
  const practiceStopCount = countFor(config.practiceTrials, config.practiceStopRatio, true);
  const practice =
    config.practiceTrials > 0
      ? makeSstBlock(config.practiceTrials, practiceStopCount, -1, true, rng, 1)
      : [];

  const totalStops = countFor(config.trials, config.stopRatio, true);
  const blockCounts = splitCounts(config.trials, config.blocks);
  const stopCounts = splitCounts(totalStops, config.blocks);
  let sequence = 1;
  const blocks = blockCounts.map((count, index) => {
    const trials = makeSstBlock(count, stopCounts[index], index, false, rng, sequence);
    sequence += count;
    return { index, trials };
  });
  return { version: 1, seed, initialSsdMs: config.ssdStartMs, practice, blocks };
}

export function generateResearchPlan(taskKey: ResearchTaskKey, config: ResearchProtocolConfig, seed: string): ResearchPlan {
  if (taskKey === "cpt") return generateCptPlan(config.tasks.cpt, seed);
  if (taskKey === "vs") return generateVsPlan(config.tasks.vs, seed);
  return generateSstPlan(config.tasks.sst, seed);
}

export function flattenFormalTrials<T extends { blockIndex: number; practice: boolean }>(plan: { blocks: { trials: T[] }[] }) {
  return plan.blocks.flatMap((block) => block.trials);
}
