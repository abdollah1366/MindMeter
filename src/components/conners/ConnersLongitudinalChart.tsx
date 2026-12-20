import type { ConnersLongitudinalPoint } from "@/lib/conners/longitudinal";
import { faDate, faNum } from "@/lib/conners/ui";
import { connersTimepointLabel } from "@/lib/conners/types";

const LINE_COLORS = ["#1d4ed8", "#db2777", "#059669", "#d97706", "#7c3aed"];

function shortTitle(title: string): string {
  return title.length > 20 ? `${title.slice(0, 19)}…` : title;
}

/**
 * نمودار روند طولی نمرات T به‌ازای هر شاخص در یک گروه سازگار (فرم+پاسخ‌دهنده).
 * فقط نقاط دارای T رسم می‌شوند؛ خطوط راهنمای T=50/60/70 برای خوانایی‌اند.
 */
export default function ConnersLongitudinalChart({
  points,
}: {
  points: ConnersLongitudinalPoint[];
}) {
  const scaleKeys: { key: string; title: string }[] = [];
  for (const p of points) {
    for (const s of p.scales) {
      if (!scaleKeys.some((x) => x.key === s.key)) scaleKeys.push({ key: s.key, title: s.title });
    }
  }
  const tPoints = points.filter((p) => p.scales.some((s) => s.tScore !== null));
  if (tPoints.length < 2 || !scaleKeys.length) {
    return (
      <p className="mt-2 rounded-xl bg-surface p-3 text-[11px] leading-6 text-slate-500">
        برای رسم روند، حداقل دو اجرای تکمیل‌شده با نمره استاندارد در یک گروه لازم است.
      </p>
    );
  }
  const width = Math.max(360, tPoints.length * 110);
  const height = 180;
  const yFor = (t: number) => 140 - ((Math.max(20, Math.min(100, t)) - 20) / 80) * 120;
  const xFor = (i: number) => (tPoints.length === 1 ? width / 2 : 40 + (i * (width - 80)) / (tPoints.length - 1));

  const series = scaleKeys
    .map((scale, si) => {
      const pts = tPoints
        .map((p, i) => {
          const s = p.scales.find((x) => x.key === scale.key);
          return s?.tScore !== null && s?.tScore !== undefined ? { i, t: s.tScore, date: p.completedAt, timepoint: p.timepoint } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
      return { ...scale, color: LINE_COLORS[si % LINE_COLORS.length], pts };
    })
    .filter((s) => s.pts.length > 0);

  return (
    <figure className="mt-3">
      <svg viewBox={`0 0 ${width} ${height + 28}`} className="h-auto w-full" role="img" aria-label="نمودار روند طولی نمرات T">
        {[50, 60, 70].map((t) => (
          <g key={t}>
            <line x1={30} x2={width - 10} y1={yFor(t)} y2={yFor(t)} stroke={t === 50 ? "#cbd5e1" : "#fda4af"} strokeDasharray="4 3" strokeWidth="1" />
            <text x={width - 12} y={yFor(t) - 3} textAnchor="end" fontSize="9" fill="#94a3b8">T={faNum(t)}</text>
          </g>
        ))}
        <line x1={30} x2={width - 10} y1={yFor(20)} y2={yFor(20)} stroke="#e2e8f0" strokeWidth="1" />
        {series.map((s) => (
          <g key={s.key}>
            {s.pts.length > 1 && (
              <polyline
                points={s.pts.map((p) => `${xFor(p.i)},${yFor(p.t)}`).join(" ")}
                fill="none"
                stroke={s.color}
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            )}
            {s.pts.map((p) => (
              <g key={`${s.key}-${p.i}`}>
                <circle cx={xFor(p.i)} cy={yFor(p.t)} r="4" fill={s.color} stroke="#fff" strokeWidth="1.5" />
                <text x={xFor(p.i)} y={yFor(p.t) - 8} textAnchor="middle" fontSize="10" fontWeight="700" fill={s.color}>
                  {faNum(p.t)}
                </text>
              </g>
            ))}
          </g>
        ))}
        {tPoints.map((p, i) => (
          <text key={p.resultId} x={xFor(i)} y={height + 14} textAnchor="middle" fontSize="9" fill="#64748b">
            {faDate(p.completedAt)}
          </text>
        ))}
        <text x={30} y={yFor(20) + 14} fontSize="8" fill="#94a3b8">T=20</text>
      </svg>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600" aria-label="راهنمای شاخص‌ها">
        {series.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} aria-hidden="true" />
            {s.title}
            <span className="sr-only">({connersTimepointLabel(tPoints[0].timepoint)})</span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[10px] leading-5 text-slate-400">
        آخرین نقطه زمانی این سری: {connersTimepointLabel(tPoints[tPoints.length - 1].timepoint)} — حرکت خط به‌معنای اثربخشی قطعی درمان نیست و فقط تغییر توصیفی نمره استاندارد بین اجراهاست.
      </p>
    </figure>
  );
}
