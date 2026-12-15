"use client";

import { useMemo, useRef, useState } from "react";
import {
  TRAIL_CORRECT_SEQUENCE,
  TRAIL_NODES,
  TRAIL_GEOMETRY_SOURCE,
} from "@/lib/moca/trail-geometry";

export type TrailMakingResult = {
  sequence: string[];
  /** مُهر زمانی هر انتخاب درست (ms از شروع) */
  selectionTimesMs: number[];
  incorrectConnections: number;
  corrections: number;
  completionMs: number;
  /** مجموع طول مسیرهای ثبت‌شده (مختصات نرمال‌شده) */
  pathLength: number;
  /** نقاط مسیر آزاد هنگام کشیدن بین گره‌ها (نرمال‌شده) */
  pathPoints: { x: number; y: number }[];
  pointerTypes: string[];
  geometryVersion: string;
};

const W = 1000;
const H = Math.round((1000 * 132.7) / 138.6); // preserve source aspect

/**
 * تکلیف Trail Making تعاملی (فاز ۱۲) — هندسه از فرم مرجع ۷٫۱ استخراج شده است.
 * بدون رنگ‌بندی پاسخ، سرنخ یا اصلاح خودکار: گره‌ها خنثی‌اند، اتصال درست فقط
 * با کامل‌شدن توالی پذیرفته می‌شود و ضربه‌ی اشتباه فقط شمارش می‌شود.
 * مسیر کشیده‌شده‌ی واقعی کاربر (نه خط راست تحمیلی) ثبت و نمایش داده می‌شود.
 */
export default function MocaTrailMaking({
  onComplete,
}: {
  onComplete: (result: TrailMakingResult) => void;
}) {
  const [accepted, setAccepted] = useState<string[]>([]);
  const [incorrect, setIncorrect] = useState(0);
  const [path, setPath] = useState<{ x: number; y: number }[]>([]);
  const startedAtRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const pointerTypesRef = useRef<string[]>([]);
  const correctionsRef = useRef(0);
  const selectionTimesRef = useRef<number[]>([]);

  const points = useMemo(
    () => TRAIL_NODES.map((n) => ({ ...n, px: n.x * W, py: n.y * H })),
    [],
  );
  const byId = useMemo(() => new Map(points.map((p) => [p.id, p])), [points]);
  const expectedNext = TRAIL_CORRECT_SEQUENCE[accepted.length];

  const toLocal = (e: React.PointerEvent) => {
    const svg = (e.currentTarget as Element).closest("svg");
    const rect = svg?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const trySelect = (nodeId: string, pointerType: string) => {
    if (startedAtRef.current === null) startedAtRef.current = performance.now();
    if (!pointerTypesRef.current.includes(pointerType)) pointerTypesRef.current.push(pointerType);
    if (nodeId !== expectedNext) {
      setIncorrect((v) => v + 1);
      return;
    }
    const node = byId.get(nodeId);
    if (node) setPath((prev) => [...prev, { x: node.px, y: node.py }]);
    selectionTimesRef.current.push(Math.round(performance.now() - (startedAtRef.current ?? performance.now())));
    const next = [...accepted, nodeId];
    setAccepted(next);
    if (next.length === TRAIL_CORRECT_SEQUENCE.length) {
      const completionMs = Math.round(performance.now() - (startedAtRef.current ?? performance.now()));
      const finalPath = node ? [...path, { x: node.px, y: node.py }] : path;
      onComplete({
        sequence: next,
        selectionTimesMs: [...selectionTimesRef.current],
        incorrectConnections: incorrect,
        corrections: correctionsRef.current,
        completionMs,
        pathLength: pathLengthOf(finalPath),
        pathPoints: finalPath.map((p) => ({ x: Math.round((p.x / W) * 10000) / 10000, y: Math.round((p.y / H) * 10000) / 10000 })),
        pointerTypes: pointerTypesRef.current,
        geometryVersion: TRAIL_GEOMETRY_SOURCE.geometryVersion,
      });
    }
  };

  const pathLengthOf = (pts: { x: number; y: number }[]) => {
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) / W;
    }
    return Math.round(total * 1000) / 1000;
  };

  const onPointerDown = (e: React.PointerEvent, nodeId: string) => {
    draggingRef.current = true;
    lastPointRef.current = toLocal(e);
    trySelect(nodeId, e.pointerType || "mouse");
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    const p = toLocal(e);
    const last = lastPointRef.current;
    if (last && Math.hypot(p.x - last.x, p.y - last.y) > 6) {
      lastPointRef.current = p;
      setPath((prev) => [...prev, p]);
    }
  };
  const onPointerUp = () => {
    draggingRef.current = false;
  };

  const undo = () => {
    if (!accepted.length) return;
    correctionsRef.current += 1;
    selectionTimesRef.current.pop();
    setAccepted((prev) => prev.slice(0, -1));
  };

  const pathD = path.length
    ? path.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")
    : "";

  return (
    <div className="space-y-3">
      <p className="text-base leading-8 text-slate-700">
        از نقطه‌ی شروع، به‌ترتیب شماره و حرف را یکی‌یکی به هم وصل کنید: ۱، آ، ۲، ب، ۳، پ، ۴، ت، ۵، ث.
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-none rounded-2xl border border-slate-200 bg-white"
        role="img"
        aria-label="تکلیف اتصال نقاط"
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        {/* demonstration links are NOT drawn: no hints during scored presentation */}
        {pathD && <path d={pathD} fill="none" stroke="#2563eb" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />}
        {points.map((node) => {
          const isAccepted = accepted.includes(node.id);
          const touchRadius = Math.max(node.r * W, 34);
          return (
            <g key={node.id}>
              <circle
                cx={node.px}
                cy={node.py}
                r={touchRadius}
                fill="transparent"
                style={{ cursor: "pointer" }}
                onPointerDown={(e) => onPointerDown(e, node.id)}
              />
              <circle
                cx={node.px}
                cy={node.py}
                r={node.r * W}
                fill={isAccepted ? "#2563eb" : "#ffffff"}
                stroke="#111827"
                strokeWidth="4"
                pointerEvents="none"
              />
              <text
                x={node.px}
                y={node.py}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={Math.max(26, node.r * W * 1.1)}
                fontWeight="700"
                fill={isAccepted ? "#ffffff" : "#111827"}
                pointerEvents="none"
              >
                {node.labelFa}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={undo}
          disabled={!accepted.length}
          className="min-h-12 rounded-xl border border-slate-300 bg-white px-4 font-bold text-slate-700 disabled:opacity-40"
        >
          برگشت یک گام
        </button>
        <span className="text-sm text-slate-500">
          گره‌های وصل‌شده: {accepted.length} از {TRAIL_CORRECT_SEQUENCE.length}
          {incorrect > 0 ? ` ـ اتصال نادرست: ${incorrect}` : ""}
        </span>
      </div>
    </div>
  );
}
