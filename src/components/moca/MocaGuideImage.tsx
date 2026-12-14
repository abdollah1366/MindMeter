"use client";

import { useState } from "react";
import { interfaceImageById } from "@/lib/moca/multimedia";

/**
 * تصویر راهنمای رابط MoCA (فاز ۷): اگر فایل WebP تحویل نشده باشد، به‌جای تصویر خراب
 * یک جایگزین غیربالینی بزرگ و ساده (متن راهنمای فارسی) نشان می‌دهد.
 * نسبت ابعاد همیشه حفظ می‌شود و تصویر هرگز برش/رنگِ تحریف‌شده ندارد.
 */
export default function MocaGuideImage({
  assetId,
  eager = false,
  className = "",
}: {
  assetId: string;
  eager?: boolean;
  className?: string;
}) {
  const entry = interfaceImageById(assetId);
  const [failed, setFailed] = useState(false);
  if (!entry) return null;

  if (failed) {
    return (
      <div
        role="img"
        aria-label={entry.altTextFa ?? entry.fallbackTextFa ?? ""}
        className={`flex items-center justify-center rounded-3xl border border-brand-100 bg-brand-50 p-6 text-center ${className}`}
        style={{ aspectRatio: `${entry.width ?? 4} / ${entry.height ?? 3}` }}
      >
        <p className="text-xl font-bold leading-9 text-brand-800">{entry.fallbackTextFa ?? entry.altTextFa}</p>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={entry.filePath}
      alt={entry.altTextFa ?? ""}
      width={entry.width ?? undefined}
      height={entry.height ?? undefined}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onError={() => setFailed(true)}
      className={`h-auto w-full rounded-3xl object-contain ${className}`}
      style={{ aspectRatio: entry.width && entry.height ? `${entry.width} / ${entry.height}` : undefined }}
    />
  );
}
