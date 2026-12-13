"use client";

import { toPersianDigits } from "@/lib/scoring";

export type MocaChartPoint = {
  label: string;
  adjusted: number | null;
  raw: number | null;
};

const W = 640;
const H = 260;
const PAD = { top: 16, right: 16, bottom: 36, left: 40 };

/** نمودار طولی نمرات موکا (SVG خالص، بدون کتابخانه‌ی نمودار). */
export default function MocaLongitudinalChart({ points }: { points: MocaChartPoint[] }) {
  if (!points.length) return null;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length === 1 ? innerW / 2 : (i * innerW) / (points.length - 1));
  const y = (value: number) => PAD.top + innerH - (Math.min(30, Math.max(0, value)) / 30) * innerH;

  const line = (key: "adjusted" | "raw") =>
    points
      .map((point, i) => (point[key] === null ? null : `${x(i)},${y(point[key] as number)}`))
      .filter(Boolean)
      .join(" ");

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="نمودار روند نمرات موکا">
        {[0, 10, 20, 30].map((value) => (
          <g key={value}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(value)} y2={y(value)} stroke="#e2e8f0" strokeWidth="1" />
            <text x={PAD.left - 8} y={y(value) + 4} textAnchor="end" fontSize="12" fill="#64748b">
              {toPersianDigits(value)}
            </text>
          </g>
        ))}
        {points.some((point) => point.raw !== null) && (
          <polyline points={line("raw")} fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="5 4" />
        )}
        <polyline points={line("adjusted")} fill="none" stroke="#2563eb" strokeWidth="3" />
        {points.map((point, i) => (
          <g key={i}>
            {point.adjusted !== null && <circle cx={x(i)} cy={y(point.adjusted)} r="5" fill="#2563eb" stroke="#fff" strokeWidth="2" />}
            {point.raw !== null && <circle cx={x(i)} cy={y(point.raw)} r="3.5" fill="#94a3b8" stroke="#fff" strokeWidth="1.5" />}
            <text x={x(i)} y={H - 12} textAnchor="middle" fontSize="11" fill="#475569">
              {point.label}
            </text>
          </g>
        ))}
      </svg>
      <div className="flex flex-wrap gap-4 text-sm text-slate-600">
        <span><span className="inline-block h-2.5 w-2.5 rounded-full bg-brand-600" /> نمره‌ی نهایی تعدیل‌شده</span>
        <span><span className="inline-block h-2.5 w-2.5 rounded-full bg-slate-400" /> نمره‌ی خام</span>
      </div>
    </div>
  );
}
