"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toPersianDigits } from "@/lib/scoring";
import {
  buildAuditoryToneSequence,
  evaluateToneTaps,
  DEFAULT_AUDITORY_ATTENTION_CONFIG,
  type AuditoryPlaybackEvent,
  type ToneTap,
} from "@/lib/moca/attention-audio";
import { demoInstructionClipFor, DEFAULT_MOCHA_INSTRUCTION_POLICY } from "@/lib/moca/instructions";
import { technicalFlag } from "@/lib/moca/failures";
import { DEMO_VERBAL_TASKS } from "@/lib/moca/verbal-tasks";
import MocaVerbalTask from "../MocaVerbalTask";
import type { MocaDomainTaskProps } from "./task-types";

/**
 * هوشیاری شنیداری نمایشی: توالی تن‌های استاندارد/هدف فقط صوتی پخش می‌شود؛
 * هیچ سرنخ دیداری برای تن هدف وجود ندارد. ضربه‌ها با زمان نسبی ثبت و در پایان
 * به‌صورت گزارش فنی (hit/miss/false-alarm خام) برگردانده می‌شوند.
 */
function AuditoryVigilanceTask({
  onComplete,
  onTechnicalFailure,
}: {
  onComplete: (result: ReturnType<typeof evaluateToneTaps>) => void;
  onTechnicalFailure?: (kind: "playback-failed") => void;
}) {
  const tones = useMemo(() => buildAuditoryToneSequence("moca-vigilance-demo"), []);
  const [started, setStarted] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const tapsRef = useRef<ToneTap[]>([]);
  const startedAtRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timersRef = useRef<number[]>([]);
  const doneRef = useRef(false);
  const startedRef = useRef(false);
  const eventsRef = useRef<AuditoryPlaybackEvent[]>([]);
  const baseTimeRef = useRef(0);

  const ensureCtx = (): AudioContext | null => {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtxRef.current ??= new Ctor();
    return audioCtxRef.current;
  };

  const scheduleTone = (ctx: AudioContext, frequencyHz: number, durationMs: number, atCtxTime: number) => {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequencyHz;
    gain.gain.setValueAtTime(0.0001, atCtxTime);
    gain.gain.exponentialRampToValueAtTime(0.16, atCtxTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, atCtxTime + durationMs / 1000);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(atCtxTime);
    oscillator.stop(atCtxTime + durationMs / 1000 + 0.05);
  };

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    eventsRef.current.push({
      type: "playback-completed",
      atMs: Math.round(performance.now() - startedAtRef.current),
    });
    onComplete({ ...evaluateToneTaps(tones, tapsRef.current), playbackEvents: eventsRef.current });
  };

  const start = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    const ctx = ensureCtx();
    if (!ctx) {
      onTechnicalFailure?.("playback-failed");
      return;
    }
    setStarted(true);
    void ctx.resume().catch(() => undefined);
    startedAtRef.current = performance.now();
    baseTimeRef.current = ctx.currentTime + 0.15;
    eventsRef.current = [{ type: "playback-started", atMs: 0 }];
    // زمان‌بندی deterministic روی ساعت صوتی: همه تن‌ها از پیش روی خط زمان صوت چیده می‌شوند.
    tones.forEach((tone) => {
      scheduleTone(ctx, tone.frequencyHz, tone.durationMs, baseTimeRef.current + tone.startMs / 1000);
      eventsRef.current.push({ type: "tone-presented", atMs: tone.startMs, toneIndex: tone.index, scheduledMs: tone.startMs });
    });
    const totalMs = tones[tones.length - 1].startMs + DEFAULT_AUDITORY_ATTENTION_CONFIG.toneDurationMs + 800;
    // UI counter از روی ساعت صوت (نه تایمرهای زنجیره‌ای) و پایان در موعد صوتی.
    const tick = window.setInterval(() => {
      const elapsed = (ctx.currentTime - baseTimeRef.current) * 1000;
      const wallElapsed = performance.now() - startedAtRef.current;
      const idx = tones.reduce((acc, t) => (elapsed >= t.startMs ? t.index : acc), -1);
      setCurrentIndex(idx);
      // Safety: if the audio clock is suspended (headless/blocked device), wall time still ends the task.
      if (elapsed >= totalMs || wallElapsed >= totalMs + 5000) {
        if (wallElapsed >= totalMs + 5000 && elapsed < totalMs) {
          eventsRef.current.push({ type: "playback-interrupted", atMs: Math.round(wallElapsed) });
        }
        window.clearInterval(tick);
        finish();
      }
    }, 120);
    timersRef.current.push(tick);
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
    const onVisibility = () => {
      if (document.hidden && startedRef.current && !doneRef.current) {
        eventsRef.current.push({
          type: "playback-interrupted",
          atMs: Math.round(performance.now() - startedAtRef.current),
        });
        onTechnicalFailure?.("playback-failed");
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onVisibility);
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
        onTechnicalFailure={(kind) => onTechnicalFailure?.(technicalFlag(kind, itemKey))}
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
