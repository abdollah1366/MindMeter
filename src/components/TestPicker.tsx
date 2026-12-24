"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { matchesSearch } from "@/lib/search-text";

export type TestPickerItem = {
  slug: string;
  title: string;
  code?: string;
  englishTitle?: string;
  categoryTitle?: string;
};

const MAX_VISIBLE = 40;

/**
 * انتخاب‌گر تست با جستجو برای متخصص: فیلتر روی عنوان/کد/دسته‌بندی/عنوان انگلیسی،
 * گروه‌بندی بر اساس دسته‌بندی. مقدار انتخاب‌شده در فیلد مخفی با نام `name` ثبت می‌شود
 * تا اکشن‌های سرور بدون تغییر کار کنند.
 */
export default function TestPicker({
  name,
  tests,
  placeholder = "جستجو و انتخاب آزمون…",
  defaultValue = "",
}: {
  name: string;
  tests: TestPickerItem[];
  placeholder?: string;
  defaultValue?: string;
}) {
  const [selectedSlug, setSelectedSlug] = useState(defaultValue);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = tests.find((t) => t.slug === selectedSlug) ?? null;
  const filtered = useMemo(() => {
    const list = tests.filter((t) => matchesSearch(query, t.title, t.code, t.englishTitle, t.categoryTitle, t.slug));
    return list.slice(0, MAX_VISIBLE);
  }, [tests, query]);

  const groups = useMemo(() => {
    const map = new Map<string, TestPickerItem[]>();
    for (const t of filtered) {
      const key = t.categoryTitle || "سایر";
      const arr = map.get(key) ?? [];
      arr.push(t);
      map.set(key, arr);
    }
    return [...map.entries()];
  }, [filtered]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const choose = (t: TestPickerItem) => {
    setSelectedSlug(t.slug);
    setQuery("");
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative">
      <input type="hidden" name={name} value={selectedSlug} />
      <input
        type="text"
        value={open ? query : selected ? `${selected.code ? `${selected.code} — ` : ""}${selected.title}` : query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder={selected ? undefined : placeholder}
        aria-label={placeholder}
        autoComplete="off"
        className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-400"
      />
      {selected && !open && (
        <button
          type="button"
          aria-label="پاک‌کردن انتخاب"
          className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full px-2 text-slate-400 hover:text-rose-600"
          onClick={() => {
            setSelectedSlug("");
            setQuery("");
            setOpen(true);
          }}
        >
          ✕
        </button>
      )}
      {open && (
        <div className="absolute z-30 mt-1 max-h-72 w-full min-w-64 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
          {filtered.length === 0 ? (
            <p className="p-3 text-xs text-slate-500">آزمونی با این جستجو یافت نشد.</p>
          ) : (
            groups.map(([cat, items]) => (
              <div key={cat}>
                <p className="sticky top-0 bg-slate-50 px-3 py-1 text-[10px] font-extrabold text-slate-500">{cat}</p>
                {items.map((t) => (
                  <button
                    key={t.slug}
                    type="button"
                    onClick={() => choose(t)}
                    className={`block w-full px-3 py-2 text-right text-xs leading-5 hover:bg-brand-50 ${t.slug === selectedSlug ? "bg-brand-50 font-bold text-brand-800" : "text-slate-700"}`}
                  >
                    {t.code ? <span dir="ltr" className="font-mono font-bold text-brand-700">{t.code}</span> : null}{t.code ? " — " : ""}{t.title}
                    {t.categoryTitle ? <span className="text-slate-400"> · {t.categoryTitle}</span> : null}
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
