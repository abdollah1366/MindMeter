import type { ConnersScaleScore } from "@/lib/conners/scoring";
import type { ConnersCompareRow } from "@/lib/conners/compare";
import type { ConnersSlopeRow } from "@/lib/conners/longitudinal";
import { faNum } from "@/lib/conners/ui";

/** هویت رنگی ثابت هر شاخص (نشان‌دهنده هویت شاخص، نه شدت بالینی) */
export const SCALE_COLORS: Record<string, string> = {
  oppositional: "#9333ea",
  cognitive_problems: "#2563eb",
  inattention: "#2563eb",
  inattention_memory: "#2563eb",
  hyperactivity: "#ea580c",
  hyperactivity_impulsivity: "#ea580c",
  hyperactivity_restlessness: "#ea580c",
  adhd_index: "#0d9488",
  adhd_total_symptoms: "#475569",
  classroom_behavior: "#9333ea",
  group_participation: "#059669",
  attitude_to_authority: "#ea580c",
  total_score: "#475569",
  impulsivity_emotional_lability: "#db2777",
  self_concept: "#64748b",
};

export function scaleColor(key: string): string {
  return SCALE_COLORS[key] ?? "#2563eb";
}

/** درصد از حداکثر نمره خام — صرفاً توصیفی، نه صدک/احتمال/شدت استاندارد */
export function rawPercent(raw: number | null, maxRaw: number): number | null {
  if (raw === null || maxRaw <= 0) return null;
  return Math.round((raw / maxRaw) * 1000) / 10;
}

export function responseDistribution(itemScores: { score: number }[]): { value: number; count: number; pct: number }[] {
  const total = itemScores.length;
  return [0, 1, 2, 3].map((value) => {
    const count = itemScores.filter((s) => s.score === value).length;
    return { value, count, pct: total ? Math.round((count / total) * 1000) / 10 : 0 };
  });
}

function shortTitle(title: string): string {
  return title.length > 20 ? `${title.slice(0, 19)}…` : title;
}

/** دونات کوچک درصد از حداکثر برای یک شاخص */
export function ScaleDonut({ percent, color, size = 98 }: { percent: number | null; color: string; size?: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  const pct = percent ?? 0;
  return (
    <svg width={size} height={size} viewBox="0 0 84 84" role="img" aria-label={percent !== null ? `${faNum(percent)} درصد از حداکثر نمره` : "بدون نمره"}>
      <circle cx="42" cy="42" r={r} fill="none" stroke="#e2e8f0" strokeWidth="9" />
      {percent !== null && (
        <circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${Math.max(0, Math.min(100, pct))} 100`}
          transform="rotate(-90 42 42)"
        />
      )}
      <text x="42" y="40" textAnchor="middle" fontSize="13" fontWeight="800" fill="#1e293b">
        {percent !== null ? `${faNum(percent)}٪` : "—"}
      </text>
      <text x="42" y="55" textAnchor="middle" fontSize="8" fill="#94a3b8">از حداکثر</text>
    </svg>
  );
}

export type RadarAxis = { key: string; title: string; tScore: number | null; raw: number | null; maxRaw: number };

/** نمودار راداری نیمرخ شاخص‌ها (T در صورت وجود، وگرنه درصد خام با برچسب صریح) */
export function RadarChart({ axes, previous }: { axes: RadarAxis[]; previous?: RadarAxis[] | null }) {
  const prevAllT = !previous || previous.every((a) => a.tScore !== null);
  const useT = axes.length > 0 && axes.every((a) => a.tScore !== null) && prevAllT;
  const valueOf = (a: RadarAxis): number => {
    if (useT && a.tScore !== null) return Math.max(0, Math.min(100, ((a.tScore - 20) / 80) * 100));
    return rawPercent(a.raw, a.maxRaw) ?? 0;
  };
  const cx = 180;
  const cy = 145;
  const radius = 95;
  const n = axes.length;
  const pt = (i: number, frac: number) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return [cx + radius * frac * Math.cos(angle), cy + radius * frac * Math.sin(angle)] as const;
  };
  const polygon = (vals: RadarAxis[]) =>
    vals.map((a, i) => pt(i, valueOf(a) / 100).join(",")).join(" ");
  const prevByKey = new Map((previous ?? []).map((a) => [a.key, a]));
  const prevAxes = previous ? axes.map((a) => prevByKey.get(a.key) ?? { ...a, tScore: null, raw: null }) : null;

  return (
    <figure>
      <svg viewBox="0 0 360 295" className="mx-auto h-auto w-full max-w-[540px]" role="img" aria-label="نمودار راداری نیمرخ شاخص‌ها">
        {[25, 50, 75, 100].map((ring) => (
          <polygon key={ring} points={axes.map((_, i) => pt(i, ring / 100).join(",")).join(" ")} fill="none" stroke="#e2e8f0" strokeWidth="1" />
        ))}
        {axes.map((a, i) => {
          const [x, y] = pt(i, 1);
          const [lx, ly] = pt(i, 1.22);
          return (
            <g key={a.key}>
              <line x1={cx} y1={cy} x2={x} y2={y} stroke="#e2e8f0" strokeWidth="1" />
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="10" fontWeight="700" fill="#334155">
                {shortTitle(a.title)}
              </text>
            </g>
          );
        })}
        {prevAxes && (
          <polygon points={polygon(prevAxes)} fill="rgba(100,116,139,0.08)" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="5 3" />
        )}
        <polygon points={polygon(axes)} fill="rgba(37,99,235,0.16)" stroke="#2563eb" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
      <figcaption className="mt-1 text-center text-[11px] leading-5 text-slate-500">
        مقادیر نمودار: {useT ? "نمره T (مقیاس ۲۰ تا ۱۰۰)" : "درصد از حداکثر نمره خام (نمره استاندارد معتبر در دسترس نیست)"}
        {prevAxes ? " · خط‌چین خاکستری: اجرای قبلی" : ""}
      </figcaption>
    </figure>
  );
}

/** میله‌های افقی خام/حداکثر + درصد + T (در صورت وجود) */
export function HorizontalBars({ scores }: { scores: ConnersScaleScore[] }) {
  const rows = scores
    .map((s) => ({ ...s, pct: rawPercent(s.raw, s.maxRaw) }))
    .sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
  return (
    <ul className="space-y-2.5">
      {rows.map((s) => (
        <li key={s.key} className="text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-slate-700">{s.title}</span>
            <span className="text-slate-500">
              {s.raw !== null ? `${faNum(s.raw)} از ${faNum(s.maxRaw)} (${faNum(s.pct)}٪)` : "ناقص"}
              {s.tScore !== null && <span className="ms-1 rounded bg-brand-50 px-1.5 py-0.5 font-extrabold text-brand-700">T={faNum(s.tScore)}</span>}
            </span>
          </div>
          <div className="mt-1 h-4 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${s.title}: ${s.raw !== null ? `${s.raw} از ${s.maxRaw}` : "ناقص"}`}>
            <div
              className="h-full rounded-full"
              style={{ width: `${Math.max(0, Math.min(100, s.pct ?? 0))}%`, backgroundColor: scaleColor(s.key) }}
              title={`${s.title}: ${s.raw !== null ? `${s.raw}/${s.maxRaw}` : "ناقص"}${s.tScore !== null ? ` · T=${s.tScore}` : ""}`}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

const BAND_ZONE_COLORS: Record<string, string> = {
  LOW: "#94a3b8",
  AVERAGE: "#38bdf8",
  ABOVE_AVERAGE: "#f59e0b",
  ELEVATED: "#f97316",
  VERY_ELEVATED: "#e11d48",
};

/** نمودار مقایسه گروهی والد/معلم روی T؛ بدون T معتبر، هر فرم جداگانه با درصد خام */
export function CompareGroupedBars({
  rows,
  parentRawPct,
  teacherRawPct,
}: {
  rows: ConnersCompareRow[];
  parentRawPct: Record<string, number | null>;
  teacherRawPct: Record<string, number | null>;
}) {
  const hasT = rows.length > 0 && rows.every((r) => r.parentT !== null && r.teacherT !== null);
  if (!rows.length) return null;
  if (!hasT) {
    const renderSide = (label: string, getPct: (r: ConnersCompareRow) => number | null, color: string) => (
      <div className="rounded-2xl border border-slate-100 p-3">
        <h4 className="text-xs font-extrabold text-slate-700">{label} (درصد از حداکثر نمره خام)</h4>
        <ul className="mt-2 space-y-2">
          {rows.map((r) => {
            const pct = getPct(r);
            return (
              <li key={r.key} className="text-[11px]">
                <div className="flex justify-between gap-2">
                  <span className="font-bold text-slate-600">{r.title}</span>
                  <span className="text-slate-500">{pct !== null ? `${faNum(pct)}٪` : "—"}</span>
                </div>
                <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct ?? 0))}%`, backgroundColor: color }} />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    );
    return (
      <div>
        <div className="grid gap-3 sm:grid-cols-2">
          {renderSide("گزارش والد", (r) => parentRawPct[r.key] ?? null, "#2563eb")}
          {renderSide("گزارش معلم", (r) => teacherRawPct[r.key] ?? null, "#ea580c")}
        </div>
        <p className="mt-2 text-[11px] leading-6 text-slate-500">
          نمره استاندارد معتبر برای هر دو فرم موجود نیست؛ به همین دلیل مقایسه مستقیم انجام نمی‌شود و هر فرم جداگانه نمایش داده شده است.
        </p>
      </div>
    );
  }
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} className="text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-slate-700">{r.title}</span>
            <span className="text-slate-500">
              والد <b className="text-brand-700">T={faNum(r.parentT!)}</b> · معلم <b className="text-orange-600">T={faNum(r.teacherT!)}</b>
              {r.diffT !== null && <span className="ms-1 font-bold text-slate-600">(اختلاف {faNum(r.diffT)})</span>}
            </span>
          </div>
          <div className="mt-1 space-y-1">
            <div className="h-2.5 overflow-hidden rounded-full bg-slate-100" title={`والد: T=${r.parentT}`}>
              <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.max(0, Math.min(100, r.parentT!))}%` }} />
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-slate-100" title={`معلم: T=${r.teacherT}`}>
              <div className="h-full rounded-full bg-orange-500" style={{ width: `${Math.max(0, Math.min(100, r.teacherT!))}%` }} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** نمودار شیب تغییر از پایه تا آخرین اجرا */
export function SlopeChart({ rows }: { rows: ConnersSlopeRow[] }) {
  const usable = rows.filter((r) => r.baseline !== null && r.current !== null);
  if (!usable.length) return null;
  const values = usable.flatMap((r) => [r.baseline!, r.current!]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = Math.max(5, (max - min) * 0.2);
  const lo = min - pad;
  const hi = max + pad;
  const yFor = (v: number) => 130 - ((v - lo) / (hi - lo)) * 110;
  const x1 = 90;
  const x2 = 320;
  return (
    <figure>
      <svg viewBox="0 0 410 175" className="h-auto w-full" role="img" aria-label="نمودار شیب تغییر از پیش‌آزمون تا آخرین ارزیابی">
        <text x={x1} y={16} textAnchor="middle" fontSize="13" fontWeight="700" fill="#475569">پیش‌آزمون</text>
        <text x={x2} y={16} textAnchor="middle" fontSize="13" fontWeight="700" fill="#475569">آخرین ارزیابی</text>
        <line x1={x1} x2={x2} y1={150} y2={150} stroke="#e2e8f0" strokeWidth="1" />
        {usable.map((r) => {
          const color = scaleColor(r.key);
          return (
            <g key={r.key}>
              <line x1={x1} x2={x2} y1={yFor(r.baseline!)} y2={yFor(r.current!)} stroke={color} strokeWidth="2.5" />
              <circle cx={x1} cy={yFor(r.baseline!)} r="4.5" fill={color} stroke="#fff" strokeWidth="1.5" />
              <circle cx={x2} cy={yFor(r.current!)} r="4.5" fill={color} stroke="#fff" strokeWidth="1.5" />
              <text x={x1 - 8} y={yFor(r.baseline!) + 4} textAnchor="end" fontSize="12" fontWeight="700" fill={color}>{faNum(r.baseline!)}</text>
              <text x={x2 + 8} y={yFor(r.current!) + 4} fontSize="12" fontWeight="700" fill={color}>{faNum(r.current!)}</text>
              <text x={(x1 + x2) / 2} y={Math.min(yFor(r.baseline!), yFor(r.current!)) - 6} textAnchor="middle" fontSize="12" fill="#64748b">
                {shortTitle(r.title)}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="text-center text-[11px] text-slate-500">
        مقادیر نمودار بر اساس {usable[0]?.source === "T" ? "نمره T" : "نمره خام"} است.
      </figcaption>
    </figure>
  );
}

const DIST_COLORS = ["#34d399", "#facc15", "#fb923c", "#f43f5e"];

/** دونات توزیع فراوانی پاسخ‌ها (۰ تا ۳) */
export function ResponseDonut({ distribution }: { distribution: { value: number; count: number; pct: number }[] }) {
  const total = distribution.reduce((s, d) => s + d.count, 0);
  if (!total) return <p className="text-xs text-slate-500">داده‌ای برای توزیع پاسخ‌ها وجود ندارد.</p>;
  const r = 44;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center gap-4">
      <svg width="172" height="172" viewBox="0 0 120 120" role="img" aria-label="توزیع فراوانی پاسخ‌ها">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#e2e8f0" strokeWidth="16" />
        {distribution.map((d) => {
          const seg = (d.count / total) * c;
          const el = (
            <circle
              key={d.value}
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke={DIST_COLORS[d.value] ?? "#94a3b8"}
              strokeWidth="16"
              strokeDasharray={`${Math.max(0, seg - 2)} ${c - seg + 2}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 60 60)"
            />
          );
          offset += seg;
          return el;
        })}
        <text x="60" y="58" textAnchor="middle" fontSize="16" fontWeight="800" fill="#1e293b">{faNum(total)}</text>
        <text x="60" y="73" textAnchor="middle" fontSize="9" fill="#94a3b8">گویه</text>
      </svg>
      <ul className="space-y-1 text-xs">
        {distribution.map((d) => (
          <li key={d.value} className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-sm" style={{ backgroundColor: DIST_COLORS[d.value] }} aria-hidden="true" />
            <span className="font-bold text-slate-700">پاسخ {faNum(d.value)}:</span>
            <span className="text-slate-500">{faNum(d.count)} ({faNum(d.pct)}٪)</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** جایگاه آزمودنی روی توزیع استاندارد هنجار (فقط با هنجار معتبر ثبت‌شده) */
export function NormCurve({ tScore, groupLabel }: { tScore: number; groupLabel: string }) {
  const W = 340;
  const H = 120;
  const xFor = (t: number) => 24 + ((Math.max(20, Math.min(100, t)) - 20) / 80) * (W - 48);
  const yForPct = (pdf: number, maxPdf: number) => (pdf / maxPdf) * 88;
  const maxPdf = 0.3989;
  const path = Array.from({ length: 41 }, (_, i) => {
    const t = 20 + i * 2;
    const z = (t - 50) / 10;
    const pdf = Math.exp(-(z * z) / 2) / Math.sqrt(2 * Math.PI);
    // pdf نرمال استاندارد با انحراف ۱۰ واحدی T: مقیاس عمودی نسبی حفظ می‌شود
    return `${i === 0 ? "M" : "L"}${xFor(t).toFixed(1)},${(112 - yForPct(pdf, maxPdf)).toFixed(1)}`;
  }).join(" ");
  const markerX = xFor(tScore);
  const z = (tScore - 50) / 10;
  const markerPdf = Math.exp(-(z * z) / 2) / Math.sqrt(2 * Math.PI);
  const markerY = 112 - yForPct(markerPdf, maxPdf);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H + 28}`} className="h-auto w-full" role="img" aria-label="جایگاه آزمودنی در توزیع جمعیت مرجع">
        <path d={path} fill="rgba(37,99,235,0.14)" stroke="#2563eb" strokeWidth="2" />
        <line x1={xFor(50)} x2={xFor(50)} y1={18} y2={112} stroke="#94a3b8" strokeDasharray="4 3" strokeWidth="1" />
        <line x1={markerX} x2={markerX} y1={Math.max(8, markerY)} y2={112} stroke="#e11d48" strokeWidth="2" />
        <circle cx={markerX} cy={markerY} r="4.5" fill="#e11d48" stroke="#fff" strokeWidth="1.5" />
        <text x={xFor(20)} y={H + 14} fontSize="9" fill="#64748b">T=۲۰</text>
        <text x={xFor(50)} y={H + 14} textAnchor="middle" fontSize="9" fill="#64748b">میانگین T=۵۰</text>
        <text x={xFor(100) - 22} y={H + 14} fontSize="9" fill="#64748b">T=۱۰۰</text>
      </svg>
      <figcaption className="text-center text-[11px] leading-5 text-slate-500">
        جایگاه آزمودنی (T={faNum(tScore)}) روی توزیع استاندارد گروه مرجع: {groupLabel}
      </figcaption>
    </figure>
  );
}

export { BAND_ZONE_COLORS };
