"use client";

import Link from "next/link";
import { useState } from "react";

const links = [
  { href: "/tests", label: "همه‌ی تست‌ها" },
  { href: "/speech", label: "ارزیابی گفتار" },
  { href: "/clinicians", label: "متخصصان" },
  { href: "/academy", label: "آکادمی" },
  { href: "/careers", label: "فرصت‌های همکاری" },
  { href: "/blog", label: "مقالات" },
];
/** فقط در منوی موبایل (در نسخه‌ی دسکتاپ در پانویس هستند) */
const mobileOnly = [
  { href: "/#categories", label: "دسته‌بندی‌ها" },
  { href: "/support", label: "پشتیبانی و سوالات متداول" },
  { href: "/about", label: "درباره ما" },
];

type NavLink = { href: string; label: string };

export default function Header({ userLabel, extraLinks = [] }: { userLabel: string | null; extraLinks?: NavLink[] }) {
  const [open, setOpen] = useState(false);
  const mobile = [...links, ...mobileOnly, ...extraLinks];

  return (
    <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex shrink-0 items-center gap-2 text-xl font-extrabold text-brand-600">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-600 via-calm-700 to-accent-600 text-base text-white">
            م
          </span>
          مایندمتر
        </Link>

        <nav className="hidden items-center gap-3 whitespace-nowrap text-[13px] text-slate-600 lg:flex xl:gap-5 xl:text-sm">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="whitespace-nowrap hover:text-brand-600">
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden shrink-0 items-center gap-2 lg:flex">
          {userLabel ? (
            <details className="relative">
              <summary
                aria-label="حساب کاربری"
                className="flex cursor-pointer list-none items-center gap-1 rounded-xl border border-brand-200 px-4 py-2 text-sm text-brand-700 hover:bg-brand-50 [&::-webkit-details-marker]:hidden"
              >
                <span className="max-w-32 truncate">{userLabel}</span>
                <span aria-hidden="true" className="text-[10px]">▾</span>
              </summary>
              <div className="absolute end-0 z-30 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                <Link href="/my-results" className="block px-4 py-2 text-sm text-slate-700 hover:bg-brand-50 hover:text-brand-700">
                  پرونده‌ی من
                </Link>
                {extraLinks.map((l) => (
                  <Link key={l.href} href={l.href} className="block px-4 py-2 text-sm text-slate-700 hover:bg-brand-50 hover:text-brand-700">
                    {l.label}
                  </Link>
                ))}
              </div>
            </details>
          ) : (
            <Link href="/login" className="whitespace-nowrap rounded-xl border border-brand-200 px-4 py-2 text-sm text-brand-700 hover:bg-brand-50">
              ورود / ثبت‌نام
            </Link>
          )}
          <Link href="/tests" className="whitespace-nowrap rounded-xl bg-brand-600 px-4 py-2 text-sm text-white hover:bg-brand-700">
            شروع تست
          </Link>
        </div>

        <button
          className="shrink-0 rounded-lg p-2 text-slate-600 lg:hidden"
          aria-label="منو"
          onClick={() => setOpen(!open)}
        >
          {open ? "✕" : "☰"}
        </button>
      </div>

      {open && (
        <nav className="border-t border-slate-100 bg-white px-4 py-2 lg:hidden">
          <Link href={userLabel ? "/my-results" : "/login"} onClick={() => setOpen(false)} className="block py-3 font-bold text-brand-700">
            {userLabel ?? "ورود / ثبت‌نام"}
          </Link>
          {mobile.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="block py-3 text-slate-700">
              {l.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
