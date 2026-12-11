"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { CptConfig } from "@/lib/research-types";
import type { CptPlan, CptTrial } from "@/lib/research-plan";
import { toPersianDigits } from "@/lib/scoring";
import { makeEventId, useRunSync } from "./use-run-sync";

type Phase = "intro" | "practice" | "practice-end" | "formal" | "break" | "done";

type ActiveTrial = {
  trial: CptTrial;
  onset: number;
  deadline: number;
  answered: boolean;
  response: string;
  rt: number | null;
  flags: string[];
  finished: boolean;
  timers: number[];
};

function round(value: number) {
  return Math.round(value * 10) / 10;
}

export default function CptRunner({
  runId,
  config,
  plan,
  nextHref,
}: {
  runId: string;
  config: CptConfig;
  plan: CptPlan;
  nextHref: string;
}) {
  const router = useRouter();
  const sync = useRunSync(runId);
  const [phase, setPhase] = useState<Phase>("intro");
  const [mode, setMode] = useState<"practice" | "formal">("practice");
  const [index, setIndex] = useState(0);
  const [stimulus, setStimulus] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);
  const [paused, setPaused] = useState(false);
  const [completion, setCompletion] = useState<{ state: "saving" | "ok" | "error"; message: string } | null>(null);
  const activeRef = useRef<ActiveTrial | null>(null);
  const earlyRef = useRef(false);
  const blurRef = useRef(false);
  const runStartRef = useRef(0);
  const formal = useMemo(() => plan.blocks.flatMap((block) => block.trials), [plan]);
  const list = mode === "practice" ? plan.practice : formal;
  const current = list[index];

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
    active.timers.forEach((timer) => window.clearTimeout(timer));
    setStimulus(null);
    const responded = active.response !== "";
    const outcome = active.trial.isTarget ? (responded ? "hit" : "miss") : responded ? "false_alarm" : "correct_rejection";
    sync.send({
      clientEventId: makeEventId("cpt"),
      kind: "TRIAL",
      practice: active.trial.practice,
      blockIndex: active.trial.blockIndex,
      sequence: active.trial.sequence,
      stimulus: active.trial.shape,
      isTarget: active.trial.isTarget,
      position: null,
      round: null,
      response: active.response,
      outcome,
      onsetMs: active.onset && runStartRef.current ? round(active.onset - runStartRef.current) : 0,
      rtMs: active.rt,
      flags: [...new Set(active.flags)],
      extra: { earlyResponsePolicy: config.earlyResponsePolicy },
    });    if (active.trial.practice) {
      const correct = outcome === "hit" || outcome === "correct_rejection";
      setFeedback({
        kind: correct ? "ok" : "bad",
        text: correct ? "درست" : active.trial.isTarget ? "هدف را از دست دادی" : "به غیرهدف پاسخ دادی",
      });
      window.setTimeout(() => {
        setFeedback(null);
        advance();
      }, 750);
    } else {
      advance();
    }
  }, [advance, config.earlyResponsePolicy, sync.send]);

  const respond = useCallback(
    (response: string) => {
      const active = activeRef.current;
      if (!active || active.finished) {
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
        finishTrial();
        return;
      }
      active.response = response;
      active.rt = Math.round(elapsed);
      active.timers.push(window.setTimeout(finishTrial, 90));
    },
    [config.responseWindowMs, finishTrial, phase],
  );
  const respondRef = useRef(respond);
  respondRef.current = respond;
  const finishRef = useRef(finishTrial);
  finishRef.current = finishTrial;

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
      answered: false,
      response: "",
      rt: null,
      flags: [],
      finished: false,
      timers,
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
    setFeedback(null);
    setStimulus(trial.shape);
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
            if (!cancelled && !active.finished) setStimulus(null);
          }, config.stimulusMs),
        );
        timers.push(
          window.setTimeout(() => {
            if (!cancelled && !active.finished) finishRef.current();
          }, config.responseWindowMs),
        );
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      timers.forEach((timer) => window.clearTimeout(timer));
      activeRef.current = null;
      setStimulus(null);
    };
  }, [config.responseWindowMs, config.stimulusMs, formal, index, mode, paused, phase, plan.practice]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Space" && event.key !== " ") return;
      event.preventDefault();
      if (event.repeat) {
        const active = activeRef.current;
        if (active && !active.finished) active.flags.push("held");
        return;
      }
      sync.noteInput("keyboard");
      respondRef.current("space");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sync.noteInput]);

  useEffect(() => {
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
  }, []);

  useEffect(() => {
    if (phase !== "done") return;
    setCompletion({ state: "saving", message: "در حال ثبت داده و محاسبه‌ی نمره..." });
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

  const startPractice = () => {
    runStartRef.current = performance.now();
    setMode("practice");
    setIndex(0);
    setPhase("practice");
  };
  const startFormal = () => {
    runStartRef.current = performance.now();
    setMode("formal");
    setIndex(0);
    setPhase("formal");
  };
  const continueBlock = () => {
    setIndex((value) => value + 1);
    setPhase("formal");
  };
  const resume = () => setPaused(false);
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

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs text-slate-500">توجه پایدار — CPT</p>
          <p className="font-extrabold">فقط وقتی شکل ستاره ظاهر شد، کلید فاصله را بزنید.</p>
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
              <li>در هر کوشش یک شکل نمایش داده می‌شود.</li>
              <li>فقط برای شکل هدف (ستاره) کلید فاصله را بزنید.</li>
              <li>برای شکل‌های دیگر هیچ کلیدی نزنید.</li>
              <li>پاسخ را سریع و دقیق بدهید؛ پس از هر کوشش، کوشش بعدی آغاز می‌شود.</li>
            </ul>
          </div>
          <p className="text-sm text-slate-600">ابتدا یک تمرین کوتاه با بازخورد انجام می‌شود. داده‌ی تمرین در نمره‌ی رسمی حساب نمی‌شود.</p>
          <button type="button" onClick={startPractice} className="rounded-xl bg-brand-600 px-5 py-3 font-bold text-white hover:bg-brand-700">
            شروع تمرین
          </button>
        </div>
      )}

      {(phase === "practice" || phase === "formal") && (
        <div className="relative flex min-h-72 flex-col items-center justify-center overflow-hidden rounded-2xl bg-slate-950 text-white">
          <div className="absolute inset-x-0 top-3 flex justify-center text-xs text-slate-400">
            {phase === "practice" ? "تمرین — بازخورد دارد" : "اجرای رسمی — بدون بازخورد درستی"}
          </div>
          <div className="font-mono text-8xl leading-none" aria-live="polite">
            {stimulus ?? " "}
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
              <button type="button" onClick={resume} className="rounded-xl bg-brand-500 px-5 py-2 font-bold">
                ادامه‌ی آزمون
              </button>
            </div>
          )}
        </div>
      )}

      {phase === "practice-end" && (
        <div className="space-y-4 text-center">
          <p className="text-lg font-extrabold">تمرین تمام شد</p>
          <p className="text-sm text-slate-600">اکنون اجرای رسمی آغاز می‌شود. در اجرای رسمی هیچ بازخورد درستی نمایش داده نمی‌شود.</p>
          <button type="button" onClick={startFormal} className="rounded-xl bg-brand-600 px-5 py-3 font-bold text-white hover:bg-brand-700">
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
