"use client";

import { useState } from "react";
import { toPersianDigits } from "@/lib/scoring";
import type { MocaStroke } from "@/lib/moca/drawing";

type ClockCircle = { cx: number; cy: number; radius: number } | null;
type ClockHand = { angleDeg: number; lengthRatio: number };
type ClockNumber = { sector: number; x: number; y: number };
type CubeVertex = { x: number; y: number };
type TrailTapPoint = { pointId: string; x: number; y: number; tMs: number };

function strokePath(stroke: MocaStroke): string {
  return stroke.points.map((point, i) => `${i === 0 ? "M" : "L"}${(point.x * 100).toFixed(2)} ${(point.y * 100).toFixed(2)}`).join(" ");
}

/**
 * پوشش شواهد دیداری متخصص (فاز ۴ دیجیتال) — فقط روی صفحه‌ی بازبینی.
 * نقاشی اصلی هرگز تغییر نمی‌کند؛ لایه‌ی رویی جداگانه روی همان مختصات خام کشیده می‌شود
 * و با کلید نمایش/پنهان قابل جابه‌جایی است. هرگز به بیمار در حین اجرا نشان داده نمی‌شود.
 */
export default function MocaEvidenceOverlay({
  kind,
  strokes,
  detectedFeatures,
}: {
  kind: "clock" | "cube" | "trail";
  strokes?: readonly MocaStroke[];
  detectedFeatures?: Record<string, unknown> | null;
}) {
  const [showOverlay, setShowOverlay] = useState(true);
  const features = detectedFeatures ?? {};
  const circle = (features.circle ?? null) as ClockCircle;
  const hands = (Array.isArray(features.handCandidates) ? features.handCandidates : []) as ClockHand[];
  const numbers = (Array.isArray(features.numberCandidates) ? features.numberCandidates : []) as ClockNumber[];
  const vertices = (Array.isArray(features.vertices) ? features.vertices : []) as CubeVertex[];
  const edges = (Array.isArray(features.edges) ? features.edges : []) as [number, number][];
  const taps = (Array.isArray(features.taps) ? features.taps : []) as TrailTapPoint[];

  const hasOverlayData =
    (kind === "clock" && Boolean(circle || hands.length || numbers.length)) ||
    (kind === "cube" && vertices.length > 0) ||
    (kind === "trail" && taps.length > 0);
  if (!hasOverlayData && !strokes?.length) return null;

  return (
    <div className="space-y-2">
      <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-slate-700">
        <input type="checkbox" checked={showOverlay} onChange={(event) => setShowOverlay(event.target.checked)} className="h-5 w-5 accent-violet-600" />
        نمایش لایه‌ی شواهد AI (فقط متخصص)
      </label>
      <svg viewBox="0 0 100 100" className="h-auto w-full rounded-2xl border border-slate-200 bg-white" role="img" aria-label="پوشش شواهد دیداری">
        {(strokes ?? []).map((stroke, i) =>
          stroke.kind === "draw" ? (
            <path key={i} d={strokePath(stroke)} fill="none" stroke="#111827" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
          ) : null,
        )}
        {showOverlay && kind === "clock" && circle && (
          <>
            <circle cx={circle.cx * 100} cy={circle.cy * 100} r={circle.radius * 100} fill="none" stroke="#7c3aed" strokeWidth="1.4" strokeDasharray="3 2" />
            <circle cx={circle.cx * 100} cy={circle.cy * 100} r="1.6" fill="#7c3aed" />
            {hands.map((hand, i) => {
              const rad = (hand.angleDeg * Math.PI) / 180;
              const length = hand.lengthRatio * circle.radius * 100;
              return (
                <line
                  key={i}
                  x1={circle.cx * 100}
                  y1={circle.cy * 100}
                  x2={circle.cx * 100 + Math.sin(rad) * length}
                  y2={circle.cy * 100 - Math.cos(rad) * length}
                  stroke="#dc2626"
                  strokeWidth="1.6"
                />
              );
            })}
            {numbers.map((candidate, i) => (
              <g key={i}>
                <rect x={candidate.x * 100 - 3.4} y={candidate.y * 100 - 3.4} width="6.8" height="6.8" fill="none" stroke="#059669" strokeWidth="1" />
                <text x={candidate.x * 100} y={candidate.y * 100 + 1.4} textAnchor="middle" fontSize="3.4" fill="#059669">
                  {toPersianDigits(candidate.sector + 1)}
                </text>
              </g>
            ))}
          </>
        )}
        {showOverlay && kind === "cube" && (
          <>
            {edges.map(([a, b], i) => {
              const va = vertices[a];
              const vb = vertices[b];
              if (!va || !vb) return null;
              return <line key={i} x1={va.x * 100} y1={va.y * 100} x2={vb.x * 100} y2={vb.y * 100} stroke="#7c3aed" strokeWidth="0.9" />;
            })}
            {vertices.map((vertex, i) => (
              <circle key={i} cx={vertex.x * 100} cy={vertex.y * 100} r="1.7" fill="#dc2626" stroke="#fff" strokeWidth="0.6" />
            ))}
          </>
        )}
        {showOverlay && kind === "trail" && (
          <>
            {taps.slice(1).map((tap, i) => {
              const prev = taps[i];
              return (
                <line key={i} x1={prev.x * 100} y1={prev.y * 100} x2={tap.x * 100} y2={tap.y * 100} stroke="#2563eb" strokeWidth="1.1" />
              );
            })}
            {taps.map((tap, i) => (
              <g key={i}>
                <circle cx={tap.x * 100} cy={tap.y * 100} r="3.2" fill="#2563eb" stroke="#fff" strokeWidth="0.8" />
                <text x={tap.x * 100} y={tap.y * 100 + 1.3} textAnchor="middle" fontSize="3.2" fill="#fff">
                  {toPersianDigits(i + 1)}
                </text>
              </g>
            ))}
          </>
        )}
      </svg>
    </div>
  );
}
