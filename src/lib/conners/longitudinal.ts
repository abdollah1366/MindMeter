/**
 * سری طولی نتایج کانرز برای یک آزمودنی.
 * مقایسه فقط درون یک گروه سازگار (فرم + نوع پاسخ‌دهنده) انجام می‌شود و
 * سازگاری نسخه تعریف و منبع هنجار صریحاً پرچم‌گذاری می‌شود. RCI فقط با ضرایب معتبر.
 */
import type { ConnersScaleScore } from "./scoring";

export type ConnersLongitudinalInput = {
  resultId: string;
  sessionId: string;
  testSlug: string;
  respondentType: string;
  timepoint: string;
  definitionVersion: string;
  normSource: string;
  completedAt: Date;
  scales: ConnersScaleScore[];
};

export type ConnersLongitudinalPoint = ConnersLongitudinalInput & {
  flags: string[];
  /** تغییر نسبت به اجرای قبلیِ همان گروه (null برای اولین اجرا) */
  deltaVsPrevious: {
    comparable: boolean;
    rawDelta: Record<string, number | null>;
    tDelta: Record<string, number | null>;
  } | null;
};

export function buildConnersLongitudinal(
  inputs: ConnersLongitudinalInput[],
): { groups: { key: string; testSlug: string; respondentType: string; points: ConnersLongitudinalPoint[] }[] } {
  const groupsMap = new Map<string, ConnersLongitudinalInput[]>();
  for (const p of inputs) {
    const key = `${p.testSlug}|${p.respondentType}`;
    const arr = groupsMap.get(key) ?? [];
    arr.push(p);
    groupsMap.set(key, arr);
  }
  const groups = [...groupsMap.entries()].map(([key, points]) => {
    const sorted = [...points].sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime());
    const built: ConnersLongitudinalPoint[] = sorted.map((point, i) => {
      const flags: string[] = [];
      let delta: ConnersLongitudinalPoint["deltaVsPrevious"] = null;
      if (i > 0) {
        const prev = sorted[i - 1];
        if (prev.definitionVersion !== point.definitionVersion) flags.push("version-changed");
        if (prev.normSource !== point.normSource) flags.push("norm-changed");
        const comparable = flags.length === 0;
        const rawDelta: Record<string, number | null> = {};
        const tDelta: Record<string, number | null> = {};
        for (const s of point.scales) {
          const prevScale = prev.scales.find((x) => x.key === s.key);
          rawDelta[s.key] =
            s.raw !== null && prevScale?.raw != null ? s.raw - prevScale.raw : null;
          tDelta[s.key] =
            comparable && s.tScore !== null && prevScale?.tScore != null
              ? Math.round((s.tScore - prevScale.tScore) * 10) / 10
              : null;
        }
        delta = { comparable, rawDelta, tDelta };
      }
      return { ...point, flags, deltaVsPrevious: delta };
    });
    const [testSlug, respondentType] = key.split("|");
    return { key, testSlug, respondentType, points: built };
  });
  groups.sort((a, b) => a.key.localeCompare(b.key));
  return { groups };
}

/**
 * شاخص تغییر قابل اعتماد (Reliable Change Index).
 * فقط وقتی انحراف معیار هنجار و ضریب پایایی معتبر (بین صفر و یک) در دسترس باشد؛ وگرنه null.
 */
export function computeRCI(args: {
  before: number | null;
  after: number | null;
  sd: number | null | undefined;
  reliability: number | null | undefined;
}): number | null {
  const { before, after, sd, reliability } = args;
  if (before === null || after === null) return null;
  if (!sd || !Number.isFinite(sd) || sd <= 0) return null;
  if (reliability === null || reliability === undefined || !Number.isFinite(reliability)) return null;
  if (reliability >= 1 || reliability <= 0) return null;
  const sem = sd * Math.sqrt(1 - reliability);
  const sDiff = Math.sqrt(2) * sem;
  if (!Number.isFinite(sDiff) || sDiff === 0) return null;
  return Math.round(((after - before) / sDiff) * 100) / 100;
}

/**
 * متریک نمودار/جدول طولی: فقط وقتی همه نقاط و همه شاخص‌ها T معتبر داشته باشند T است؛
 * در غیر این صورت درصد از حداکثر نمره خام (با برچسب صریح در نما) تا روند قابل رسم باشد.
 */
export type LongitudinalMetric = "T" | "RAW";

export function longitudinalMetric(points: ConnersLongitudinalPoint[]): LongitudinalMetric {
  const allT =
    points.length > 0 &&
    points.every((p) => p.scales.length > 0 && p.scales.every((s) => s.tScore !== null));
  return allT ? "T" : "RAW";
}

export function longitudinalValue(
  scale: ConnersScaleScore,
  metric: LongitudinalMetric,
): number | null {
  if (metric === "T") return scale.tScore;
  if (scale.raw === null || scale.maxRaw <= 0) return null;
  return Math.round((scale.raw / scale.maxRaw) * 1000) / 10;
}

export type ConnersSlopeRow = {
  key: string;
  title: string;
  baseline: number | null;
  current: number | null;
  delta: number | null;
  pctChange: number | null;
  direction: "increase" | "decrease" | "same" | null;
  source: "T" | "RAW";
};

/**
 * تغییر از اولین (پیش‌آزمون) تا آخرین اجرای قابل مقایسه در یک گروه.
 * منبع مقادیر: T اگر هر دو نقطه T داشته باشند، وگرنه خام؛ درصد تغییر فقط با پایه غیرصفر.
 */
export function buildSlopeData(points: ConnersLongitudinalPoint[]): ConnersSlopeRow[] {
  if (points.length < 2) return [];
  const first = points[0];
  const last = points[points.length - 1];
  return first.scales.map((s) => {
    const lastScale = last.scales.find((x) => x.key === s.key);
    const useT = s.tScore !== null && lastScale?.tScore != null;
    const baseline = useT ? s.tScore : s.raw;
    const current = useT ? lastScale?.tScore ?? null : lastScale?.raw ?? null;
    const delta = baseline !== null && current !== null ? Math.round((current - baseline) * 10) / 10 : null;
    const pctChange =
      baseline !== null && current !== null && baseline !== 0
        ? Math.round(((baseline - current) / baseline) * 1000) / 10
        : null;
    return {
      key: s.key,
      title: s.title,
      baseline,
      current,
      delta,
      pctChange,
      direction: delta === null ? null : delta > 0 ? "increase" : delta < 0 ? "decrease" : "same",
      source: useT ? "T" : "RAW",
    };
  });
}
