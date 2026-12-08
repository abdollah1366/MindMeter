"use client";

import { useId, useState } from "react";
import { asRangePercent, comparableScale, type TrendScale } from "@/lib/result-trends";

type Session = { id: string; date: string; time: number; scales: TrendScale[] };
export type TrendGroup = { slug: string; title: string; sessions: Session[] };

const number = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 });
const colors = ["#0f766e", "#4338ca", "#be123c", "#92400e", "#0369a1"];
const ticks = [0, 25, 50, 75, 100];

export default function ResultTrends({ groups }: { groups: TrendGroup[] }) {
  const [slug, setSlug] = useState(groups[0]?.slug);
  const group = groups.find((item) => item.slug === slug) ?? groups[0];

  return (
    <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-extrabold">روند نتایج و مقایسهٔ زیرمقیاس‌ها</h2>
      {group ? (
        <>
          <label className="mt-3 block text-sm">
            آزمون
            <select value={group.slug} onChange={(event) => setSlug(event.target.value)} className="ms-2 max-w-full rounded-xl border border-slate-200 p-2">
              {groups.map((item) => <option key={item.slug} value={item.slug}>{item.title}</option>)}
            </select>
          </label>
          <TrendComparison key={group.slug} sessions={group.sessions} />
        </>
      ) : <p className="mt-2 text-sm text-slate-500">هنوز نتیجهٔ قابل نمایش برای مقایسه ثبت نشده است.</p>}
    </section>
  );
}

function TrendComparison({ sessions }: { sessions: Session[] }) {
  const titleId = useId();
  const latest = sessions[sessions.length - 1];
  const [baselineId, setBaselineId] = useState(sessions[sessions.length - 2]?.id ?? latest.id);
  const [targetId, setTargetId] = useState(latest.id);
  const [keys, setKeys] = useState(latest.scales.slice(0, 3).map((scale) => scale.key));
  const baseline = sessions.find((session) => session.id === baselineId) ?? latest;
  const target = sessions.find((session) => session.id === targetId) ?? latest;
  const timeSpan = latest.time - sessions[0].time;
  const x = (session: Session, index: number) => 55 + 505 * (timeSpan
    ? (session.time - sessions[0].time) / timeSpan
    : index / Math.max(1, sessions.length - 1));
  const y = (scale: TrendScale) => 164 - 1.48 * asRangePercent(scale);
  const selected = keys.flatMap((key, index) => {
    const scale = latest.scales.find((item) => item.key === key);
    return scale ? [{ scale, color: colors[index] }] : [];
  });

  return (
    <>
      {sessions.length < 2 && <p className="mt-3 text-sm text-slate-500">برای دیدن تغییر در طول زمان دست‌کم دو نتیجه لازم است.</p>}
      <fieldset className="mt-4 flex flex-wrap gap-3 text-sm">
        <legend className="mb-2 font-bold">مقیاس‌های نمودار (حداکثر ۵)</legend>
        {latest.scales.map((scale) => (
          <label className="flex items-center gap-1.5" key={scale.key}>
            <input type="checkbox" checked={keys.includes(scale.key)} disabled={keys.length >= colors.length && !keys.includes(scale.key)}
              onChange={(event) => setKeys(event.target.checked ? [...keys, scale.key] : keys.filter((key) => key !== scale.key))} />
            <span style={{ color: selected.find((item) => item.scale.key === scale.key)?.color }}>{scale.title}</span>
          </label>
        ))}
      </fieldset>
      <p className="mt-3 text-xs leading-6 text-slate-600">
        محور عمودی درصدِ بازهٔ ممکن هر مقیاس را نشان می‌دهد. خط برای اجراهایی با مقیاس غایب یا بازهٔ متفاوت قطع می‌شود.
      </p>
      <svg viewBox="0 0 585 185" className="mx-auto mt-3 w-full max-w-3xl" direction="ltr" role="img" aria-labelledby={titleId}>
        <title id={titleId}>روند زمانی نمرهٔ زیرمقیاس‌های انتخاب‌شده</title>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1="55" x2="560" y1={164 - 1.48 * tick} y2={164 - 1.48 * tick} stroke="#cbd5e1" />
            <text x="49" y={168 - 1.48 * tick} textAnchor="end" fontSize="12" fill="#334155">{number.format(tick)}٪</text>
          </g>
        ))}
        {selected.map(({ scale: reference, color }) => {
          const points = sessions.map((session, index) => {
            const scale = comparableScale(session.scales, reference);
            return scale && { x: x(session, index), y: y(scale), score: scale.score, date: session.date, id: session.id };
          });
          return (
            <g key={reference.key}>
              {points.map((point, index) => {
                if (!point) return null;
                const prev = points[index - 1];
                return (
                  <g key={point.id}>
                    {prev && <line x1={prev.x} y1={prev.y} x2={point.x} y2={point.y} stroke={color} strokeWidth="2" />}
                    <circle cx={point.x} cy={point.y} r="4" fill={color}>
                      <title>{point.date} · {reference.title} · {number.format(point.score)}</title>
                    </circle>
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
      <div className="mx-auto flex max-w-3xl justify-between text-xs text-slate-600" dir="ltr">
        <span>{sessions[0].date}</span>{sessions.length > 1 && <span>{latest.date}</span>}
      </div>
      <div className="mt-5 flex flex-wrap gap-3 text-sm">
        {([
          ["اجرای مبنا", baseline.id, setBaselineId],
          ["اجرای مقایسه", target.id, setTargetId],
        ] as const).map(([label, id, update]) => (
          <label key={label}>
            {label}
            <select value={id} onChange={(event) => update(event.target.value)} className="ms-2 rounded-xl border border-slate-200 p-2">
              {sessions.map((session, index) => (
                <option key={session.id} value={session.id}>{number.format(index + 1)} · {session.date}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-start text-sm">
          <caption className="sr-only">مقایسهٔ نمرهٔ ثبت‌شده بین دو اجرا</caption>
          <thead className="bg-slate-50 text-slate-600">
            <tr>{["مقیاس", "نمرهٔ مبنا", "نمرهٔ مقایسه", "تغییر نمره"].map((label) => <th key={label} scope="col" className="p-2 text-start">{label}</th>)}</tr>
          </thead>
          <tbody>
            {[...new Map([...baseline.scales, ...target.scales].map((scale) => [scale.key, scale]))].map(([key, reference]) => {
              const first = baseline.scales.find((scale) => scale.key === key);
              const second = target.scales.find((scale) => scale.key === key);
              const matched = first && second && first.min === second.min && first.max === second.max;
              return (
                <tr key={key} className="border-t border-slate-100">
                  <th scope="row" className="p-2 text-start font-medium">{reference.title}</th>
                  <td className="p-2">{first ? number.format(first.score) : "—"}</td>
                  <td className="p-2">{second ? number.format(second.score) : "—"}</td>
                  <td className="p-2">{matched ? number.format(second.score - first.score) : "قابل مقایسه نیست"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
