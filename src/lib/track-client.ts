/** ارسال بازدید یا رویداد به /api/track (بدون کوکی؛ «Do Not Track» رعایت می‌شود) */

const lastTestEvent = new Map<string, number>();
const TEST_EVENT_DEDUPE_MS = 2000;

/**
 * جلوگیری از ثبت تکراری رویدادهای تست بر اثر دوبار کلیک یا مسابقه‌ی رندر در رانرها.
 * خروجی false یعنی همین فراخوانی تکراری است و نباید ارسال شود. رویدادهای view
 * مشمول این محدودیت نیستند (در Analytics جدا از مسیرهای تکراری محافظت می‌شوند).
 */
export function claimTestEvent(kind: string, ref: string | undefined, now = Date.now()): boolean {
  if (kind === "view") return true;
  const key = `${kind}:${ref ?? ""}`;
  const prev = lastTestEvent.get(key);
  if (prev !== undefined && now - prev < TEST_EVENT_DEDUPE_MS) return false;
  lastTestEvent.set(key, now);
  return true;
}

export function track(kind: "view" | "test_start" | "test_complete", extra: { ref?: string } = {}) {
  if (typeof window === "undefined") return;
  if (navigator.doNotTrack === "1" || /^\/care(\/|$)/.test(window.location.pathname)) return;
  if (!claimTestEvent(kind, extra.ref)) return;
  const params = new URLSearchParams(window.location.search);
  const payload = JSON.stringify({
    kind,
    path: window.location.pathname,
    referrer: kind === "view" ? document.referrer : undefined,
    source: params.get("utm_source") ?? undefined,
    ...extra,
  });
  try {
    if (navigator.sendBeacon?.(new URL("/api/track", window.location.origin), new Blob([payload], { type: "text/plain" }))) return;
  } catch {}
  fetch("/api/track", { method: "POST", body: payload, keepalive: true }).catch(() => {});
}
