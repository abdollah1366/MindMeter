"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MocaStroke } from "@/lib/moca/drawing";

/**
 * بازپخش توالی نقاشی MoCA (فاز ۴): ضربه‌ها با زمان نسبی‌شان روی بوم
 * دوباره کشیده می‌شوند تا متخصص ترتیب و مکث‌ها را ببیند.
 */
export default function MocaDrawingReplay({
  strokes,
  title,
}: {
  strokes: readonly MocaStroke[];
  title?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);

  const duration = strokes.reduce((max, stroke) => {
    const last = stroke.points[stroke.points.length - 1];
    return last ? Math.max(max, last.t) : max;
  }, 0);

  const drawUpTo = useCallback(
    (upTo: number | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const stroke of strokes) {
        ctx.globalCompositeOperation = stroke.kind === "erase" ? "destination-out" : "source-over";
        ctx.strokeStyle = "#111827";
        ctx.lineWidth = stroke.kind === "erase" ? 20 : 5;
        ctx.beginPath();
        let started = false;
        for (const point of stroke.points) {
          if (upTo !== null && point.t > upTo) break;
          const x = point.x * width;
          const y = point.y * height;
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
    },
    [strokes],
  );

  useEffect(() => {
    drawUpTo(null);
    return () => cancelAnimationFrame(rafRef.current);
  }, [drawUpTo]);

  const play = () => {
    cancelAnimationFrame(rafRef.current);
    setPlaying(true);
    const start = performance.now();
    const tick = () => {
      const elapsed = performance.now() - start;
      setElapsedMs(Math.round(elapsed));
      drawUpTo(elapsed);
      if (elapsed < duration) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setPlaying(false);
        drawUpTo(null);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const stop = () => {
    cancelAnimationFrame(rafRef.current);
    setPlaying(false);
    setElapsedMs(null);
    drawUpTo(null);
  };

  if (!strokes.length) return null;

  return (
    <div className="space-y-2">
      {title && <p className="text-base font-bold text-slate-800">{title}</p>}
      <canvas
        ref={canvasRef}
        width={800}
        height={600}
        role="img"
        aria-label={title ?? "بازپخش نقاشی"}
        className="h-auto w-full rounded-2xl border border-slate-200 bg-white"
      />
      <div className="flex items-center gap-2">
        {playing ? (
          <button type="button" onClick={stop} className="min-h-12 rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-700">
            توقف
          </button>
        ) : (
          <button type="button" onClick={play} className="min-h-12 rounded-xl bg-slate-800 px-4 text-base font-bold text-white hover:bg-slate-900">
            پخش دوباره‌ی نقاشی
          </button>
        )}
        {elapsedMs !== null && <span className="text-sm text-slate-500">زمان بازپخش: {elapsedMs} از {duration} میلی‌ثانیه</span>}
      </div>
    </div>
  );
}
