"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toPersianDigits } from "@/lib/scoring";
import {
  buildAuditoryToneSequence,
  evaluateToneTaps,
  DEFAULT_AUDITORY_ATTENTION_CONFIG,
  type ToneTap,
} from "@/lib/moca/attention-audio";
import { demoInstructionClipFor, DEFAULT_MOCHA_INSTRUCTION_POLICY } from "@/lib/moca/instructions";
import { DEMO_VERBAL_TASKS } from "@/lib/moca/verbal-tasks";
import MocaVerbalTask from "../MocaVerbalTask";
import type { MocaDomainTaskProps } from "./task-types";

/**
 * هوشیاری شنیداری نمایشی: توالی تن‌های استاندارد/هدف فقط صوتی پخش می‌شود؛
 * هیچ سرنخ دیداری برای تن هدف وجود ندارد. ضربه‌ها با زمان نسبی ثبت و در پایان
 * به‌صورت گزارش فنی (hit/miss/false-alarm خام) برگردانده می‌شوند.
 */
function AuditoryVigilanceTask({ onComplete }: { onComplete: (result: ReturnType<typeof evaluateToneTaps>) => void }) {
  const tones = useMemo(() => buildAuditoryToneSequence("moca-vigilance-demo"), []);
  const [started, setStarted] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const tapsRef = useRef<ToneTap[]>([]);
  const startedAtRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timersRef = useRef<number[]>([]);
  const doneRef = useRef(false);

  const playTone = (frequencyHz: number, durationMs: number) => {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    audioCtxRef.current ??= new Ctor();
    const ctx = audioCtxRef.current;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequencyHz;
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + durationMs / 1000 + 0.05);
  };

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    onComplete(evaluateToneTaps(tones, tapsRef.current));
  };

  const start = () => {
    if (started) return;
    setStarted(true);
    startedAtRef.current = performance.now();
    tones.forEach((tone) => {
      timersRef.current.push(
        window.setTimeout(() => {
          setCurrentIndex(tone.index);
          playTone(tone.frequencyHz, tone.durationMs);
        }, tone.startMs),
      );
    });
    const totalMs = tones[tones.length - 1].startMs + DEFAULT_AUDITORY_ATTENTION_CONFIG.toneDurationMs + 800;
    timersRef.current.push(window.setTimeout(finish, totalMs));
  };

  const tap = (source: "touch" | "keyboard") => {
    if (!started || doneRef.current) return;
    tapsRef.current.push({ atMs: Math.round(performance.now() - startedAtRef.current), source });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        event.preventDefault();
        tap("keyboard");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      void audioCtxRef.current?.close().catch(() => undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4 text-center">
      <p className="text-lg leading-8 text-slate-700">
        صداهای کوتاه یکی‌یکی پخش می‌شوند. هر وقت تن متفاوتی شنیدید، سریع دکمه را بزنید یا کلید فاصله را فشار دهید.
      </p>
      <div className="flex h-36 items-center justify-center rounded-2xl bg-slate-950 text-white" aria-live="polite">
        <span className="text-2xl font-bold">{started ? "گوش دهید…" : "آماده‌اید؟"}</span>
      </div>
      {!started ? (
        <button type="button" onClick={start} className="min-h-16 rounded-2xl bg-brand-600 px-8 text-xl font-bold text-white hover:bg-brand-700">
          شروع شنیدن تن‌ها
        </button>
      ) : (
        <button
          type="button"
          onPointerDown={() => tap("touch")}
          className="min-h-20 w-full rounded-2xl bg-brand-600 px-8 text-2xl font-bold text-white hover:bg-brand-700 sm:w-auto"
        >
          تن متفاوت را شنیدم!
        </button>
      )}
      <p className="text-sm text-slate-400">
        تن {toPersianDigits(started ? Math.max(1, currentIndex + 1) : 0)} از {toPersianDigits(tones.length)} (نمایشی ـ بدون سرنخ دیداری)
      </p>
    </div>
  );
}

/** D. توجه — قلم‌های کلامی (فراخنای ارقام/۷تایی) + هوشیاری شنیداری نمایشی. */
export default function AttentionTask(props: MocaDomainTaskProps) {
  const { itemKey, sessionId, onComplete, onTechnicalFailure } = props;
  if (itemKey === "vigilance-tap") {
    return (
      <AuditoryVigilanceTask
        onComplete={(trace) => onComplete({ answered: true, attentionTrace: trace })}
      />
    );
  }
  const spec = DEMO_VERBAL_TASKS.find((task) => task.itemKey === itemKey);
  if (!spec) {
    return (
      <button type="button" onClick={() => onComplete({ answered: false })} className="min-h-14 rounded-2xl bg-brand-600 px-6 text-lg font-bold text-white hover:bg-brand-700">
        ادامه
      </button>
    );
  }
  return (
    <MocaVerbalTask
      task={spec}
      clip={demoInstructionClipFor(itemKey)}
      policy={DEFAULT_MOCHA_INSTRUCTION_POLICY}
      sessionId={sessionId}
      cueLevel={null}
      onInstructionCompleted={() => undefined}
      onResponse={(record) => onComplete({ answered: !record.missing, verbalRecords: [record] })}
      onTechnicalFailure={(flag) => onTechnicalFailure?.(flag)}
      requireReviewOnFailure={false}
    />
  );
}
