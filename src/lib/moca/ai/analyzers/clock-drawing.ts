/**
 * تحلیل ساعت (ClockDrawingAnalyzer) — هندسه‌ی ساختاری روی ضربه‌ها.
 *
 * برازش دایره (Kasa) روی طولانی‌ترین ضربه، پوشش زاویه‌ای، نامزدهای شماره
 * (ضربه‌های کوتاه در قطاع‌های ساعت) و نامزدهای عقربه (ضربه‌های بلند از مرکز).
 * همه خروجی‌ها شواهد توصیفی‌اند؛ بدون قاعده‌ی روبریکِ مجاز پیشنهادی ساخته نمی‌شود
 * و عدم قطعیت عقربه/شماره صریحاً پرچم می‌خورد (requires_specialist_review همیشه true است).
 */

import type { MocaStroke } from "../../drawing";
import { analyzeDrawing } from "../features-drawing";
import type { AnalyzerContext, AnalyzerOutput } from "./types";
import type { AiEvidenceItem } from "../types";

export type ClockCircleFit = {
  cx: number;
  cy: number;
  radius: number;
  residualRms: number;
  circularity: number;
  completeness: number;
};

export type ClockHandCandidate = { angleDeg: number; lengthRatio: number; strokeIndex: number };
export type ClockNumberCandidate = { sector: number; angleDeg: number; x: number; y: number; strokeIndex: number };

function solve3(a: number[][], b: number[]): number[] | null {
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let row = col + 1; row < 3; row++) if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row;
    if (Math.abs(m[pivot][col]) < 1e-12) return null;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    const divisor = m[col][col];
    for (let j = col; j < 4; j++) m[col][j] /= divisor;
    for (let row = 0; row < 3; row++) {
      if (row === col) continue;
      const factor = m[row][col];
      for (let j = col; j < 4; j++) m[row][j] -= factor * m[col][j];
    }
  }
  return [m[0][3], m[1][3], m[2][3]];
}

/** برازش دایره‌ی Kasa روی نقاط (مختصات نرمال). */
export function fitCircle(points: readonly { x: number; y: number }[]): ClockCircleFit | null {
  if (points.length < 8) return null;
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxxx = 0, syyy = 0, sxy = 0, sxy2 = 0, sx2y = 0;
  for (const p of points) {
    sx += p.x; sy += p.y;
    sxx += p.x * p.x; syy += p.y * p.y;
    sxxx += p.x ** 3; syyy += p.y ** 3;
    sxy += p.x * p.y;
    sxy2 += p.x * p.y * p.y;
    sx2y += p.x * p.x * p.y;
  }
  const n = points.length;
  const solution = solve3(
    [
      [sxx, sxy, sx],
      [sxy, syy, sy],
      [sx, sy, n],
    ],
    [sxxx + sxy2, sx2y + syyy, sxx + syy],
  );
  if (!solution) return null;
  const [dcx, dcy, c] = solution;
  const cx = dcx / 2;
  const cy = dcy / 2;
  const radiusSquared = c + cx * cx + cy * cy;
  if (!(radiusSquared > 0)) return null;
  const radius = Math.sqrt(radiusSquared);
  let residualSum = 0;
  const bins = new Array(24).fill(false);
  for (const p of points) {
    const dist = Math.hypot(p.x - cx, p.y - cy);
    residualSum += (dist - radius) ** 2;
    if (dist > radius * 0.4 && dist < radius * 1.6) {
      const angle = ((Math.atan2(p.x - cx, -(p.y - cy)) * 180) / Math.PI + 360) % 360;
      bins[Math.floor(angle / 15) % 24] = true;
    }
  }
  const residualRms = Math.sqrt(residualSum / points.length);
  const completeness: number = bins.filter(Boolean).length / 24;
  return {
    cx,
    cy,
    radius,
    residualRms,
    circularity: Math.max(0, Math.min(1, 1 - residualRms / radius)),
    completeness,
  };
}

function strokePathLength(stroke: MocaStroke): number {
  let length = 0;
  for (let i = 1; i < stroke.points.length; i++) {
    length += Math.hypot(stroke.points[i].x - stroke.points[i - 1].x, stroke.points[i].y - stroke.points[i - 1].y);
  }
  return length;
}

export function analyzeClockDrawing(strokes: readonly MocaStroke[]): {
  circle: ClockCircleFit | null;
  numberCandidates: ClockNumberCandidate[];
  handCandidates: ClockHandCandidate[];
  sectorsCovered: number;
  evidence: AiEvidenceItem[];
  qualityFlags: string[];
} {
  const evidence: AiEvidenceItem[] = [];
  const qualityFlags: string[] = [];
  const drawStrokes = strokes.filter((stroke) => stroke.kind === "draw" && stroke.points.length > 1);
  if (!drawStrokes.length) {
    return { circle: null, numberCandidates: [], handCandidates: [], sectorsCovered: 0, evidence, qualityFlags };
  }
  const longest = drawStrokes.reduce((best, stroke) => (stroke.points.length > best.points.length ? stroke : best));
  const circle = fitCircle(longest.points);
  if (!circle) {
    qualityFlags.push("clock-contour-not-detected");
    evidence.push({ feature: "clock-contour", value: "not-detected", detailFa: "کانتور دایره‌ای ساعت شناسایی نشد؛ بازبینی متخصص لازم است." });
    return { circle: null, numberCandidates: [], handCandidates: [], sectorsCovered: 0, evidence, qualityFlags };
  }
  evidence.push(
    { feature: "clock-circularity", value: Math.round(circle.circularity * 10000) / 10000 },
    { feature: "clock-completeness", value: Math.round(circle.completeness * 10000) / 10000 },
    { feature: "clock-radius", value: Math.round(circle.radius * 10000) / 10000 },
  );

  const numberCandidates: ClockNumberCandidate[] = [];
  const handCandidates: ClockHandCandidate[] = [];
  drawStrokes.forEach((stroke, strokeIndex) => {
    if (stroke === longest) return;
    const length = strokePathLength(stroke);
    const centroid = stroke.points.reduce(
      (acc, p) => ({ x: acc.x + p.x / stroke.points.length, y: acc.y + p.y / stroke.points.length }),
      { x: 0, y: 0 },
    );
    const distCenter = Math.hypot(centroid.x - circle.cx, centroid.y - circle.cy);
    const angleDeg = ((Math.atan2(centroid.x - circle.cx, -(centroid.y - circle.cy)) * 180) / Math.PI + 360) % 360;
    // نامزد شماره: ضربه‌ی کوتاه دور از مرکز
    if (length < 0.35 && distCenter > circle.radius * 0.55 && distCenter < circle.radius * 1.35) {
      numberCandidates.push({ sector: Math.floor(angleDeg / 30) % 12, angleDeg: Math.round(angleDeg), x: centroid.x, y: centroid.y, strokeIndex });
    }
    // نامزد عقربه: یک انتها نزدیک مرکز و طول بلند
    const first = stroke.points[0];
    const last = stroke.points[stroke.points.length - 1];
    const startDist = Math.hypot(first.x - circle.cx, first.y - circle.cy);
    const endDist = Math.hypot(last.x - circle.cx, last.y - circle.cy);
    const far = startDist > endDist ? first : last;
    const near = startDist <= endDist ? first : last;
    if (Math.hypot(near.x - circle.cx, near.y - circle.cy) < circle.radius * 0.35 && length > circle.radius * 0.3) {
      const handAngle = ((Math.atan2(far.x - circle.cx, -(far.y - circle.cy)) * 180) / Math.PI + 360) % 360;
      handCandidates.push({ angleDeg: Math.round(handAngle), lengthRatio: Math.round((length / circle.radius) * 1000) / 1000, strokeIndex });
    }
  });

  const sectorsCovered = new Set(numberCandidates.map((candidate) => candidate.sector)).size;
  evidence.push(
    { feature: "clock-number-candidates", value: numberCandidates.length },
    { feature: "clock-number-sectors-covered", value: sectorsCovered },
    { feature: "clock-hand-candidates", value: handCandidates.length },
  );
  if (handCandidates.length !== 2) {
    qualityFlags.push("hand-detection-uncertain");
    evidence.push({ feature: "clock-hands-uncertain", value: true, detailFa: "عقربه‌ها با قطعیت شناسایی نشدند؛ تفسیر با متخصص است." });
  }
  if (numberCandidates.length < 8) {
    evidence.push({ feature: "clock-numbers-incomplete-candidates", value: numberCandidates.length });
  }
  return { circle, numberCandidates, handCandidates, sectorsCovered, evidence, qualityFlags };
}

export default function clockDrawingAnalyzer(ctx: AnalyzerContext): import("./types").AnalyzerOutput {
  const strokes = ctx.input.drawingStrokes ?? [];
  const base = analyzeDrawing(strokes);
  const clock = analyzeClockDrawing(strokes);
  return {
    suggestedScore: null,
    confidenceBase: null,
    evidence: clock.evidence,
    qualityFlags: [...base.structuralDeviations, ...clock.qualityFlags],
    detectedFeatures: {
      circle: clock.circle,
      numberCandidates: clock.numberCandidates,
      handCandidates: clock.handCandidates,
      sectorsCovered: clock.sectorsCovered,
      strokeCount: base.drawStrokeCount,
      durationMs: base.durationMs,
      pauses: base.pauseCount,
      corrections: base.erasureCount,
    },
    biomarkersExtra: {
      drawingDurationMs: base.durationMs,
      drawingPauseCount: base.pauseCount,
      drawingCorrections: base.erasureCount,
    },
  };
}
