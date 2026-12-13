import { toPersianDigits } from "@/lib/scoring";

export type MocaRadarPoint = { label: string; percent: number | null };

const SIZE = 320;
const CENTER = SIZE / 2;
const RADIUS = 118;

/**
 * نمودار راداری پروفایل شناختی (SVG خالص).
 * مقدارها درصدِ سقفِ در دسترسِ همان حوزه‌اند
 * (domain_score / maximum_domain_score × 100) و هرگز percentile جمعیتی نیستند.
 */
export default function MocaRadarChart({ points }: { points: readonly MocaRadarPoint[] }) {
  if (!points.length) return null;
  const angleFor = (index: number) => (index / points.length) * Math.PI * 2 - Math.PI / 2;
  const vertex = (index: number, fraction: number) => {
    const angle = angleFor(index);
    return { x: CENTER + Math.cos(angle) * fraction * RADIUS, y: CENTER + Math.sin(angle) * fraction * RADIUS };
  };
  const polygonFor = (fraction: number) =>
    points.map((_, i) => {
      const p = vertex(i, fraction);
      return `${p.x},${p.y}`;
    }).join(" ");
  const valuePolygon = points
    .map((point, i) => {
      if (point.percent === null) return null;
      const p = vertex(i, Math.max(0, Math.min(1, point.percent / 100)));
      return `${p.x},${p.y}`;
    })
    .filter(Boolean)
    .join(" ");

  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="mx-auto h-auto w-full max-w-sm" role="img" aria-label="نمودار راداری پروفایل شناختی بر حسب درصد از سقف هر حوزه">
      {[0.25, 0.5, 0.75, 1].map((fraction) => (
        <polygon key={fraction} points={polygonFor(fraction)} fill="none" stroke="#e2e8f0" strokeWidth="1" />
      ))}
      {points.map((_, i) => {
        const outer = vertex(i, 1);
        return <line key={i} x1={CENTER} y1={CENTER} x2={outer.x} y2={outer.y} stroke="#e2e8f0" strokeWidth="1" />;
      })}
      {valuePolygon && <polygon points={valuePolygon} fill="#2563eb" fillOpacity="0.25" stroke="#2563eb" strokeWidth="2" />}
      {points.map((point, i) => {
        if (point.percent === null) return null;
        const p = vertex(i, Math.min(1, point.percent / 100));
        return <circle key={i} cx={p.x} cy={p.y} r="3.5" fill="#2563eb" stroke="#fff" strokeWidth="1.5" />;
      })}
      {points.map((point, i) => {
        const labelPos = vertex(i, 1.22);
        return (
          <text key={i} x={labelPos.x} y={labelPos.y} textAnchor="middle" dominantBaseline="middle" fontSize="11" fill="#334155">
            {point.label}
            {point.percent !== null ? ` (${toPersianDigits(Math.round(point.percent))}٪)` : ""}
          </text>
        );
      })}
    </svg>
  );
}
