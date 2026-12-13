/**
 * استخراج ویژگی‌های هندسی نقاشی MoCA (فاز ۴) — تحلیل ساختار ضربه‌ها.
 *
 * ورودی برداری است (ضربه‌های فاز ۲: مختصات نرمال، زمان، فشار)؛ بنابراین
 * تحلیل مستقیم روی هندسه‌ی ضربه‌ها انجام می‌شود نه روی تصویر رستر.
 * همه‌ی خروجی‌ها توصیف‌گر هندسی‌اند، نه قضاوت بالینی.
 */

import type { MocaStroke } from "../drawing";

export type DrawingFeatures = {
  drawStrokeCount: number;
  erasureCount: number;
  penLiftCount: number;
  totalPoints: number;
  durationMs: number;
  pauseCount: number;
  pauseTotalMs: number;
  longestPauseMs: number;
  totalPathLength: number;
  boundingBox: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number } | null;
  centroid: { x: number; y: number } | null;
  /** فاصله‌ی اولین تا آخرین نقطه‌ی طولانی‌ترین ضربه (شاخص بسته‌بودن شکل). */
  closureGap: number | null;
  selfIntersections: number;
  selfIntersectionsTruncated: boolean;
  convexHullArea: number;
  structuralDeviations: string[];
};

const PAUSE_THRESHOLD_MS = 300;
const MAX_SEGMENTS_FOR_INTERSECTION = 4000;

function segmentsCross(a: [number, number], b: [number, number], c: [number, number], d: [number, number]): boolean {
  const orient = (p: [number, number], q: [number, number], r: [number, number]) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  return o1 * o2 < 0 && o3 * o4 < 0;
}

function convexHullArea(points: { x: number; y: number }[]): number {
  const sorted = [...points].sort((p, q) => p.x - q.x || p.y - q.y);
  const unique: { x: number; y: number }[] = [];
  for (const point of sorted) {
    const last = unique[unique.length - 1];
    if (!last || last.x !== point.x || last.y !== point.y) unique.push(point);
  }
  if (unique.length < 3) return 0;
  const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: { x: number; y: number }[] = [];
  for (const point of unique) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) lower.pop();
    lower.push(point);
  }
  const upper: { x: number; y: number }[] = [];
  for (let i = unique.length - 1; i >= 0; i--) {
    const point = unique[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) upper.pop();
    upper.push(point);
  }
  const hull = lower.concat(upper.slice(1, -1));
  let area2 = 0;
  for (let i = 0; i < hull.length; i++) {
    const p = hull[i];
    const q = hull[(i + 1) % hull.length];
    area2 += p.x * q.y - q.x * p.y;
  }
  return Math.abs(area2) / 2;
}

export function analyzeDrawing(strokes: readonly MocaStroke[]): DrawingFeatures {
  const drawStrokes = strokes.filter((stroke) => stroke.kind === "draw" && stroke.points.length > 0);
  const erasureCount = strokes.filter((stroke) => stroke.kind === "erase").length;

  const allPoints = drawStrokes.flatMap((stroke) => stroke.points);
  let totalPoints = 0;
  let totalPathLength = 0;
  let durationMs = 0;
  let pauseCount = 0;
  let pauseTotalMs = 0;
  let longestPauseMs = 0;
  let prevStrokeEnd: number | null = null;

  const segments: { a: [number, number]; b: [number, number]; strokeIndex: number }[] = [];

  drawStrokes.forEach((stroke, strokeIndex) => {
    totalPoints += stroke.points.length;
    const first = stroke.points[0];
    const last = stroke.points[stroke.points.length - 1];
    if (first) durationMs = Math.max(durationMs, last.t);
    if (prevStrokeEnd !== null && first) {
      const gap = first.t - prevStrokeEnd;
      if (gap > PAUSE_THRESHOLD_MS) {
        pauseCount++;
        pauseTotalMs += gap;
        longestPauseMs = Math.max(longestPauseMs, gap);
      }
    }
    prevStrokeEnd = last?.t ?? prevStrokeEnd;
    for (let i = 1; i < stroke.points.length; i++) {
      const prev = stroke.points[i - 1];
      const point = stroke.points[i];
      totalPathLength += Math.hypot(point.x - prev.x, point.y - prev.y);
      segments.push({ a: [prev.x, prev.y], b: [point.x, point.y], strokeIndex });
    }
  });

  let boundingBox: DrawingFeatures["boundingBox"] = null;
  let centroid: DrawingFeatures["centroid"] = null;
  if (allPoints.length) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, sumX = 0, sumY = 0;
    for (const point of allPoints) {
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      minY = Math.min(minY, point.y);
      maxY = Math.max(maxY, point.y);
      sumX += point.x;
      sumY += point.y;
    }
    const round4 = (value: number) => Math.round(value * 10000) / 10000;
    boundingBox = {
      minX: round4(minX),
      minY: round4(minY),
      maxX: round4(maxX),
      maxY: round4(maxY),
      width: round4(maxX - minX),
      height: round4(maxY - minY),
    };
    centroid = { x: round4(sumX / allPoints.length), y: round4(sumY / allPoints.length) };
  }

  let closureGap: number | null = null;
  if (drawStrokes.length) {
    const longest = drawStrokes.reduce((best, stroke) => (stroke.points.length > best.points.length ? stroke : best));
    if (longest.points.length >= 3) {
      const first = longest.points[0];
      const last = longest.points[longest.points.length - 1];
      closureGap = Math.hypot(last.x - first.x, last.y - first.y);
    }
  }

  let selfIntersections = 0;
  let selfIntersectionsTruncated = false;
  if (segments.length > MAX_SEGMENTS_FOR_INTERSECTION) {
    selfIntersectionsTruncated = true;
  } else {
    for (let i = 0; i < segments.length; i++) {
      for (let j = i + 1; j < segments.length; j++) {
        if (segments[i].strokeIndex === segments[j].strokeIndex) continue;
        if (segmentsCross(segments[i].a, segments[i].b, segments[j].a, segments[j].b)) selfIntersections++;
      }
    }
  }

  const structuralDeviations: string[] = [];
  if (!drawStrokes.length) structuralDeviations.push("empty-drawing");
  if (drawStrokes.length === 1) structuralDeviations.push("single-stroke");
  if (erasureCount > drawStrokes.length && drawStrokes.length > 0) structuralDeviations.push("excessive-corrections");
  if (boundingBox && (boundingBox.width < 0.05 || boundingBox.height < 0.05) && drawStrokes.length > 0) {
    structuralDeviations.push("tiny-drawing");
  }

  return {
    drawStrokeCount: drawStrokes.length,
    erasureCount,
    penLiftCount: drawStrokes.length,
    totalPoints,
    durationMs,
    pauseCount,
    pauseTotalMs,
    longestPauseMs,
    totalPathLength: Math.round(totalPathLength * 10000) / 10000,
    boundingBox,
    centroid,
    closureGap: closureGap === null ? null : Math.round(closureGap * 10000) / 10000,
    selfIntersections,
    selfIntersectionsTruncated,
    convexHullArea: Math.round(convexHullArea(allPoints) * 10000) / 10000,
    structuralDeviations,
  };
}
