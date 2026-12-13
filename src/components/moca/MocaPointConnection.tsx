"use client";

import { useRef, useState } from "react";
import { toPersianDigits } from "@/lib/scoring";
import type { MocaStimulusPoint } from "@/lib/moca/assets";

export type MocaPointTap = {
  pointId: string;
  /** مختصات نسبی ضربه نسبت به کانتینر (۰ تا ۱). */
  x: number;
  y: number;
  tMs: number;
};

export type MocaPointConnectionResult = {
  /** اندیس نقاط به ترتیب انتخاب */
  order: number[];
  /** شناسه‌ی نقاط به ترتیب انتخاب */
  pointIds: string[];
  taps: MocaPointTap[];
  /** انتخاب‌های اشتباه (اصلاح ضمنی) */
  corrections: number;
  /** سازگاری قبلی: همان corrections */
  mistakes: number;
  connectionSequence: number[];
  completed: boolean;
};

/**
 * اتصال تعاملی نقاط (مشابه تکلیف اتصال نقطه‌ها) با مختصات نسبی دارایی.
 * نقطه‌ی بعدی هرگز برجسته نمی‌شود و انتخاب اشتباه مانع ادامه نیست (مگر پروتکل
 * نسخه خلافش را بگوید)؛ همه‌ی انتخاب‌ها با مختصات و زمان ثبت می‌شوند.
 */
export default function MocaPointConnection({
  points,
  onComplete,
  disabled = false,
}: {
  points: MocaStimulusPoint[];
  onComplete?: (result: MocaPointConnectionResult) => void;
  disabled?: boolean;
}) {
  const [nextIndex, setNextIndex] = useState(0);
  const [wrongIndex, setWrongIndex] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const startedAtRef = useRef<number | null>(null);
  const mistakesRef = useRef(0);
  const sequenceRef = useRef<number[]>([]);
  const tapsRef = useRef<MocaPointTap[]>([]);
  const done = nextIndex >= points.length;

  const reset = () => {
    setNextIndex(0);
    setWrongIndex(null);
    mistakesRef.current = 0;
    sequenceRef.current = [];
    tapsRef.current = [];
    startedAtRef.current = null;
  };

  const choose = (index: number, clientX: number, clientY: number) => {
    if (disabled || done) return;
    if (startedAtRef.current === null) startedAtRef.current = performance.now();
    const rect = containerRef.current?.getBoundingClientRect();
    const tap: MocaPointTap = {
      pointId: points[index].label,
      x: rect && rect.width > 0 ? Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) : points[index].x,
      y: rect && rect.height > 0 ? Math.min(1, Math.max(0, (clientY - rect.top) / rect.height)) : points[index].y,
      tMs: Math.round(performance.now() - startedAtRef.current),
    };
    tapsRef.current = [...tapsRef.current, tap];

    if (index === nextIndex) {
      sequenceRef.current = [...sequenceRef.current, index];
      const next = nextIndex + 1;
      setNextIndex(next);
      setWrongIndex(null);
      if (next >= points.length) {
        onComplete?.({
          order: sequenceRef.current,
          pointIds: sequenceRef.current.map((i) => points[i].label),
          taps: tapsRef.current,
          corrections: mistakesRef.current,
          mistakes: mistakesRef.current,
          connectionSequence: sequenceRef.current,
          completed: true,
        });
      }
    } else {
      mistakesRef.current += 1;
      setWrongIndex(index);
      window.setTimeout(() => setWrongIndex(null), 600);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-base text-slate-600">
        {done ? "همه‌ی نقاط وصل شدند." : `نقطه‌ی بعدی: ${toPersianDigits(nextIndex + 1)} از ${toPersianDigits(points.length)}`}
      </p>
      <div
        ref={containerRef}
        className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border-2 border-slate-300 bg-white"
        dir="ltr"
      >
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 75" preserveAspectRatio="none" aria-hidden>
          {sequenceRef.current.length > 1 &&
            sequenceRef.current.slice(1).map((pointIndex, i) => {
              const from = points[sequenceRef.current[i]];
              const to = points[pointIndex];
              if (!from || !to) return null;
              return (
                <line
                  key={pointIndex}
                  x1={from.x * 100}
                  y1={from.y * 75}
                  x2={to.x * 100}
                  y2={to.y * 75}
                  stroke="#2563eb"
                  strokeWidth="1.2"
                />
              );
            })}
        </svg>
        {points.map((point, index) => {
          const connected = index < nextIndex;
          return (
            <button
              key={`${point.label}-${index}`}
              type="button"
              disabled={disabled || done}
              aria-label={`نقطه ${toPersianDigits(index + 1)}`}
              onPointerDown={(event) => choose(index, event.clientX, event.clientY)}
              style={{ left: `${point.x * 100}%`, top: `${point.y * 75}%` }}
              className={`absolute flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[3px] text-lg font-extrabold transition ${
                wrongIndex === index
                  ? "border-rose-500 bg-rose-100 text-rose-700"
                  : connected
                    ? "border-emerald-600 bg-emerald-500 text-white"
                    : "border-slate-400 bg-white text-slate-600"
              }`}
            >
              {toPersianDigits(index + 1)}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={reset}
          disabled={disabled}
          className="min-h-12 rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-700 disabled:opacity-40"
        >
          از اول
        </button>
        {wrongIndex !== null && <span className="text-sm text-slate-500">نقطه‌ی بعدی را انتخاب کنید.</span>}
      </div>
    </div>
  );
}
