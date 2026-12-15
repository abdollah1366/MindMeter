"use client";

import { useEffect, useRef, useState } from "react";
import { toPersianDigits } from "@/lib/scoring";
import { collectStimulusPreloadUrls, type MocaStimulusAsset } from "@/lib/moca/assets";
import { DEMO_MOKA_ITEMS } from "@/lib/moca/content";
import { MOCHA_REGISTRATION_DOMAIN, MOCHA_SCORED_DOMAINS, type MocaDomainKey } from "@/lib/moca/types";
import type { MocaTechnicalFlag } from "@/lib/moca/failures";
import MocaDomainTask from "./tasks/MocaDomainTask";
import type { MocaDomainTaskResult } from "./tasks/task-types";

export type MocaExecutionSummary = {
  totalItems: number;
  answered: number;
  missing: number;
  drawingCount: number;
  verbalRecords: number;
  durationMs: number;
  /** نتایج خام هر قلم (برای ذخیره روی جلسه‌ی واقعی؛ در دمو فقط شمارش استفاده می‌شود) */
  results: { itemKey: string | null; result: MocaDomainTaskResult }[];
};

function domainOf(itemKey: string | null): MocaDomainKey {
  const item = DEMO_MOKA_ITEMS.find((candidate) => candidate.key === itemKey);
  return (item?.domain ?? "attention") as MocaDomainKey;
}

function domainLabel(domain: MocaDomainKey): string {
  if (domain === "registration") return MOCHA_REGISTRATION_DOMAIN.titleFa;
  return MOCHA_SCORED_DOMAINS.find((item) => item.key === domain)?.titleFa ?? domain;
}

/**
 * صفحه‌ی اجرای ارزیابی نمایشی (فاز ۲ دیجیتال): یک قلم در هر صفحه،
 * پس‌زمینه‌ی روشن و خلوت، حالت تمام‌صفحه، پیش‌بارگذاری محرک بعدی،
 * و بازخورد صرفاً خنثی («ثبت شد») — بدون نمره، راهنما یا امتیاز در طول اجرا.
 */
export default function MocaExecutionScreen({
  assets,
  onFinish,
  sessionId,
}: {
  assets: MocaStimulusAsset[];
  onFinish: (summary: MocaExecutionSummary) => void;
  /** جلسه واقعی (فاز ۱۰): محرک‌های آزمایشی فقط با جلسه از مسیر امن می‌آیند. */
  sessionId?: string | null;
}) {
  const [index, setIndex] = useState(0);
  const [flash, setFlash] = useState(false);
  const [flagNotice, setFlagNotice] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const startedAtRef = useRef(performance.now());
  const resultsRef = useRef<{ itemKey: string | null; result: MocaDomainTaskResult }[]>([]);

  const asset = assets[index];
  const nextAsset = assets[index + 1];

  useEffect(() => {
    if (!nextAsset) return;
    for (const url of collectStimulusPreloadUrls([nextAsset])) {
      const probe = new Image();
      probe.src = url;
    }
  }, [nextAsset]);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await containerRef.current?.requestFullscreen();
      }
    } catch {
      // محیط از تمام‌صفحه پشتیبانی نمی‌کند؛ اجرا در حالت عادی ادامه می‌یابد.
    }
  };

  const advance = (result: MocaDomainTaskResult) => {
    resultsRef.current = [...resultsRef.current, { itemKey: asset?.itemKey ?? null, result }];
    setFlagNotice(null);
    setFlash(true);
    window.setTimeout(() => setFlash(false), 600);
    if (index + 1 + (result.skipNext ?? 0) >= assets.length) {
      const all = resultsRef.current;
      onFinish({
        totalItems: all.length,
        answered: all.filter((r) => r.result.answered).length,
        missing: all.filter((r) => !r.result.answered).length,
        drawingCount: all.filter((r) => r.result.drawing).length,
        verbalRecords: all.reduce((sum, r) => sum + (r.result.verbalRecords?.length ?? 0), 0),
        durationMs: Math.round(performance.now() - startedAtRef.current),
        results: all,
      });
      return;
    }
    setIndex(index + 1 + (result.skipNext ?? 0));
  };

  const handleTechnicalFailure = (flag: MocaTechnicalFlag) => {
    setFlagNotice(flag.messageFa);
  };

  if (!asset) return null;
  const domain = domainOf(asset.itemKey);

  return (
    <div ref={containerRef} className="moca-root space-y-4 rounded-2xl bg-white p-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-base font-bold text-slate-700">
          {domainLabel(domain)} ـ قلم {toPersianDigits(index + 1)} از {toPersianDigits(assets.length)}
        </p>
        <div className="flex items-center gap-2">
          {flash && (
            <span className="rounded-full bg-slate-800 px-3 py-1 text-sm font-bold text-white" aria-live="polite">
              ثبت شد
            </span>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="min-h-12 rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-700 hover:bg-slate-50"
          >
            تمام‌صفحه
          </button>
        </div>
      </div>
      <div
        className="h-3 w-full overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-valuenow={index}
        aria-valuemin={0}
        aria-valuemax={assets.length}
      >
        <div className="h-full bg-brand-600 transition-[width]" style={{ width: `${Math.round((index / assets.length) * 100)}%` }} />
      </div>

      {flagNotice && (
        <p role="alert" className="rounded-xl bg-amber-50 p-3 text-base leading-7 text-amber-900">
          {flagNotice} در حالت نمایشی می‌توانید ادامه دهید.
        </p>
      )}

      <MocaDomainTask
        key={`${asset.stimulusId}-${index}`}
        domain={domain}
        itemKey={asset.itemKey ?? asset.stimulusId}
        asset={asset}
        sessionId={sessionId ?? null}
        onComplete={advance}
        onTechnicalFailure={handleTechnicalFailure}
      />
      <p className="text-sm text-slate-400">حالت نمایشی: محرک‌ها واقعی نیستند و هیچ نمره‌ای در طول اجرا نمایش داده نمی‌شود.</p>
    </div>
  );
}
