"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  normalizeDrawingPoint,
  type MocaDrawingCapture,
  type MocaStroke,
} from "@/lib/moca/drawing";

type Tool = "draw" | "erase";

/**
 * بوم نقاشی دیجیتال MoCA با Pointer Events.
 * - ضربه‌ها با مختصات نرمال‌شده، زمان نسبی و فشار (در صورت پشتیبانی) ثبت می‌شوند.
 * - هر برداشتن قلم (pointerup) پایان یک ضربه است؛ پاک‌کن ضربه‌ی erase جدا ثبت می‌شود.
 * - «ثبت نقاشی» تصویر PNG نهایی را روی زمینه‌ی سفید می‌سازد و همراه ضربه‌ها برمی‌گرداند.
 */
export default function MocaDrawingCanvas({
  title,
  instruction,
  allowErase = false,
  allowUndo = false,
  allowClear = true,
  onCapture,
  onStrokesChange,
  heightClass = "h-72",
  disabled = false,
}: {
  title?: string;
  instruction?: string;
  allowErase?: boolean;
  allowUndo?: boolean;
  /** پاک‌کردن همه فقط وقتی مجاز است که پروتکل نسخه اجازه دهد (پیش‌فرض مجاز). */
  allowClear?: boolean;
  onCapture?: (capture: MocaDrawingCapture) => void;
  onStrokesChange?: (strokes: MocaStroke[]) => void;
  heightClass?: string;
  disabled?: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokesRef = useRef<MocaStroke[]>([]);
  const historyRef = useRef<MocaStroke[][]>([]);
  const activeRef = useRef<MocaStroke | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const [, setHistoryVersion] = useState(0);
  const [tool, setTool] = useState<Tool>("draw");
  const [hasInk, setHasInk] = useState(false);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const stroke of strokesRef.current) {
      ctx.globalCompositeOperation = stroke.kind === "erase" ? "destination-out" : "source-over";
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = (stroke.kind === "erase" ? 14 : 3.5) * dpr;
      ctx.beginPath();
      stroke.points.forEach((point, index) => {
        const x = point.x * width;
        const y = point.y * height;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      if (stroke.points.length === 1) {
        const p = stroke.points[0];
        ctx.moveTo(p.x * width, p.y * height);
        ctx.lineTo(p.x * width + 0.1, p.y * height + 0.1);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
  }, []);

  useEffect(() => {
    redraw();
    const wrap = wrapRef.current;
    if (!wrap) return;
    const observer = new ResizeObserver(() => redraw());
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [redraw]);

  const pushHistory = useCallback(() => {
    historyRef.current.push(strokesRef.current.map((s) => ({ ...s, points: [...s.points] })));
    if (historyRef.current.length > 30) historyRef.current.shift();
    setHistoryVersion((value) => value + 1);
  }, []);

  const undo = () => {
    const previous = historyRef.current.pop();
    if (!previous) return;
    strokesRef.current = previous;
    activeRef.current = null;
    setHasInk(previous.some((s) => s.kind === "draw" && s.points.length > 0));
    setHistoryVersion((value) => value + 1);
    redraw();
    onStrokesChange?.(strokesRef.current);
  };

  const clear = () => {
    if (!strokesRef.current.length) return;
    pushHistory();
    strokesRef.current = [];
    activeRef.current = null;
    setHasInk(false);
    redraw();
    onStrokesChange?.(strokesRef.current);
  };

  const toPoint = (event: React.PointerEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (startedAtRef.current === null) startedAtRef.current = performance.now();
    return normalizeDrawingPoint(
      event.clientX,
      event.clientY,
      rect,
      performance.now() - startedAtRef.current,
      typeof event.pressure === "number" ? event.pressure : 0.5,
    );
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    event.preventDefault();
    try {
      canvasRef.current?.setPointerCapture(event.pointerId);
    } catch {
      // برخی محیط‌ها (پنجره‌ی لمسی مجازی) گرفتن اشاره‌گر را رد می‌کنند؛ ترسیم بدون آن ادامه می‌یابد.
    }
    pushHistory();
    const point = toPoint(event);
    if (!point) return;
    activeRef.current = { kind: tool, points: [point] };
    redraw();
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const stroke = activeRef.current;
    if (!stroke || disabled) return;
    const point = toPoint(event);
    if (!point) return;
    stroke.points.push(point);
    if (stroke.kind === "draw") setHasInk(true);
    redraw();
  };

  const endStroke = () => {
    const stroke = activeRef.current;
    if (!stroke) return;
    activeRef.current = null;
    if (stroke.points.length) {
      strokesRef.current = [...strokesRef.current, stroke];
      if (stroke.kind === "draw") setHasInk(true);
      onStrokesChange?.(strokesRef.current);
    }
    redraw();
  };

  const capture = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    endStroke();
    const snapshot = document.createElement("canvas");
    snapshot.width = canvas.width;
    snapshot.height = canvas.height;
    const ctx = snapshot.getContext("2d");
    let imagePngDataUrl: string | null = null;
    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, snapshot.width, snapshot.height);
      ctx.drawImage(canvas, 0, 0);
      imagePngDataUrl = snapshot.toDataURL("image/png");
    }
    onCapture?.({
      strokes: strokesRef.current.map((s) => ({ kind: s.kind, points: s.points.map((p) => ({ ...p })) })),
      widthPx: canvas.width,
      heightPx: canvas.height,
      durationMs: startedAtRef.current === null ? 0 : Math.round(performance.now() - startedAtRef.current),
      imagePngDataUrl,
    });
  };

  return (
    <div className="space-y-3">
      {title && <p className="text-lg font-extrabold text-slate-800">{title}</p>}
      {instruction && <p className="text-base leading-7 text-slate-600">{instruction}</p>}
      <div
        ref={wrapRef}
        className={`relative w-full overflow-hidden rounded-2xl border-2 border-slate-300 bg-white ${heightClass}`}
      >
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={title ?? "محل نقاشی"}
          className="absolute inset-0 h-full w-full touch-none select-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endStroke}
          onPointerCancel={endStroke}
          onContextMenu={(event) => event.preventDefault()}
        />
        {!hasInk && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center p-4 text-center text-base text-slate-400">
            اینجا نقاشی کنید
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {allowErase && (
          <button
            type="button"
            onClick={() => setTool((value) => (value === "draw" ? "erase" : "draw"))}
            aria-pressed={tool === "erase"}
            className={`min-h-12 rounded-xl px-4 text-base font-bold ${tool === "erase" ? "bg-rose-600 text-white" : "border border-slate-300 bg-white text-slate-700"}`}
          >
            {tool === "erase" ? "پاک‌کن فعال است" : "پاک‌کن"}
          </button>
        )}
        {allowUndo && (
          <button
            type="button"
            onClick={undo}
            disabled={!historyRef.current.length}
            className="min-h-12 rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-700 disabled:opacity-40"
          >
            برگشت یک حرکت
          </button>
        )}
        {allowClear && (
          <button
            type="button"
            onClick={clear}
            disabled={!hasInk}
            className="min-h-12 rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-700 disabled:opacity-40"
          >
            پاک کردن همه
          </button>
        )}
        <button
          type="button"
          onClick={capture}
          disabled={disabled || !hasInk}
          className="min-h-12 rounded-xl bg-brand-600 px-5 text-base font-bold text-white hover:bg-brand-700 disabled:opacity-40"
        >
          ثبت نقاشی
        </button>
      </div>
    </div>
  );
}
