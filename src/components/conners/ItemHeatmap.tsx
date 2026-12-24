"use client";

import { useState } from "react";
import { faNum } from "@/lib/conners/ui";

export type HeatmapItem = {
  itemId: number;
  text: string;
  answerLabel: string;
  score: number;
  scaleTitle: string;
};

const CELL_BG = ["bg-emerald-100 text-emerald-900", "bg-yellow-200 text-yellow-900", "bg-orange-300 text-orange-950", "bg-rose-400 text-white"];

function scoreBg(score: number): string {
  return CELL_BG[Math.max(0, Math.min(3, score))] ?? CELL_BG[0];
}

/** نقشه حرارتی پاسخ گویه‌ها (یک اجرا) با جزئیات کلیکی */
export function ItemHeatmap({
  items,
  previous,
}: {
  items: HeatmapItem[];
  previous?: Record<string, { answerLabel: string; score: number }> | null;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(items.find((i) => i.score >= 2)?.itemId ?? items[0]?.itemId ?? null);
  const selected = items.find((i) => i.itemId === selectedId) ?? null;
  const prev = selected
    ? previous?.[String(selected.itemId)] ?? previous?.[`q${selected.itemId}`]
    : undefined;

  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="نقشه حرارتی پاسخ گویه‌ها">
        {items.map((item) => (
          <button
            key={item.itemId}
            type="button"
            onClick={() => setSelectedId(item.itemId)}
            aria-pressed={selectedId === item.itemId}
            title={`گویه ${item.itemId} — امتیاز ${item.score}`}
            className={`flex h-11 w-11 flex-col items-center justify-center rounded-lg text-[11px] font-extrabold leading-4 transition hover:ring-2 hover:ring-brand-400 ${scoreBg(item.score)} ${
              selectedId === item.itemId ? "ring-2 ring-slate-800" : ""
            }`}
          >
            <span>{faNum(item.itemId)}</span>
            <span className="text-[10px] opacity-80">{faNum(item.score)}</span>
          </button>
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500" aria-label="راهنمای رنگ‌ها">
        <li><span className="inline-block h-3 w-3 rounded-sm bg-emerald-100 ring-1 ring-emerald-200" /> ۰</li>
        <li><span className="inline-block h-3 w-3 rounded-sm bg-yellow-200 ring-1 ring-yellow-300" /> ۱</li>
        <li><span className="inline-block h-3 w-3 rounded-sm bg-orange-300 ring-1 ring-orange-300" /> ۲</li>
        <li><span className="inline-block h-3 w-3 rounded-sm bg-rose-400 ring-1 ring-rose-400" /> ۳</li>
      </ul>
      {selected && (
        <div className="mt-3 rounded-2xl border border-slate-100 bg-surface p-4 text-xs leading-7 text-slate-700" role="status">
          <p className="font-extrabold text-slate-900">گویهٔ {faNum(selected.itemId)} — {selected.scaleTitle}</p>
          <p className="mt-1 whitespace-pre-wrap break-words">{selected.text}</p>
          <p className="mt-1">
            پاسخ این اجرا: <b>{selected.answerLabel}</b> (امتیاز {faNum(selected.score)})
            {prev ? (
              <>
                {" · "}پاسخ قبلی: <b>{prev.answerLabel}</b> (امتیاز {faNum(prev.score)})
                {prev.score !== selected.score && (
                  <span className="font-bold text-brand-700">
                    {" · "}تغییر: {selected.score > prev.score ? "افزایش" : "کاهش"} {faNum(Math.abs(selected.score - prev.score))}
                  </span>
                )}
              </>
            ) : (
              " · اجرای قبلی برای مقایسه وجود ندارد."
            )}
          </p>
        </div>
      )}
    </div>
  );
}

export type LongitudinalHeatmapSession = {
  resultId: string;
  label: string;
  dateISO: string;
  answers: Record<string, number>;
};

/** نقشه حرارتی طولی: محور افقی جلسه‌ها، محور عمودی شماره گویه‌ها */
export function LongitudinalHeatmap({
  sessions,
  items,
}: {
  sessions: LongitudinalHeatmapSession[];
  items: { itemId: number; scaleTitle: string }[];
}) {
  if (sessions.length < 2) return null;
  return (
    <div className="overflow-x-auto">
      <table className="min-w-[560px] border-separate border-spacing-1 text-[11px]">
        <thead>
          <tr>
            <th className="p-1 text-start font-bold text-slate-500">گویه</th>
            {sessions.map((s) => (
              <th key={s.resultId} className="max-w-28 truncate p-1 text-start font-bold text-slate-600" title={`${s.label} — ${s.dateISO.slice(0, 10)}`}>
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.itemId}>
              <th className="whitespace-nowrap p-1 text-start font-bold text-slate-600">
                {faNum(item.itemId)} <span className="font-normal text-slate-400">({item.scaleTitle})</span>
              </th>
              {sessions.map((s) => {
                const score = s.answers[String(item.itemId)] ?? s.answers[`q${item.itemId}`];
                return (
                  <td key={s.resultId} className="p-0.5">
                    <div
                      title={`گویه ${item.itemId} — ${s.label}: امتیاز ${score ?? "—"}`}
                      className={`flex h-8 min-w-9 items-center justify-center rounded-md text-[11px] font-extrabold ${typeof score === "number" ? scoreBg(score) : "bg-slate-100 text-slate-400"}`}
                    >
                      {typeof score === "number" ? faNum(score) : "—"}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
