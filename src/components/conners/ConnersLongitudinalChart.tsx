import type { ConnersLongitudinalPoint } from "@/lib/conners/longitudinal";
import { longitudinalMetric, longitudinalValue } from "@/lib/conners/longitudinal";
import { faDate, faNum } from "@/lib/conners/ui";
import { connersTimepointLabel } from "@/lib/conners/types";

const LINE_COLORS = ["#1d4ed8", "#db2777", "#059669", "#d97706", "#7c3aed"];

function shortTitle(title: string): string {
  return title.length > 20 ? `${title.slice(0, 19)}…` : title;
}

/**
 * نمودار روند طولی به‌ازای هر شاخص در یک گروه سازگار (فرم+پاسخ‌دهنده).
 * فقط وقتی همه نقاط T معتبر دارند روی T رسم می‌شود؛ در غیر این صورت درصد از حداکثر
 * نمره خام با برچسب صریح رسم می‌شود تا روند در حالت بدون هنجار هم قابل مشاهده باشد.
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
  const metric = longitudinalMetric(points);
  const usable = points.filter((p) => p.scales.some((s) => longitudinalValue(s, metric) !== null));
  if (usable.length < 2 || !scaleKeys.length) {
    return (
      <p className="mt-2 rounded-xl bg-surface p-3 text-[11px] leading-6 text-slate-500">
        برای رسم روند، حداقل دو اجرای تکمیل‌شده در یک گروه (فرم و نوع پاسخ‌دهنده یکسان) لازم است.
      </p>
    );
  }
  const width = Math.max(420, usable.length * 140);
  const height = 232;
  const isT = metric === "T";
  const yFor = isT
    ? (t: number) => 192 - ((Math.max(20, Math.min(100, t)) - 20) / 80) * 168
    : (pct: number) => 192 - (Math.max(0, Math.min(100, pct)) / 100) * 168;
  const xFor = (i: number) => (usable.length === 1 ? width / 2 : 40 + (i * (width - 80)) / (usable.length - 1));
  const guides = isT ? [50, 60, 70] : [25, 50, 75];

  const series = scaleKeys
    .map((scale, si) => {
      const pts = usable
        .map((p, i) => {
          const s = p.scales.find((x) => x.key === scale.key);
          const v = s ? longitudinalValue(s, metric) : null;
          return v !== null ? { i, v, date: p.completedAt, timepoint: p.timepoint } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
      return { ...scale, color: LINE_COLORS[si % LINE_COLORS.length], pts };
    })
    .filter((s) => s.pts.length > 0);

  return (
    <figure className="mt-3">
      <svg viewBox={`0 0 ${width} ${height + 28}`} className="h-auto w-full" role="img" aria-label={isT ? "نمودار روند طولی نمرات T" : "نمودار روند طولی درصد از حداکثر نمره خام"}>
        {guides.map((g) => (
          <g key={g}>
            <line x1={30} x2={width - 10} y1={yFor(g)} y2={yFor(g)} stroke={g === (isT ? 50 : 50) ? "#cbd5e1" : "#fda4af"} strokeDasharray="4 3" strokeWidth="1" />
            <text x={width - 12} y={yFor(g) - 3} textAnchor="end" fontSize="11" fill="#94a3b8">{isT ? `T=${faNum(g)}` : `${faNum(g)}٪`}</text>
          </g>
        ))}
        <line x1={30} x2={width - 10} y1={yFor(isT ? 20 : 0)} y2={yFor(isT ? 20 : 0)} stroke="#e2e8f0" strokeWidth="1" />
        {series.map((s) => (
          <g key={s.key}>
            {s.pts.length > 1 && (
              <polyline
                points={s.pts.map((p) => `${xFor(p.i)},${yFor(p.v)}`).join(" ")}
                fill="none"
                stroke={s.color}
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            )}
            {s.pts.map((p) => (
              <g key={`${s.key}-${p.i}`}>
                <circle cx={xFor(p.i)} cy={yFor(p.v)} r="4" fill={s.color} stroke="#fff" strokeWidth="1.5" />
                <text x={xFor(p.i)} y={yFor(p.v) - 8} textAnchor="middle" fontSize="12" fontWeight="700" fill={s.color}>
                  {isT ? faNum(p.v) : `${faNum(p.v)}٪`}
                </text>
              </g>
            ))}
          </g>
        ))}
        {usable.map((p, i) => (
          <text key={p.resultId} x={xFor(i)} y={height + 16} textAnchor="middle" fontSize="11" fill="#64748b">
            {faDate(p.completedAt)}
          </text>
        ))}
        <text x={30} y={yFor(isT ? 20 : 0) + 14} fontSize="8" fill="#94a3b8">{isT ? "T=20" : "۰٪"}</text>
      </svg>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600" aria-label="راهنمای شاخص‌ها">
        {series.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} aria-hidden="true" />
            {s.title}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[10px] leading-5 text-slate-400">
        آخرین نقطه زمانی این سری: {connersTimepointLabel(usable[usable.length - 1].timepoint)} — حرکت خط به‌معنای اثربخشی قطعی درمان نیست و فقط تغییر توصیفی{" "}
        {isT ? "نمره استاندارد (T)" : "درصد از حداکثر نمره خام"} بین اجراهاست.
      </p>
    </figure>
  );
}
