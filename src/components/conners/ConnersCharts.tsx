import type { ConnersScaleScore } from "@/lib/conners/scoring";
import { faNum } from "@/lib/conners/ui";
import { rawPercent, scaleColor } from "@/components/conners/charts";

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

/**
 * نمودار میله‌ای و نیمرخ نمرات.
 * فقط وقتی همه شاخص‌ها T معتبر داشته باشند نمودار T رسم می‌شود؛ در غیر این صورت
 * درصد از حداکثر نمره خام با برچسب صریح رسم می‌شود (بدون رنگ‌بندی شدت بالینی).
 */
export default function ConnersCharts({ scores }: { scores: ConnersScaleScore[] }) {
  const allT = scores.length > 0 && scores.every((s) => s.tScore !== null);
  if (!allT) {
    const rows = scores
      .map((s, i) => ({ s, i, pct: rawPercent(s.raw, s.maxRaw) }))
      .filter((r) => r.pct !== null);
    if (!rows.length) {
      return (
        <p className="rounded-xl bg-surface p-4 text-xs leading-6 text-slate-500">
          نمره‌ای برای رسم نمودار در این اجرا ثبت نشده است.
        </p>
      );
    }
    const width = Math.max(320, scores.length * 90);
    const xFor = (origIndex: number) =>
      scores.length === 1 ? width / 2 : 30 + (origIndex * (width - 60)) / (scores.length - 1);
    const yFor = (pct: number) => 110 - (Math.max(0, Math.min(100, pct)) / 100) * 100;
    const line = rows.map((r) => `${xFor(r.i)},${yFor(r.pct!)}`).join(" ");
    return (
      <div>
        <div className="grid gap-6 lg:grid-cols-2">
          <figure>
            <figcaption className="text-xs font-extrabold text-slate-700">درصد از حداکثر نمره خام هر شاخص</figcaption>
            <div className="mt-3 flex h-44 items-end gap-2 border-b border-slate-200 pb-0" role="img" aria-label="نمودار میله‌ای درصد از حداکثر نمره خام شاخص‌ها">
              {scores.map((s) => {
                const pct = rawPercent(s.raw, s.maxRaw);
                return (
                  <div key={s.key} className="flex min-w-0 flex-1 flex-col items-center justify-end">
                    <span className="mb-1 text-[11px] font-extrabold text-slate-700">{pct !== null ? `${faNum(pct)}٪` : "—"}</span>
                    <div
                      className="w-full max-w-14 rounded-t"
                      style={{ height: pct !== null ? `${Math.max(4, Math.min(100, pct))}%` : 4, backgroundColor: scaleColor(s.key), opacity: pct !== null ? 1 : 0.25 }}
                      title={`${s.title}: ${s.raw !== null ? `${s.raw}/${s.maxRaw}` : "ناقص"}`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-1 flex gap-2">
              {scores.map((s) => (
                <span key={s.key} className="min-w-0 flex-1 truncate text-center text-[10px] leading-4 text-slate-500" title={s.title}>
                  {shortTitle(s.title)}
                </span>
              ))}
            </div>
          </figure>
          <figure>
            <figcaption className="text-xs font-extrabold text-slate-700">نیمرخ درصد از حداکثر نمره خام</figcaption>
            <svg viewBox={`0 0 ${width} 150`} className="mt-2 h-auto w-full" role="img" aria-label="نمودار خطی نیمرخ درصد از حداکثر نمره خام">
              {[25, 50, 75].map((g) => (
                <g key={g}>
                  <line x1={20} x2={width - 10} y1={yFor(g)} y2={yFor(g)} stroke="#e2e8f0" strokeDasharray="4 3" strokeWidth="1" />
                  <text x={width - 12} y={yFor(g) - 3} textAnchor="end" fontSize="9" fill="#94a3b8">{faNum(g)}٪</text>
                </g>
              ))}
              <line x1={20} x2={width - 10} y1={110} y2={110} stroke="#e2e8f0" strokeWidth="1" />
              {rows.length > 1 && <polyline points={line} fill="none" stroke="#1d4ed8" strokeWidth="2.5" strokeLinejoin="round" />}
              {rows.map((r) => (
                <g key={r.s.key}>
                  <circle cx={xFor(r.i)} cy={yFor(r.pct!)} r="4" fill="#1d4ed8" stroke="#fff" strokeWidth="1.5" />
                  <text x={xFor(r.i)} y={yFor(r.pct!) - 8} textAnchor="middle" fontSize="10" fontWeight="700" fill="#1e3a8a">{`${faNum(r.pct!)}٪`}</text>
                  <text x={xFor(r.i)} y={142} textAnchor="middle" fontSize="9" fill="#64748b">{shortTitle(r.s.title)}</text>
                </g>
              ))}
              <text x={6} y={14} fontSize="9" fill="#94a3b8">۱۰۰٪</text>
              <text x={6} y={114} fontSize="9" fill="#94a3b8">۰٪</text>
            </svg>
          </figure>
        </div>
        <p className="mt-2 text-[11px] leading-6 text-slate-500">
          نمره استاندارد (T) معتبری برای همه شاخص‌ها در دسترس نیست؛ مقادیر بالا درصد از حداکثر نمره خام‌اند و صدک یا شدت بالینی محسوب نمی‌شوند.
        </p>
      </div>
    );
  }
  const withT = scores;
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
