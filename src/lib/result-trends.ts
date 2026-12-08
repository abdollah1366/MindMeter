export type TrendScale = { key: string; title: string; score: number; min: number; max: number };

export function parseTrendScales(json: string): TrendScale[] {
  try {
    const data: unknown = JSON.parse(json);
    if (!Array.isArray(data)) return [];
    return data.filter((scale): scale is TrendScale =>
      scale && typeof scale.key === "string" && typeof scale.title === "string" &&
      Number.isFinite(scale.score) && Number.isFinite(scale.min) && Number.isFinite(scale.max) &&
      scale.max > scale.min && scale.score >= scale.min && scale.score <= scale.max,
    );
  } catch {
    return [];
  }
}

export function asRangePercent(scale: TrendScale) {
  return 100 * (scale.score - scale.min) / (scale.max - scale.min);
}

export function comparableScale(scales: TrendScale[], reference: TrendScale) {
  return scales.find((scale) => scale.key === reference.key && scale.min === reference.min && scale.max === reference.max);
}
