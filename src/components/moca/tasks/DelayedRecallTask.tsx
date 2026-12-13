"use client";

import { useState } from "react";
import { demoInstructionClipFor, DEFAULT_MOCHA_INSTRUCTION_POLICY } from "@/lib/moca/instructions";
import { DEMO_VERBAL_TASKS, type MocaVerbalResponseRecord } from "@/lib/moca/verbal-tasks";
import MocaVerbalTask from "../MocaVerbalTask";
import type { MocaDomainTaskProps } from "./task-types";

/**
 * G. یادآوری با تأخیر (نمایشی): ابتدا پاسخ خودانگیخته؛ واژه‌ی هدف هرگز
 * نمایش داده نمی‌شود. سرنخ فقط پس از آن و به‌عنوان رکورد دوم جدا ثبت می‌شود.
 */
export default function DelayedRecallTask({ itemKey, sessionId, onComplete, onTechnicalFailure }: MocaDomainTaskProps) {
  const [stage, setStage] = useState<"spontaneous" | "cue-offer" | "prompted">("spontaneous");
  const [spontaneous, setSpontaneous] = useState<MocaVerbalResponseRecord | null>(null);
  const spec = DEMO_VERBAL_TASKS.find((task) => task.itemKey === itemKey);

  if (!spec) {
    return (
      <button type="button" onClick={() => onComplete({ answered: false })} className="min-h-14 rounded-2xl bg-brand-600 px-6 text-lg font-bold text-white hover:bg-brand-700">
        ادامه
      </button>
    );
  }

  if (stage === "cue-offer" && spontaneous) {
    return (
      <div className="space-y-3">
        <p className="rounded-2xl bg-slate-50 p-4 text-lg leading-8 text-slate-700">
          پاسخ خودانگیخته ثبت شد. در اجرای واقعی، متخصص در صورت نیاز سرنخ ارائه می‌کند.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setStage("prompted")} className="min-h-14 rounded-2xl bg-slate-800 px-5 text-lg font-bold text-white hover:bg-slate-900">
            ارائه‌ی سرنخ نمایشی
          </button>
          <button
            type="button"
            onClick={() => onComplete({ answered: !spontaneous.missing, verbalRecords: [spontaneous] })}
            className="min-h-14 rounded-2xl border border-slate-300 bg-white px-5 text-lg font-bold text-slate-700 hover:bg-slate-50"
          >
            ادامه بدون سرنخ
          </button>
        </div>
      </div>
    );
  }

  const cueLevel = stage === "prompted" ? "category" : "spontaneous";
  return (
    <MocaVerbalTask
      key={cueLevel}
      task={spec}
      clip={demoInstructionClipFor(itemKey)}
      policy={DEFAULT_MOCHA_INSTRUCTION_POLICY}
      sessionId={sessionId}
      cueLevel={cueLevel}
      onInstructionCompleted={() => undefined}
      onResponse={(record) => {
        if (stage === "spontaneous") {
          setSpontaneous(record);
          setStage("cue-offer");
        } else {
          onComplete({
            answered: !record.missing || (spontaneous ? !spontaneous.missing : false),
            verbalRecords: spontaneous ? [spontaneous, record] : [record],
          });
        }
      }}
      onTechnicalFailure={(flag) => onTechnicalFailure?.(flag)}
      requireReviewOnFailure={false}
    />
  );
}
