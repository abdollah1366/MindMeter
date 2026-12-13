"use client";

import { useRef, useState } from "react";
import { isClinicallyUsableStimulus, type MocaStimulusAsset } from "@/lib/moca/assets";
import type { MocaDrawingCapture } from "@/lib/moca/drawing";
import MocaDrawingCanvas from "./MocaDrawingCanvas";
import MocaPointConnection from "./MocaPointConnection";

export type MocaStimulusResponse = {
  answered: boolean;
  drawing?: MocaDrawingCapture;
  pointOrder?: number[];
};

/**
 * رندرکننده‌ی محرک دیجیتال MoCA — پشتیبانی از PNG/WebP/SVG، صوت، متن،
 * بوم نقاشی و اتصال نقطه.
 *
 * سد ایمنی: اگر دارایی در پوشه‌ی clinical باشد ولی واجد شرایط استفاده‌ی بالینی
 * نباشد (مجوز/تأیید/تولیدشده)، رندرکننده فایل را نشان نمی‌دهد و هشدار می‌دهد.
 */
export default function MocaStimulusRenderer({
  asset,
  onResponse,
  disabled = false,
  drawingInstruction,
}: {
  asset: MocaStimulusAsset;
  onResponse?: (response: MocaStimulusResponse) => void;
  disabled?: boolean;
  drawingInstruction?: string;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);

  if (asset.area === "clinical" && !isClinicallyUsableStimulus(asset)) {
    return (
      <div role="alert" className="rounded-2xl border border-rose-300 bg-rose-50 p-5 text-base leading-7 text-rose-800">
        این محرک برای استفاده‌ی بالینی تأیید نشده است و نمایش داده نمی‌شود.
      </div>
    );
  }

  if (asset.kind === "image-png" || asset.kind === "image-webp" || asset.kind === "image-svg") {
    if (!asset.path) {
      return <p className="rounded-2xl bg-slate-50 p-5 text-base text-slate-500">فایل محرک در دسترس نیست.</p>;
    }
    return (
      <figure className="space-y-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={asset.path}
          alt={asset.altTextFa}
          className="mx-auto max-h-[420px] w-auto max-w-full rounded-2xl border border-slate-200 bg-white object-contain"
          style={{ maxWidth: asset.displayWidth }}
        />
        <figcaption className="text-center text-sm text-slate-500">{asset.altTextFa}</figcaption>
      </figure>
    );
  }

  if (asset.kind === "audio") {
    if (!asset.path) {
      return <p className="rounded-2xl bg-slate-50 p-5 text-base text-slate-500">فایل صوتی محرک در دسترس نیست.</p>;
    }
    return (
      <div className="space-y-3 rounded-2xl bg-slate-50 p-4 text-center">
        <audio
          ref={audioRef}
          src={asset.path}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            const audio = audioRef.current;
            if (!audio) return;
            if (playing) audio.pause();
            else void audio.play().catch(() => undefined);
          }}
          className="min-h-14 rounded-2xl bg-brand-600 px-6 text-lg font-bold text-white hover:bg-brand-700 disabled:opacity-40"
          aria-label={playing ? "توقف صدا" : "پخش صدا"}
        >
          {playing ? "توقف" : "پخش صدا"}
        </button>
        <p className="text-sm text-slate-500">{asset.altTextFa}</p>
      </div>
    );
  }

  if (asset.kind === "drawing") {
    return (
      <MocaDrawingCanvas
        instruction={drawingInstruction ?? asset.textFa}
        allowErase
        allowUndo
        disabled={disabled}
        onCapture={(drawing) => onResponse?.({ answered: true, drawing })}
      />
    );
  }

  if (asset.kind === "point-connection") {
    if (!asset.points?.length) {
      return <p className="rounded-2xl bg-slate-50 p-5 text-base text-slate-500">نقاط اتصال این محرک تعریف نشده‌اند.</p>;
    }
    return (
      <MocaPointConnection
        points={asset.points}
        disabled={disabled}
        onComplete={(result) => onResponse?.({ answered: true, pointOrder: result.order })}
      />
    );
  }

  // text
  return (
    <div className="flex min-h-44 items-center justify-center rounded-2xl bg-slate-950 p-6 text-white">
      <p className="text-center text-2xl font-bold leading-relaxed sm:text-3xl" aria-live="polite">
        {asset.textFa ?? "محتوای نمایشی — فاقد اعتبار بالینی"}
      </p>
    </div>
  );
}
