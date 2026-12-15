"use client";

import type { MocaDomainTaskProps, MocaDomainTaskResult } from "./task-types";
import VerbalDomainTask from "./VerbalDomainTask";
import MocaStimulusImage from "../MocaStimulusImage";
import { NAMING_STIMULUS_ASSETS } from "@/lib/moca/multimedia";

/**
 * B. نام‌گذاری (فاز ۱۰): محرک‌های آزمایشی رنگی حیوانات از مسیر امن جلسه.
 * حالت پیش‌فرض «row» هر سه تصویر را کنار هم نشان می‌دهد (چیدمان مرجع)؛
 * حالت «sequential» فقط برای پژوهش آزمایشی است و معادل بالینی row فرض نمی‌شود.
 * بدون sessionId (دمو) هیچ تصویری نمایش داده نمی‌شود و پاسخ کلامی مثل قبل است.
 */
const TOKEN_BY_ITEM: Record<string, string> = {
  "naming-1": "s1",
  "naming-2": "s2",
  "naming-3": "s3",
};

export default function NamingTask(props: MocaDomainTaskProps) {
  const { sessionId, itemKey, presentationMode = "row", onComplete } = props;
  const tokens =
    presentationMode === "sequential"
      ? [TOKEN_BY_ITEM[itemKey] ?? "s1"]
      : ["s1", "s2", "s3"];
  const shownAssetIds =
    presentationMode === "sequential"
      ? allowedIdsFor(tokens)
      : NAMING_STIMULUS_ASSETS.map((a) => a.assetId);

  function allowedIdsFor(ts: string[]): string[] {
    const order = ["s1", "s2", "s3"];
    return ts.map((t) => NAMING_STIMULUS_ASSETS[order.indexOf(t)]?.assetId).filter(Boolean) as string[];
  }

  const handleComplete = (result: MocaDomainTaskResult) =>
    onComplete({
      ...result,
      stimulus: { assetIds: shownAssetIds, presentationMode, stimulusVersion: "v1" },
    });

  return (
    <div className="space-y-4">
      {sessionId && (
        <div className="flex flex-row gap-3" dir="rtl" aria-label="تصاویر محرک">
          {tokens.map((token) => (
            <div key={token} className="min-w-0 flex-1 rounded-2xl bg-white p-1">
              <MocaStimulusImage token={token} sessionId={sessionId} />
            </div>
          ))}
        </div>
      )}
      <VerbalDomainTask {...props} onComplete={handleComplete} />
    </div>
  );
}
