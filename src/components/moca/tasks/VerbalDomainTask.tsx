"use client";

import { demoInstructionClipFor, DEFAULT_MOCHA_INSTRUCTION_POLICY } from "@/lib/moca/instructions";
import { DEMO_VERBAL_TASKS } from "@/lib/moca/verbal-tasks";
import MocaVerbalTask from "../MocaVerbalTask";
import type { MocaDomainTaskProps } from "./task-types";

/** تکلیف کلامی مشترک حوزه‌های نام‌گذاری/زبان/انتزاع/جهت‌یابی (هر حوزه فایل خودش را دارد). */
export default function VerbalDomainTask({ itemKey, sessionId, onComplete, onTechnicalFailure }: MocaDomainTaskProps) {
  const spec = DEMO_VERBAL_TASKS.find((task) => task.itemKey === itemKey);
  if (!spec) {
    return (
      <div className="space-y-3">
        <p className="rounded-2xl bg-slate-50 p-5 text-base text-slate-500">این قلم تکلیف کلامی نمایشی ندارد.</p>
        <button
          type="button"
          onClick={() => onComplete({ answered: false })}
          className="min-h-14 rounded-2xl bg-brand-600 px-6 text-lg font-bold text-white hover:bg-brand-700"
        >
          ادامه
        </button>
      </div>
    );
  }
  return (
    <MocaVerbalTask
      task={spec}
      clip={demoInstructionClipFor(itemKey)}
      policy={DEFAULT_MOCHA_INSTRUCTION_POLICY}
      sessionId={sessionId}
      cueLevel={spec.domain === "delayedRecall" ? "spontaneous" : null}
      onInstructionCompleted={() => undefined}
      onResponse={(record) => onComplete({ answered: !record.missing, verbalRecords: [record] })}
      onTechnicalFailure={(flag) => onTechnicalFailure?.(flag)}
      requireReviewOnFailure={false}
    />
  );
}
