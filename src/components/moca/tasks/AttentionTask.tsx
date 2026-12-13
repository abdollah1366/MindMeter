"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toPersianDigits } from "@/lib/scoring";
import { createResearchRng } from "@/lib/research-plan";
import { demoInstructionClipFor, DEFAULT_MOCHA_INSTRUCTION_POLICY } from "@/lib/moca/instructions";
import { DEMO_VERBAL_TASKS } from "@/lib/moca/verbal-tasks";
import MocaVerbalTask from "../MocaVerbalTask";
import type { MocaDomainTaskProps } from "./task-types";

const SYMBOLS = ["●", "▲", "■", "★", "◆"];
const TARGET = "★";

/** تمرین نمایشی هوشیاری لمسی: فقط برای نماد هدف ضربه بزنید (بدون بازخورد درستی). */
function VigilanceDemo({ onComplete }: { onComplete: () => void }) {
  const sequence = useMemo(() => {
    const rng = createResearchRng("moca-vigilance-demo");
    return Array.from({ length: 24 }, (_, i) => {
      if (i % 5 === 2) return TARGET;
      return SYMBOLS[Math.floor(rng() * (SYMBOLS.length - 1))];
    });
  }, []);
  const [index, setIndex] = useState(0);
  const [current, setCurrent] = useState<string | null>(null);
  const respondedRef = useRef(false);
  const doneRef = useRef(false);

  useEffect(() => {
    if (index >= sequence.length) {
      if (!doneRef.current) {
        doneRef.current = true;
        onComplete();
      }
      return;
    }
    respondedRef.current = false;
    setCurrent(sequence[index]);
    const timer = window.setTimeout(() => {
      setCurrent(null);
      setIndex((value) => value + 1);
    }, 750);
    return () => window.clearTimeout(timer);
  }, [index, onComplete, sequence]);

  return (
    <div className="space-y-4 text-center">
      <p className="text-base text-slate-600">
        هر وقت نماد «★» را دیدید، سریع دکمه را بزنید. برای نمادهای دیگر چیزی نزنید.
      </p>
      <div className="flex h-44 items-center justify-center rounded-2xl bg-slate-950 text-white">
        <span className="text-7xl" aria-live="polite">{current ?? " "}</span>
      </div>
      <button
        type="button"
        onPointerDown={() => {
          respondedRef.current = true;
        }}
        className="min-h-16 rounded-2xl bg-brand-600 px-8 text-xl font-bold text-white hover:bg-brand-700"
      >
        دیدم!
      </button>
      <p className="text-sm text-slate-400">کوشش {toPersianDigits(Math.min(index + 1, sequence.length))} از {toPersianDigits(sequence.length)} (نمایشی)</p>
    </div>
  );
}

/** D. توجه — قلم‌های کلامی (فراخنای ارقام/۷تایی) + هوشیاری لمسی نمایشی. */
export default function AttentionTask(props: MocaDomainTaskProps) {
  const { itemKey, sessionId, onComplete, onTechnicalFailure } = props;
  if (itemKey === "vigilance-tap") {
    return <VigilanceDemo onComplete={() => onComplete({ answered: true })} />;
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
    />
  );
}
