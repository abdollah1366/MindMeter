"use client";

import { useState, type ReactNode } from "react";

export type ConnersReportTab = { key: string; label: string; content: ReactNode };

/** تب‌های گزارش کانرز؛ در چاپ همه بخش‌ها نمایش داده می‌شوند */
export default function ConnersReportTabs({ tabs }: { tabs: ConnersReportTab[] }) {
  const [active, setActive] = useState(tabs[0]?.key ?? "");
  return (
    <div className="mt-6">
      <div className="no-print flex flex-wrap gap-1.5 border-b border-slate-200 pb-3" role="tablist" aria-label="بخش‌های گزارش">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={active === t.key}
            onClick={() => setActive(t.key)}
            className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
              active === t.key ? "bg-brand-600 text-white" : "bg-surface text-slate-600 hover:bg-brand-50 hover:text-brand-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t, i) => (
        <section
          key={t.key}
          role="tabpanel"
          aria-label={t.label}
          className={`${active === t.key ? "" : "hidden print:block"} ${i > 0 ? "print:break-before-page" : ""}`}
        >
          {t.content}
        </section>
      ))}
    </div>
  );
}
