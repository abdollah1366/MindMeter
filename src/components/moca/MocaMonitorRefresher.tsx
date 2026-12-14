"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** تازه‌سازی دوره‌ای صفحه‌ی پایش زنده (فاز ۷) — فقط در حالت واقعی فعال است. */
export default function MocaMonitorRefresher({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!enabled) return;
    const t = window.setInterval(() => router.refresh(), 5000);
    return () => window.clearInterval(t);
  }, [enabled, router]);
  return null;
}
