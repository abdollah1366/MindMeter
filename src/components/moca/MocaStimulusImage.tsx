"use client";

import { useState } from "react";

/**
 * تصویر محرک آزمایشی از مسیر امن جلسه (فاز ۱۰).
 * بدون sessionId چیزی نمایش داده نمی‌شود (دمو بدون فایل خصوصی کار می‌کند).
 * alt عمداً عمومی است تا نام/پاسخ درست از دسترس‌پذیری هم فاش نشود.
 */
export default function MocaStimulusImage({
  token,
  sessionId,
  className = "",
}: {
  token: string;
  sessionId?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!sessionId || failed) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/moca/stimulus/${token}?sessionId=${encodeURIComponent(sessionId)}`}
      alt="تصویر محرک"
      loading="eager"
      decoding="async"
      onError={() => setFailed(true)}
      className={`h-auto w-full rounded-2xl object-contain ${className}`}
    />
  );
}
