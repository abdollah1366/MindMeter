"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SstConfig } from "@/lib/research-types";
import type { SstPlan, SstTrial } from "@/lib/research-plan";
import { toPersianDigits } from "@/lib/scoring";
import { makeEventId, type InputKind, useRunSync } from "./use-run-sync";

type Phase = "intro" | "practice" | "practice-end" | "formal" | "break" | "done";
type Feedback = { kind: "ok" | "bad"; text: string };

type ActiveTrial = {
  trial: SstTrial;
  onset: number;
  deadline: number;
  stopPlanned: number;
  stopMeasured: number | null;
  stopShown: boolean;
  answered: boolean;
  response: string;
  rt: number | null;
  flags: string[];
  finished: boolean;
  timers: number[];
  raf: number;
};

function round(value: number) {
  return Math.round(value * 10) / 10;
}

export default function SstRunner({
  runId,
  config,
  plan,
  nextHref,
}: {
  runId: string;
  config: SstConfig;
  plan: SstPlan;
  nextHref: string;
}) {
  const router = useRouter();
  const sync = useRunSync(runId);
  const [phase, setPhase] = useState<Phase>("intro");
  const [mode, setMode] = useState<"practice" | "formal">("practice");
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<"left" | "right">("right");
  const [stopVisible, setStopVisible] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [completion, setCompletion] = useState<{ state: "saving" | "ok" | "error"; message: string } | null>(null);
  const activeRef = useRef<ActiveTrial | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const runStartRef = useRef(0);
  const ssdRef = useRef(config.ssdStartMs);
  const blurRef = useRef(false);
  const earlyRef = useRef(false);
  const inputRef = useRef<InputKind>("unknown");
  const formal = useMemo(() => plan.blocks.flatMap((block) => block.trials), [plan]);
  const list = mode === "practice" ? plan.practice : formal;
  const current = list[index];
  const block = mode === "formal" && current ? plan.blocks[current.blockIndex] : null;

  const advance = useCallback(() => {
    const next = list[index + 1];
    if (!next) {
      setPhase(mode === "practice" ? "practice-end" : "done");
      return;
    }
    if (mode === "formal" && next.blockIndex !== list[index].blockIndex) {
      setPhase("break");
      return;
    }
    setIndex((value) => value + 1);
  }, [index, list, mode]);

  const finishTrial = useCallback(() => {
    const active = activeRef.current;
    if (!active || active.finished) return;
    active.finished = true;
    window.clearTimeout(active.timers[0]);
    window.clearTimeout(active.timers[1]);
    window.cancelAnimationFrame(active.raf);
    setStopVisible(false);
    if (overlayRef.current) overlayRef.current.style.opacity = "0";
    const responded = active.response !== "";
    const isStop = active.trial.isStop;
    const directionCorrect = responded ? active.response === active.trial.direction : false;
    let outcome: string;
    if (isStop) {
      outcome = responded ? "stop_failure" : "stop_success";
      // پلکانی: توقف موفق → افزایش SSD، پاسخ در Stop → کاهش SSD
      if (responded) ssdRef.current = Math.max(config.ssdMinMs, ssdRef.current - config.ssdStepMs);
      else ssdRef.current = Math.min(config.ssdMaxMs, ssdRef.current + config.ssdStepMs);
    } else if (!responded) {
      outcome = "omission";
    } else {
      outcome = directionCorrect ? "correct" : "incorrect";
    }
    sync.send({
      clientEventId: makeEventId("sst"),
      kind: "TRIAL",
      practice: active.trial.practice,
      blockIndex: active.trial.blockIndex,
      sequence: active.trial.sequence,
      stimulus: active.trial.direction,
      isTarget: false,
      position: null,
      round: null,
      response: active.response,
      outcome,
      onsetMs: active.onset && runStartRef.current ? round(active.onset - runStartRef.current) : 0,
      rtMs: active.rt,
      flags: [...new Set(active.flags)],
      extra: {
        isStop,
        direction: active.trial.direction,
        directionCorrect,
        stopResponded: isStop ? responded : false,
        stopPlannedSsdMs: isStop ? active.stopPlanned : null,
        stopMeasuredSsdMs: active.stopMeasured,
        stopSignalOnsetMs: active.stopMeasured,
        input: inputRef.current,
      },
    });

    if (active.trial.practice) {
      let kind: "ok" | "bad" = "ok";
      let text = "درست";
      if (isStop && responded) {
        kind = "bad";
        text = "نتوانستی متوقف کنی";
      } else if (isStop) {
        text = "توقف موفق";
      } else if (!responded) {
        kind = "bad";
        text = "پاسخ ندادی";
      } else if (!directionCorrect) {
        kind = "bad";
        text = "جهت اشتباه";
      }
      setBusy(true);
      setFeedback({ kind, text });
      window.setTimeout(() => {
        setFeedback(null);
        setBusy(false);
        advance();
      }, 750);
    } else {
      setBusy(true);
      window.setTimeout(() => {
        setBusy(false);
        advance();
      }, 220);
    }
  }, [advance, config.ssdMaxMs, config.ssdMinMs, config.ssdStepMs, sync.send]);
  const finishRef = useRef(finishTrial);
  finishRef.current = finishTrial;

  const respond = useCallback(
    (response: "left" | "right", input: InputKind) => {
      inputRef.current = input;
      sync.noteInput(input);
      const active = activeRef.current;
      if (!active || active.finished || paused) {
        if (phase === "practice" || phase === "formal") earlyRef.current = true;
        return;
      }
      if (active.answered) {
        active.flags.push("repeated");
        return;
      }
      active.answered = true;
      if (!active.onset) {
        active.flags.push("early");
        active.answered = false;
        return;
      }
      const elapsed = performance.now() - active.onset;
      if (elapsed > config.responseWindowMs) {
        active.flags.push("late");
        active.response = "";
        active.rt = null;
        finishRef.current();
        return;
      }
      active.response = response;
      active.rt = Math.round(elapsed);
      active.timers.push(window.setTimeout(() => finishRef.current(), 60));
    },
    [config.responseWindowMs, paused, phase, sync],
  );
  const respondRef = useRef(respond);
  respondRef.current = respond;

  useEffect(() => {
    if ((phase !== "practice" && phase !== "formal") || paused) return;
    const trial = mode === "practice" ? plan.practice[index] : formal[index];
    if (!trial) return;
    let cancelled = false;
    const timers: number[] = [];
    const active: ActiveTrial = {
      trial,
      onset: 0,
      deadline: 0,
      stopPlanned: 0,
      stopMeasured: null,
      stopShown: false,
      answered: false,
      response: "",
      rt: null,
      flags: [],
      finished: false,
      timers,
      raf: 0,
    };
    if (earlyRef.current) {
      active.flags.push("early");
      earlyRef.current = false;
    }
    if (blurRef.current) {
      active.flags.push("interruption");
      blurRef.current = false;
    }
    activeRef.current = active;
    setDirection(trial.direction);
    setStopVisible(false);
    setFeedback(null);
    if (overlayRef.current) overlayRef.current.style.opacity = "0";
    if (!runStartRef.current) runStartRef.current = performance.now();
    const scheduled = performance.now();
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        if (cancelled || active.finished) return;
        const onset = performance.now();
        active.onset = onset;
        active.deadline = onset + config.responseWindowMs;
        if (onset - scheduled > 80) active.flags.push("timing-error");
        timers.push(
          window.setTimeout(() => {
            if (!cancelled && !active.finished) finishRef.current();
          }, config.responseWindowMs),
        );
        if (trial.isStop) {
          const planned = Math.min(config.ssdMaxMs, Math.max(config.ssdMinMs, ssdRef.current));
          active.stopPlanned = planned;
          const target = onset + planned;
          const tick = () => {
            if (cancelled || active.finished) return;
            const now = performance.now();
            if (now >= target) {
              active.stopShown = true;
              active.stopMeasured = round(now - onset);
              if (overlayRef.current) overlayRef.current.style.opacity = "1";
              setStopVisible(true);
              if (now - target > 50) active.flags.push("timing-error");
              return;
            }
            active.raf = window.requestAnimationFrame(tick);
          };
          active.raf = window.requestAnimationFrame(tick);
        }
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.cancelAnimationFrame(active.raf);
      timers.forEach((timer) => window.clearTimeout(timer));
      activeRef.current = null;
      setStopVisible(false);
      if (overlayRef.current) overlayRef.current.style.opacity = "0";
    };
  }, [config.responseWindowMs, config.ssdMaxMs, config.ssdMinMs, formal, index, mode, paused, phase, plan.practice]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "ArrowLeft" && event.code !== "ArrowRight") return;
      event.preventDefault();
      if (event.repeat) {
        const active = activeRef.current;
        if (active && !active.finished) active.flags.push("held");
        return;
      }
      respondRef.current(event.code === "ArrowLeft" ? "left" : "right", "keyboard");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (phase !== "practice" && phase !== "formal") return;
    const onInterrupt = () => {
      const active = activeRef.current;
      if (!active || active.finished) return;
      blurRef.current = true;
      active.flags.push("interruption");
      active.response = "";
      active.rt = null;
      finishRef.current();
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
    setCompletion({ state: "saving", message: "در حال ثبت داده و محاسبه‌ی SSRT..." });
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

  const startPhase = (nextMode: "practice" | "formal") => {
    ssdRef.current = config.ssdStartMs;
    runStartRef.current = performance.now();
    setMode(nextMode);
    setIndex(0);
    setFeedback(null);
    setBusy(false);
    inputRef.current = "unknown";
    setPhase(nextMode);
  };
  const continueBlock = () => {
    setIndex((value) => value + 1);
    setPhase("formal");
  };
  const abandon = () => {
    if (!window.confirm("اجرای فعلی ناتمام ثبت شود و به صفحه‌ی نوبت برگردید؟")) return;
    sync.abandon("ترک اجرا توسط شرکت‌کننده");
    router.push(nextHref);
    router.refresh();
  };

  const progressLabel =
    phase === "practice"
      ? `تمرین ${toPersianDigits(Math.min(index + 1, plan.practice.length))} از ${toPersianDigits(plan.practice.length)}`
      : phase === "formal"
        ? `کوشش ${toPersianDigits(Math.min(index + 1, formal.length))} از ${toPersianDigits(formal.length)}`
        : "";
  const stopCount = useMemo(
    () => (mode === "practice" ? plan.practice : formal).filter((trial) => trial.isStop).length,
    [formal, mode, plan.practice],
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs text-slate-500">بازداری پاسخ — SST</p>
          <p className="font-extrabold">سریع و دقیق به جهت پیکان پاسخ دهید؛ منتظر علامت توقف نمانید.</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-full bg-slate-100 px-2 py-1">{progressLabel}</span>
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
              <li>در کوشش‌های Go یک پیکان چپ یا راست نمایش داده می‌شود؛ با کلید جهت‌دار متناظر پاسخ دهید (چپ: ← / راست: →).</li>
              <li>در برخی کوشش‌ها پس از پیکان، علامت «توقف» ظاهر می‌شود؛ در آن صورت پاسخ ندهید.</li>
              <li>پاسخ Go را سریع و دقیق بدهید و منتظر علامت توقف نمانید.</li>
              <li>در دستگاه لمسی می‌توانید از دکمه‌های روی صفحه استفاده کنید.</li>
            </ul>
          </div>
          <p className="text-sm text-slate-600">
            ابتدا یک تمرین کوتاه با بازخورد انجام می‌شود. داده‌ی تمرین در نمره‌ی رسمی حساب نمی‌شود. در اجرای رسمی بازخورد درستی نمایش داده نمی‌شود.
          </p>
          <button
            type="button"
            onClick={() => startPhase(plan.practice.length ? "practice" : "formal")}
            className="rounded-xl bg-brand-600 px-5 py-3 font-bold text-white hover:bg-brand-700"
          >
            {plan.practice.length ? "شروع تمرین" : "شروع اجرای رسمی"}
          </button>
        </div>
      )}

      {(phase === "practice" || phase === "formal") && current && (
        <div className="relative">
          <div className="relative mx-auto flex h-[360px] max-w-[640px] select-none flex-col items-center justify-center overflow-hidden rounded-2xl bg-slate-950 text-white">
            <div className="absolute inset-x-0 top-3 flex justify-center gap-4 text-xs text-slate-400">
              <span>{mode === "practice" ? "تمرین — بازخورد دارد" : `بلوک ${toPersianDigits((block?.index ?? 0) + 1)} از ${toPersianDigits(plan.blocks.length)}`}</span>
              <span>Stop در این مرحله: {toPersianDigits(stopCount)}</span>
            </div>
            <div dir="ltr" className="font-mono text-9xl leading-none" aria-live="polite">
              {direction === "left" ? "←" : "→"}
            </div>
            <p className="mt-4 text-sm text-slate-300">{direction === "left" ? "چپ" : "راست"}</p>
            <div
              ref={overlayRef}
              className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-rose-600/95 opacity-0"
              aria-hidden={!stopVisible}
            >
              <span className="text-5xl font-extrabold">توقف</span>
              <span className="text-sm">پاسخ ندهید</span>
            </div>
            {feedback && (
              <div className={`absolute bottom-6 rounded-xl px-4 py-2 font-bold ${feedback.kind === "ok" ? "bg-emerald-500" : "bg-rose-500"}`}>
                {feedback.text}
              </div>
            )}
            {paused && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/95 p-6 text-center">
                <p className="text-lg font-bold">اجرا موقتاً متوقف شد</p>
                <p className="text-sm text-slate-300">تغییر زبانه یا از دست رفتن تمرکز ثبت شد. ادامه از کوشش بعدی انجام می‌شود؛ ادامه در میانه‌ی کوشش مجاز نیست.</p>
                <button type="button" onClick={() => setPaused(false)} className="rounded-xl bg-brand-500 px-5 py-2 font-bold">
                  ادامه‌ی آزمون
                </button>
              </div>
            )}
          </div>
          <div className="mt-3 flex items-center justify-center gap-3">
            <button
              type="button"
              disabled={paused || busy}
              onPointerDown={(event) => respond("left", event.pointerType === "touch" ? "touch" : "mouse")}
              className="rounded-xl border border-slate-300 px-5 py-3 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              ← چپ
            </button>
            <span className="text-xs text-slate-500">کلیدهای ← و →</span>
            <button
              type="button"
              disabled={paused || busy}
              onPointerDown={(event) => respond("right", event.pointerType === "touch" ? "touch" : "mouse")}
              className="rounded-xl border border-slate-300 px-5 py-3 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              راست →
            </button>
          </div>
        </div>
      )}

      {phase === "practice-end" && (
        <div className="space-y-4 text-center">
          <p className="text-lg font-extrabold">تمرین تمام شد</p>
          <p className="text-sm text-slate-600">اکنون اجرای رسمی آغاز می‌شود. بازخورد درستی پاسخ‌ها نمایش داده نمی‌شود و فاصله‌ی علامت توقف با عملکرد شما تنظیم می‌شود.</p>
          <button type="button" onClick={() => startPhase("formal")} className="rounded-xl bg-brand-600 px-5 py-3 font-bold text-white hover:bg-brand-700">
            شروع اجرای رسمی
          </button>
        </div>
      )}

      {phase === "break" && (
        <div className="space-y-4 text-center">
          <p className="text-lg font-extrabold">استراحت کوتاه</p>
          <p className="text-sm text-slate-600">به بلوک بعدی خوش آمدید. هر وقت آماده بودید ادامه دهید.</p>
          <button type="button" onClick={continueBlock} className="rounded-xl bg-brand-600 px-5 py-3 font-bold text-white hover:bg-brand-700">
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
