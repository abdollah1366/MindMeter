"use client";

import { useRef, useState } from "react";
import { toPersianDigits } from "@/lib/scoring";
import { DEMO_MOKA_ITEMS } from "@/lib/moca/content";
import { MOCHA_REGISTRATION_DOMAIN, MOCHA_SCORED_DOMAINS } from "@/lib/moca/types";
import type { MocaStimulusAsset } from "@/lib/moca/assets";
import type { MocaDrawingCapture } from "@/lib/moca/drawing";
import MocaStimulusRenderer, { type MocaStimulusResponse } from "./MocaStimulusRenderer";

export type MocaExecutionSummary = {
  totalItems: number;
  answered: number;
  missing: number;
  drawingCount: number;
  durationMs: number;
};

type DemoResponse = { answered: boolean; drawing?: MocaDrawingCapture; pointOrder?: number[] };

function domainLabel(itemKey: string | null): string {
  const item = DEMO_MOKA_ITEMS.find((candidate) => candidate.key === itemKey);
  if (!item) return "حوزه‌ی نمایشی";
  if (item.domain === "registration") return MOCHA_REGISTRATION_DOMAIN.titleFa;
  return MOCHA_SCORED_DOMAINS.find((domain) => domain.key === item.domain)?.titleFa ?? item.domain;
}

/**
 * صفحه‌ی اجرای ارزیابی نمایشی (فاز ۲): محرک‌ها فقط اسکلت نمایشی‌اند،
 * بازخورد کاملاً خنثی است («ثبت شد») و هیچ نمره یا تشخیصی نمایش داده نمی‌شود.
 */
export default function MocaExecutionScreen({
  assets,
  onFinish,
}: {
  assets: MocaStimulusAsset[];
  onFinish: (summary: MocaExecutionSummary) => void;
}) {
  const [index, setIndex] = useState(0);
  const [pending, setPending] = useState<DemoResponse | null>(null);
  const [flash, setFlash] = useState(false);
  const responsesRef = useRef<DemoResponse[]>([]);
  const startedAtRef = useRef(performance.now());

  const asset = assets[index];
  const interactive = asset?.kind === "drawing" || asset?.kind === "point-connection";
  const done = !asset;

  const advance = (response: DemoResponse) => {
    responsesRef.current = [...responsesRef.current, response];
    setPending(null);
    setFlash(true);
    window.setTimeout(() => setFlash(false), 600);
    if (index + 1 >= assets.length) {
      const all = responsesRef.current;
      onFinish({
        totalItems: assets.length,
        answered: all.filter((r) => r.answered).length,
        missing: all.filter((r) => !r.answered).length,
        drawingCount: all.filter((r) => r.drawing).length,
        durationMs: Math.round(performance.now() - startedAtRef.current),
      });
      return;
    }
    setIndex(index + 1);
  };

  const handleRendererResponse = (response: MocaStimulusResponse) => {
    setPending({ answered: response.answered, drawing: response.drawing, pointOrder: response.pointOrder });
  };

  if (done) return null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-base font-bold text-slate-700">
          {domainLabel(asset.itemKey)} ـ قلم {toPersianDigits(index + 1)} از {toPersianDigits(assets.length)}
        </p>
        {flash && (
          <span className="rounded-full bg-slate-800 px-3 py-1 text-sm font-bold text-white" aria-live="polite">
            ثبت شد
          </span>
        )}
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={index} aria-valuemin={0} aria-valuemax={assets.length}>
        <div className="h-full bg-brand-600 transition-[width]" style={{ width: `${Math.round((index / assets.length) * 100)}%` }} />
      </div>

      <MocaStimulusRenderer asset={asset} onResponse={handleRendererResponse} />

      {interactive ? (
        <button
          type="button"
          disabled={!pending}
          onClick={() => pending && advance(pending)}
          className="min-h-14 w-full rounded-2xl bg-brand-600 px-6 text-lg font-bold text-white hover:bg-brand-700 disabled:opacity-40 sm:w-auto"
        >
          ادامه
        </button>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => advance({ answered: true })}
            className="min-h-14 flex-1 rounded-2xl bg-brand-600 px-6 text-lg font-bold text-white hover:bg-brand-700"
          >
            پاسخ دادم
          </button>
          <button
            type="button"
            onClick={() => advance({ answered: false })}
            className="min-h-14 flex-1 rounded-2xl border border-slate-300 bg-white px-6 text-lg font-bold text-slate-700 hover:bg-slate-50"
          >
            بدون پاسخ ادامه بده
          </button>
        </div>
      )}
      <p className="text-sm text-slate-400">حالت نمایشی: محرک‌ها واقعی نیستند و هیچ نمره‌ای محاسبه یا نمایش داده نمی‌شود.</p>
    </div>
  );
}
