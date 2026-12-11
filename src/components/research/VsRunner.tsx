"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { VsConfig } from "@/lib/research-types";
import type { VsPlan } from "@/lib/research-plan";
import { toPersianDigits } from "@/lib/scoring";
import { makeEventId, useRunSync } from "./use-run-sync";

type Phase = "intro" | "practice" | "practice-end" | "formal" | "break" | "done";
type Feedback = { position: number; kind: "found" | "empty"; target?: number };

function round(value: number) {
  return Math.round(value * 10) / 10;
}

export default function VsRunner({
  runId,
  config,
  plan,
  nextHref,
}: {
  runId: string;
  config: VsConfig;
  plan: VsPlan;
  nextHref: string;
}) {
  const router = useRouter();
  const sync = useRunSync(runId);
  const [phase, setPhase] = useState<Phase>("intro");
  const [mode, setMode] = useState<"practice" | "formal">("practice");
  const [blockIndex, setBlockIndex] = useState(0);
  const [roundIndex, setRoundIndex] = useState(0);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [completion, setCompletion] = useState<{ state: "saving" | "ok" | "error"; message: string } | null>(null);
  const runStartRef = useRef(0);
  const roundStartRef = useRef(0);
  const sequenceRef = useRef(1);
  const clickedRef = useRef<Set<number>>(new Set());
  const rewardedRef = useRef<Set<number>>(new Set());
  const blurRef = useRef(false);

  const practiceBlock = plan.practice[0] ?? null;
  const block = mode === "practice" ? practiceBlock : plan.blocks[blockIndex];
  const currentRound = block?.rounds[roundIndex];

  const startPhase = useCallback(
    (nextMode: "practice" | "formal", nextBlock = 0) => {
      setMode(nextMode);
      setBlockIndex(nextBlock);
      setRoundIndex(0);
      setFeedback(null);
      setBusy(false);
      clickedRef.current = new Set();
      rewardedRef.current = new Set();
      sequenceRef.current = 1;
      runStartRef.current = performance.now();
      roundStartRef.current = performance.now();
      setPhase(nextMode);
    },
    [],
  );

  const nextRound = useCallback(() => {
    if (!block || !currentRound) return;
    const next = roundIndex + 1;
    if (next < block.rounds.length) {
      clickedRef.current = new Set();
      roundStartRef.current = performance.now();
      setRoundIndex(next);
      setBusy(false);
      return;
    }
    if (mode === "practice") {
      setPhase("practice-end");
      setBusy(false);
      return;
    }
    if (blockIndex + 1 < plan.blocks.length) {
      setPhase("break");
      setBusy(false);
      return;
    }
    setPhase("done");
    setBusy(false);
  }, [block, blockIndex, currentRound, mode, plan.blocks.length, roundIndex]);

  const selectPosition = useCallback(
    (position: number, pointerType: string) => {
      if (paused || busy || !block || !currentRound) return;
      if (phase !== "practice" && phase !== "formal") return;
      const target = currentRound.targetPosition;
      const found = position === target;
      const within = clickedRef.current.has(position);
      const between = rewardedRef.current.has(position);
      const flags: string[] = [];
      if (blurRef.current) {
        flags.push("interruption");
        blurRef.current = false;
      }
      if (between) flags.push("between-search");
      if (within) flags.push("within-search");
      sync.noteInput(pointerType === "touch" ? "touch" : "mouse");
      const now = performance.now();
      sync.send({
        clientEventId: makeEventId("vs"),
        kind: "SELECTION",
        practice: mode === "practice",
        blockIndex: block.index,
        sequence: sequenceRef.current++,
        stimulus: `level-${block.level}`,
        isTarget: found,
        position,
        round: currentRound.round,
        response: String(position),
        outcome: found ? "found" : "empty",
        onsetMs: round(now - runStartRef.current),
        rtMs: round(now - roundStartRef.current),
        flags,
        extra: {
          level: block.level,
          targetPosition: target,
          betweenSearchError: between,
          withinSearchError: within,
          input: pointerType,
        },
      });
      if (found) {
        setBusy(true);
        rewardedRef.current.add(target);
        setFeedback({ position, kind: "found" });
        window.setTimeout(nextRound, 550);
      } else {
        clickedRef.current.add(position);
        setFeedback({ position, kind: "empty", target: mode === "practice" ? target : undefined });
        window.setTimeout(() => setFeedback(null), mode === "practice" ? 900 : 320);
      }
    },
    [block, busy, currentRound, mode, nextRound, paused, phase, sync],
  );

  useEffect(() => {
    if (phase !== "practice" && phase !== "formal") return;
    const onInterrupt = () => {
      blurRef.current = true;
      setPaused(true);
    };
    const onVisibility = () => {
      if (document.hidden) onInterrupt();
    };
    window.addEventListener("blur", onInterrupt);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", onInterrupt);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== "done") return;
    setCompletion({ state: "saving", message: "در حال ثبت انتخاب‌ها و محاسبه‌ی نمره..." });
    let cancelled = false;
    void sync.complete().then((result) => {
      if (cancelled) return;
      setCompletion(
        result.ok
          ? { state: "ok", message: "اجرای این آزمون با موفقیت ثبت شد." }
          : { state: "error", message: "ثبت نهایی انجام نشد. اتصال را بررسی و دوباره تلاش کنید." },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [phase, sync.complete]);

  const abandon = () => {
    if (!window.confirm("اجرای فعلی ناتمام ثبت شود و به صفحه‌ی نوبت برگردید؟")) return;
    sync.abandon("ترک اجرا توسط شرکت‌کننده");
    router.push(nextHref);
    router.refresh();
  };

  const totalRounds = useMemo(() => plan.blocks.reduce((sum, item) => sum + item.rounds.length, 0), [plan.blocks]);
  const completedRounds = useMemo(
    () => plan.blocks.slice(0, blockIndex).reduce((sum, item) => sum + item.rounds.length, 0) + roundIndex,
    [blockIndex, plan.blocks, roundIndex],
  );

  const positions = block?.layout ?? [];
  const feedbackTarget = feedback?.target;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs text-slate-500">حافظه کاری دیداری‌ـ‌فضایی — جست‌وجوی خودآغاز</p>
          <p className="font-extrabold">هدف را پیدا کنید؛ هر مکان در هر بلوک فقط یک بار هدف است.</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-full bg-slate-100 px-2 py-1">
            {phase === "formal"
              ? `بلوک ${toPersianDigits(blockIndex + 1)} از ${toPersianDigits(plan.blocks.length)} — جست‌وجو ${toPersianDigits(Math.min(roundIndex + 1, block?.rounds.length ?? 0))} از ${toPersianDigits(block?.rounds.length ?? 0)}`
              : phase === "practice"
                ? `تمرین — جست‌وجو ${toPersianDigits(roundIndex + 1)}`
                : ""}
          </span>
          <span className={`rounded-full px-2 py-1 ${sync.status === "offline" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
            {sync.status === "offline" ? "اتصال قطع است؛ داده در صف ماند" : "ذخیره‌ی دسته‌ای فعال"}
          </span>
          <button type="button" onClick={abandon} className="rounded-lg border border-rose-200 px-2 py-1 text-rose-700">
            توقف
          </button>
        </div>
      </div>

      {phase === "intro" && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-brand-50 p-4 text-sm leading-7">
            <p className="font-bold">راهنمای آزمون</p>
            <ul className="mt-2 list-inside list-disc space-y-1">
              <li>در هر جست‌وجو، یک هدف در یکی از مکان‌ها پنهان است.</li>
              <li>روی مکان‌ها کلیک کنید تا هدف را پیدا کنید.</li>
              <li>مکان‌هایی که در جست‌وجوهای قبلیِ همان بلوک هدف داشته‌اند را به خاطر بسپارید؛ دوباره روی آن‌ها کلیک نکنید.</li>
              <li>پس از پیدا شدن هدف، جست‌وجوی بعدی آغاز می‌شود.</li>
            </ul>
          </div>
          <p className="text-sm text-slate-600">
            ابتدا یک تمرین کوتاه با بازخورد انجام می‌شود. داده‌ی تمرین در نمره‌ی رسمی حساب نمی‌شود. تعداد مکان‌ها در بلوک‌های رسمی تغییر می‌کند.
          </p>
          <button
            type="button"
            onClick={() => (practiceBlock ? startPhase("practice") : startPhase("formal"))}
            className="rounded-xl bg-brand-600 px-5 py-3 font-bold text-white hover:bg-brand-700"
          >
            {practiceBlock ? "شروع تمرین" : "شروع اجرای رسمی"}
          </button>
        </div>
      )}

      {(phase === "practice" || phase === "formal") && block && currentRound && (
        <div className="relative">
          <div className="relative mx-auto h-[460px] max-w-[560px] overflow-hidden rounded-2xl bg-slate-950">
            {positions.map((position) => {
              const isFeedback = feedback?.position === position.index;
              const isTargetFeedback = feedbackTarget === position.index;
              return (
                <button
                  key={position.index}
                  type="button"
                  disabled={paused || busy}
                  aria-label={`موقعیت ${toPersianDigits(position.index + 1)}`}
                  onPointerDown={(event) => selectPosition(position.index, event.pointerType || "mouse")}
                  style={{ left: `${position.xPct}%`, top: `${position.yPct}%` }}
                  className={`absolute flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-sm font-bold transition ${
                    isFeedback
                      ? feedback?.kind === "found"
                        ? "border-emerald-300 bg-emerald-500 text-white"
                        : "border-rose-300 bg-rose-500/80 text-white"
                      : "border-slate-500 bg-slate-800 text-slate-300 hover:border-brand-300 hover:bg-slate-700 disabled:opacity-60"
                  }`}
                >
                  {toPersianDigits(position.index + 1)}
                </button>
              );
            })}
            {feedbackTarget != null && (
              <div
                style={{
                  left: `${positions.find((item) => item.index === feedbackTarget)?.xPct ?? 50}%`,
                  top: `${positions.find((item) => item.index === feedbackTarget)?.yPct ?? 50}%`,
                }}
                className="pointer-events-none absolute flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-4 border-emerald-300 text-xs font-bold text-emerald-200"
              >
                هدف اینجا بود
              </div>
            )}
            <div className="absolute inset-x-0 bottom-3 text-center text-xs text-slate-400">
              {phase === "practice" ? "تمرین — بازخورد دارد" : "اجرای رسمی — فقط بازخورد همان انتخاب"}
            </div>
            {paused && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/95 p-6 text-center text-white">
                <p className="text-lg font-bold">اجرا موقتاً متوقف شد</p>
                <p className="text-sm text-slate-300">تغییر زبانه یا از دست رفتن تمرکز ثبت شد. برای ادامه دوباره تلاش کنید.</p>
                <button type="button" onClick={() => setPaused(false)} className="rounded-xl bg-brand-500 px-5 py-2 font-bold">
                  ادامه‌ی آزمون
                </button>
              </div>
            )}
          </div>
          <p className="mt-3 text-center text-xs text-slate-500">
            پیشرفت بلوک‌های رسمی: {toPersianDigits(completedRounds)} از {toPersianDigits(totalRounds)} جست‌وجو
          </p>
        </div>
      )}

      {phase === "practice-end" && (
        <div className="space-y-4 text-center">
          <p className="text-lg font-extrabold">تمرین تمام شد</p>
          <p className="text-sm text-slate-600">اکنون اجرای رسمی آغاز می‌شود. در اجرای رسمی مکان هدف فقط با پیدا شدن آشکار می‌شود؛ نشانه‌ی دائمی از مکان‌های قبلی نمایش داده نمی‌شود.</p>
          <button type="button" onClick={() => startPhase("formal")} className="rounded-xl bg-brand-600 px-5 py-3 font-bold text-white hover:bg-brand-700">
            شروع اجرای رسمی
          </button>
        </div>
      )}

      {phase === "break" && (
        <div className="space-y-4 text-center">
          <p className="text-lg font-extrabold">استراحت کوتاه</p>
          <p className="text-sm text-slate-600">
            بلوک بعدی با {toPersianDigits(plan.blocks[blockIndex + 1]?.level ?? 0)} مکان آغاز می‌شود.
          </p>
          <button
            type="button"
            onClick={() => {
              const nextBlock = blockIndex + 1;
              setBlockIndex(nextBlock);
              setRoundIndex(0);
              clickedRef.current = new Set();
              rewardedRef.current = new Set();
              roundStartRef.current = performance.now();
              setFeedback(null);
              setPhase("formal");
            }}
            className="rounded-xl bg-brand-600 px-5 py-3 font-bold text-white hover:bg-brand-700"
          >
            ادامه‌ی بلوک بعدی
          </button>
        </div>
      )}

      {phase === "done" && (
        <div className="space-y-4 text-center">
          <p className="text-xl font-extrabold">پایان آزمون</p>
          {completion && (
            <p className={`text-sm ${completion.state === "error" ? "text-rose-700" : completion.state === "ok" ? "text-emerald-700" : "text-slate-600"}`}>
              {completion.message}
            </p>
          )}
          {completion?.state === "ok" && (
            <button type="button" onClick={() => { router.push(nextHref); router.refresh(); }} className="rounded-xl bg-brand-600 px-5 py-3 font-bold text-white">
              بازگشت به نوبت ارزیابی
            </button>
          )}
          {completion?.state === "error" && (
            <button
              type="button"
              onClick={() => {
                setCompletion({ state: "saving", message: "در حال تلاش دوباره..." });
                void sync.complete().then((result) =>
                  setCompletion(
                    result.ok
                      ? { state: "ok", message: "اجرا ثبت شد." }
                      : { state: "error", message: "ثبت نهایی انجام نشد. اتصال را بررسی کنید." },
                  ),
                );
              }}
              className="rounded-xl bg-amber-600 px-5 py-3 font-bold text-white"
            >
              تلاش دوباره برای ثبت
            </button>
          )}
        </div>
      )}
    </div>
  );
}
