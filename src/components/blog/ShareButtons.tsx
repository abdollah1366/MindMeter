"use client";

import { useState } from "react";

export default function ShareButtons({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const encodedUrl = encodeURIComponent(url);
  const encodedTitle = encodeURIComponent(title);

  return (
    <section className="no-print rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-bold text-slate-700">این مقاله را به اشتراک بگذارید</p>
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => void copy()}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-600 transition hover:border-brand-300 hover:text-brand-700"
          >
            {copied ? "کپی شد ✓" : "کپی لینک"}
          </button>
          <a
            href={`https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-sky-50 px-3 py-2 text-sky-700 transition hover:bg-sky-100"
          >
            تلگرام
          </a>
          <a
            href={`https://wa.me/?text=${encodedTitle}%20${encodedUrl}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-700 transition hover:bg-emerald-100"
          >
            واتساپ
          </a>
          <a
            href={`https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-slate-100 px-3 py-2 text-slate-700 transition hover:bg-slate-200"
          >
            X
          </a>
        </div>
      </div>
    </section>
  );
}
