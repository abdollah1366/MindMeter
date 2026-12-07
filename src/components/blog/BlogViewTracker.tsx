"use client";

import { useEffect } from "react";

/** یک بازدید در هر نشست مرورگر ثبت می‌کند تا رفرش‌های پشت‌سرهم آمار را باد نکند. */
export default function BlogViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    const key = `mm-blog-view:${slug}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // اگر ذخیره‌سازی مرورگر در دسترس نبود، بازدید ثبت می‌شود.
    }
    void fetch("/api/blog/view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug }),
      keepalive: true,
    }).catch(() => {});
  }, [slug]);

  return null;
}
