/**
 * تحلیل مکعب (CubeDrawingAnalyzer) — نمایش گرافی هندسه.
 *
 * ضربه‌ها به قطعه‌خط تبدیل، انتها‌ها در خوشه‌های رأس (<۰٫۰۴۵) گروه‌بندی و
 * یال‌ها به‌صورت زوج رأس ساخته می‌شوند. قالب مکعب استاندارد (۸ رأس/۱۲ یال)
 * پس از نرمال‌سازی کادر محاطی با رأس‌های یافته تطبیق داده می‌شود؛ چرخش/مقیاس
 * و جابه‌جایی سراسری جریمه نمی‌شوند (نرمال‌سازی bbox). خروجی شواهد است، نه نمره‌ی خودکار.
 */

import type { MocaStroke } from "../../drawing";
import { analyzeDrawing } from "../features-drawing";
import type { AnalyzerContext, AnalyzerOutput } from "./types";
import type { AiEvidenceItem } from "../types";

export type CubeVertex = { x: number; y: number; hits: number };
export type CubeEdge = [number, number];

/** قالب مکعب سیمی ایده‌آل در فضای نرمال [۰,۱]² (فقط مختصات هندسی عمومی). */
export const CUBE_TEMPLATE_VERTICES: { x: number; y: number }[] = [
  { x: 0.22, y: 0.28 },
  { x: 0.68, y: 0.28 },
  { x: 0.68, y: 0.72 },
  { x: 0.22, y: 0.72 },
  { x: 0.42, y: 0.08 },
  { x: 0.88, y: 0.08 },
  { x: 0.88, y: 0.52 },
  { x: 0.42, y: 0.52 },
];

export const CUBE_TEMPLATE_EDGES: CubeEdge[] = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

const VERTEX_CLUSTER_DIST = 0.045;
const VERTEX_MATCH_DIST = 0.16;

type Segment = { a: number; b: number };

export function analyzeCubeDrawing(strokes: readonly MocaStroke[]) {
  const drawStrokes = strokes.filter((stroke) => stroke.kind === "draw" && stroke.points.length > 1);
  const vertices: CubeVertex[] = [];
  const vertexIndexOf = (x: number, y: number): number => {
    let best = -1;
    let bestDist = Infinity;
    vertices.forEach((vertex, index) => {
      const dist = Math.hypot(vertex.x - x, vertex.y - y);
      if (dist < bestDist) {
        bestDist = dist;
        best = index;
      }
    });
    if (best >= 0 && bestDist <= VERTEX_CLUSTER_DIST) {
      const vertex = vertices[best];
      vertex.hits++;
      vertex.x = (vertex.x * (vertex.hits - 1) + x) / vertex.hits;
      vertex.y = (vertex.y * (vertex.hits - 1) + y) / vertex.hits;
      return best;
    }
    vertices.push({ x, y, hits: 1 });
    return vertices.length - 1;
  };

  const segments: Segment[] = [];
  for (const stroke of drawStrokes) {
    for (let i = 1; i < stroke.points.length; i++) {
      const p = stroke.points[i - 1];
      const q = stroke.points[i];
      if (Math.hypot(q.x - p.x, q.y - p.y) < 0.008) continue;
      segments.push({ a: vertexIndexOf(p.x, p.y), b: vertexIndexOf(q.x, q.y) });
    }
  }
  const edgeSet = new Set<string>();
  const edges: CubeEdge[] = [];
  for (const segment of segments) {
    if (segment.a === segment.b) continue;
    const key = segment.a < segment.b ? `${segment.a}:${segment.b}` : `${segment.b}:${segment.a}`;
    if (!edgeSet.has(key)) {
      edgeSet.add(key);
      edges.push(segment.a < segment.b ? [segment.a, segment.b] : [segment.b, segment.a]);
    }
  }

  // روابط موازی بین یال‌ها (اختلاف زاویه < ۶°)
  const angleOf = (edge: CubeEdge) => {
    const a = vertices[edge[0]];
    const b = vertices[edge[1]];
    return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  };
  let parallelPairs = 0;
  for (let i = 0; i < edges.length; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      const diff = Math.abs(((angleOf(edges[i]) - angleOf(edges[j])) % 180 + 180) % 180);
      if (diff < 6 || diff > 174) parallelPairs++;
    }
  }

  // تطبیق قالب پس از نرمال‌سازی bbox (مقیاس/جابه‌جایی خنثی)
  let matchedVertices = 0;
  let missingEdges: CubeEdge[] = [];
  let extraEdges: CubeEdge[] = [];
  if (vertices.length >= 2) {
    const minX = Math.min(...vertices.map((v) => v.x));
    const maxX = Math.max(...vertices.map((v) => v.x));
    const minY = Math.min(...vertices.map((v) => v.y));
    const maxY = Math.max(...vertices.map((v) => v.y));
    const rangeX = Math.max(0.001, maxX - minX);
    const rangeY = Math.max(0.001, maxY - minY);
    const normalized = vertices.map((v) => ({ x: (v.x - minX) / rangeX, y: (v.y - minY) / rangeY }));
    const tMinX = Math.min(...CUBE_TEMPLATE_VERTICES.map((v) => v.x));
    const tMaxX = Math.max(...CUBE_TEMPLATE_VERTICES.map((v) => v.x));
    const tMinY = Math.min(...CUBE_TEMPLATE_VERTICES.map((v) => v.y));
    const tMaxY = Math.max(...CUBE_TEMPLATE_VERTICES.map((v) => v.y));
    const templateNormalized = CUBE_TEMPLATE_VERTICES.map((v) => ({
      x: (v.x - tMinX) / Math.max(0.001, tMaxX - tMinX),
      y: (v.y - tMinY) / Math.max(0.001, tMaxY - tMinY),
    }));
    const templateToDetected = new Map<number, number>();
    templateNormalized.forEach((templateVertex, templateIndex) => {
      let best = -1;
      let bestDist = Infinity;
      normalized.forEach((vertex, index) => {
        const dist = Math.hypot(vertex.x - templateVertex.x, vertex.y - templateVertex.y);
        if (dist < bestDist) {
          bestDist = dist;
          best = index;
        }
      });
      if (best >= 0 && bestDist <= VERTEX_MATCH_DIST) {
        templateToDetected.set(templateIndex, best);
        matchedVertices++;
      }
    });
    const detectedAsTemplate = new Set(templateToDetected.values());
    missingEdges = CUBE_TEMPLATE_EDGES.filter(([a, b]) => {
      const da = templateToDetected.get(a);
      const db = templateToDetected.get(b);
      if (da === undefined || db === undefined) return true;
      return edges.every(([x, y]) => !((x === da && y === db) || (x === db && y === da)));
    });
    extraEdges = edges.filter(([a, b]) => {
      if (!detectedAsTemplate.has(a) || !detectedAsTemplate.has(b)) return true;
      return CUBE_TEMPLATE_EDGES.every(
        ([ta, tb]) =>
          !(templateToDetected.get(ta) === a && templateToDetected.get(tb) === b) &&
          !(templateToDetected.get(ta) === b && templateToDetected.get(tb) === a),
      );
    });
  }

  return { vertices, edges, parallelPairs, matchedVertices, missingEdges, extraEdges };
}

export default function cubeDrawingAnalyzer(ctx: AnalyzerContext): AnalyzerOutput {
  const strokes = ctx.input.drawingStrokes ?? [];
  const base = analyzeDrawing(strokes);
  const cube = analyzeCubeDrawing(strokes);
  const evidence: AiEvidenceItem[] = [
    { feature: "cube-vertex-candidates", value: cube.vertices.length },
    { feature: "cube-edge-candidates", value: cube.edges.length },
    { feature: "cube-parallel-pairs", value: cube.parallelPairs },
    { feature: "cube-template-vertices-matched", value: cube.matchedVertices },
    { feature: "cube-missing-edge-candidates", value: cube.missingEdges.length },
    { feature: "cube-extra-edge-candidates", value: cube.extraEdges.length },
  ];
  const qualityFlags: string[] = [...base.structuralDeviations];
  if (cube.missingEdges.length) qualityFlags.push("cube-edges-missing-candidates");
  if (cube.vertices.length < 8) qualityFlags.push("cube-vertices-incomplete");
  return {
    suggestedScore: null,
    confidenceBase: null,
    evidence,
    qualityFlags,
    detectedFeatures: {
      vertices: cube.vertices,
      edges: cube.edges,
      parallelPairs: cube.parallelPairs,
      matchedVertices: cube.matchedVertices,
      missingEdges: cube.missingEdges,
      extraEdges: cube.extraEdges,
      strokeCount: base.drawStrokeCount,
      durationMs: base.durationMs,
      corrections: base.erasureCount,
    },
    biomarkersExtra: {
      drawingDurationMs: base.durationMs,
      drawingStrokeCount: base.drawStrokeCount,
      drawingCorrections: base.erasureCount,
    },
  };
}
