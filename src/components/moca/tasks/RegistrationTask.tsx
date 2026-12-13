"use client";

import { useState } from "react";
import { toPersianDigits } from "@/lib/scoring";
import { demoInstructionClipFor, DEFAULT_MOCHA_INSTRUCTION_POLICY } from "@/lib/moca/instructions";
import { DEMO_VERBAL_TASKS, type MocaVerbalResponseRecord } from "@/lib/moca/verbal-tasks";
import MocaVerbalTask from "../MocaVerbalTask";
import type { MocaDomainTaskProps } from "./task-types";

const TRIAL_KEYS = ["registration-trial-1", "registration-trial-2", "registration-trial-3"];

/**
 * C. ثبت فوری (نمایشی): سه تلاش یادگیری پشت سر هم؛ پاسخ هر تلاش جدا ثبت می‌شود
 * و هیچ نمره‌ای در این لایه محاسبه نمی‌شود.
 */
export default function RegistrationTask({ sessionId, onComplete, onTechnicalFailure }: MocaDomainTaskProps) {
  const [trialIndex, setTrialIndex] = useState(0);
  const [records, setRecords] = useState<MocaVerbalResponseRecord[]>([]);
  const itemKey = TRIAL_KEYS[trialIndex];
  const spec = DEMO_VERBAL_TASKS.find((task) => task.itemKey === itemKey);

  if (!spec) {
    return (
      <button
        type="button"
        onClick={() => onComplete({ answered: records.some((r) => !r.missing), verbalRecords: records })}
        className="min-h-14 rounded-2xl bg-brand-600 px-6 text-lg font-bold text-white hover:bg-brand-700"
      >
        ادامه
      </button>
    );
  }

  const handleResponse = (record: MocaVerbalResponseRecord) => {
    const next = [...records, record];
    if (trialIndex + 1 >= TRIAL_KEYS.length) {
      onComplete({ answered: next.some((r) => !r.missing), verbalRecords: next, skipNext: TRIAL_KEYS.length - 1 });
      return;
    }
    setRecords(next);
    setTrialIndex(trialIndex + 1);
  };

  return (
    <div className="space-y-3">
      <p className="text-base font-bold text-slate-600">
        تلاش یادگیری {toPersianDigits(trialIndex + 1)} از {toPersianDigits(TRIAL_KEYS.length)}
      </p>
      <MocaVerbalTask
        key={itemKey}
        task={spec}
        clip={demoInstructionClipFor(itemKey)}
        policy={DEFAULT_MOCHA_INSTRUCTION_POLICY}
        sessionId={sessionId}
        cueLevel={null}
        onInstructionCompleted={() => undefined}
        onResponse={handleResponse}
        onTechnicalFailure={(flag) => onTechnicalFailure?.(flag)}
        requireReviewOnFailure={false}
      />
    </div>
  );
}
