import type { ConnersScaleScore } from "@/lib/conners/scoring";
import { faNum } from "@/lib/conners/ui";

const BAND_COLOR: Record<string, string> = {
  LOW: "bg-slate-400",
  AVERAGE: "bg-sky-500",
  ABOVE_AVERAGE: "bg-amber-500",
  ELEVATED: "bg-orange-500",
  VERY_ELEVATED: "bg-rose-600",
};

function shortTitle(title: string): string {
  return title.length > 22 ? `${title.slice(0, 21)}…` : title;
}

/** نمودار میله‌ای و نیمرخ نمرات T — فقط وقتی T معتبر وجود دارد */
export default function ConnersCharts({ scores }: { scores: ConnersScaleScore[] }) {
  const withT = scores.filter((s) => s.tScore !== null);
  if (!withT.length) {
    return (
      <p className="rounded-xl bg-surface p-4 text-xs leading-6 text-slate-500">
        نمره استاندارد (T) معتبری برای این اجرا در دسترس نیست؛ نمودار بالینی نمایش داده نمی‌شود.
      </p>
    );
  }
  const heightPct = (t: number) => Math.max(4, Math.min(100, ((t - 20) / 80) * 100));
  const width = Math.max(320, withT.length * 90);
  const point = (i: number) => {
    const s = withT[i];
    const x = withT.length === 1 ? width / 2 : 30 + (i * (width - 60)) / (withT.length - 1);
    const y = 110 - ((s.tScore! - 20) / 80) * 100;
    return { x, y, s };
  };
  const points = withT.map((_, i) => point(i));
  const polyline = points.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <figure>
        <figcaption className="text-xs font-extrabold text-slate-700">نمودار میله‌ای نمرات T</figcaption>
        <div className="mt-3 flex h-44 items-end gap-2 border-b border-slate-200 pb-0" role="img" aria-label="نمودار میله‌ای نمرات T شاخص‌ها">
          {withT.map((s) => (
            <div key={s.key} className="flex min-w-0 flex-1 flex-col items-center justify-end">
              <span className="mb-1 text-[11px] font-extrabold text-slate-700">{faNum(s.tScore!)}</span>
              <div
                className={`w-full max-w-14 rounded-t ${BAND_COLOR[s.bandKey ?? ""] ?? "bg-brand-500"}`}
                style={{ height: `${heightPct(s.tScore!)}%`, minHeight: 6 }}
                title={`${s.title}: T=${s.tScore}`}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-2">
          {withT.map((s) => (
            <span key={s.key} className="min-w-0 flex-1 truncate text-center text-[10px] leading-4 text-slate-500" title={s.title}>
              {shortTitle(s.title)}
            </span>
          ))}
        </div>
      </figure>
      <figure>
        <figcaption className="text-xs font-extrabold text-slate-700">نمودار نیمرخ نمرات T</figcaption>
        <svg viewBox={`0 0 ${width} 150`} className="mt-2 h-auto w-full" role="img" aria-label="نمودار خطی نیمرخ نمرات T">
          {[50, 65, 70].map((t) => {
            const y = 110 - ((t - 20) / 80) * 100;
            return (
              <g key={t}>
                <line x1={20} x2={width - 10} y1={y} y2={y} stroke={t === 50 ? "#cbd5e1" : "#fda4af"} strokeDasharray="4 3" strokeWidth="1" />
                <text x={width - 12} y={y - 3} textAnchor="end" fontSize="9" fill="#94a3b8">T={faNum(t)}</text>
              </g>
            );
          })}
          <line x1={20} x2={width - 10} y1={110} y2={110} stroke="#e2e8f0" strokeWidth="1" />
          {points.length > 1 && <polyline points={polyline} fill="none" stroke="#1d4ed8" strokeWidth="2.5" strokeLinejoin="round" />}
          {points.map((p) => (
            <g key={p.s.key}>
              <circle cx={p.x} cy={p.y} r="4" fill="#1d4ed8" stroke="#fff" strokeWidth="1.5" />
              <text x={p.x} y={p.y - 8} textAnchor="middle" fontSize="10" fontWeight="700" fill="#1e3a8a">{faNum(p.s.tScore!)}</text>
              <text x={p.x} y={142} textAnchor="middle" fontSize="9" fill="#64748b">{shortTitle(p.s.title)}</text>
            </g>
          ))}
          <text x={6} y={14} fontSize="9" fill="#94a3b8">T=100</text>
          <text x={6} y={114} fontSize="9" fill="#94a3b8">T=20</text>
        </svg>
      </figure>
    </div>
  );
}
