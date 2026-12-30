"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { logout } from "@/server/auth";

const links = [
  { href: "/tests", label: "همه‌ی تست‌ها" },
  { href: "/speech", label: "ارزیابی گفتار" },
  { href: "/tests/m-chat-rf", label: "تست اوتیسم کودکان" },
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
  { href: "/subscriptions", label: "اشتراک متخصصان" },
  { href: "/pricing", label: "سیاست قیمت‌گذاری" },
];

type NavLink = { href: string; label: string; icon?: string };

export default function Header({
  userLabel,
  extraLinks = [],
  quickLinks = [],
  role = null,
}: {
  userLabel: string | null;
  extraLinks?: NavLink[];
  quickLinks?: NavLink[];
  role?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const closeAccount = () => setAccountOpen(false);
  const mobile = [...links, ...mobileOnly, ...extraLinks];
  const isClinician = role === "PSYCHOLOGIST" || role === "PHYSICIAN";
  const primary = !userLabel
    ? { href: "/tests", label: "شروع تست" }
    : role === "ADMIN"
      ? { href: "/admin", label: "مدیریت" }
      : isClinician
        ? { href: "/panel", label: "پنل متخصص" }
        : { href: "/tests", label: "شروع تست" };

  // بستن منو با تغییر مسیر
  useEffect(() => {
    setOpen(false);
    setAccountOpen(false);
  }, [pathname]);

  // بستن منو با دکمه‌های مرورگر و پیمایش داخلی صفحه (تغییر hash بدون تغییر pathname)
  useEffect(() => {
    const close = () => setAccountOpen(false);
    window.addEventListener("popstate", close);
    window.addEventListener("hashchange", close);
    return () => {
      window.removeEventListener("popstate", close);
      window.removeEventListener("hashchange", close);
    };
  }, []);

  // بستن منوی حساب با کلیک بیرون یا Escape
  useEffect(() => {
    if (!accountOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!accountRef.current?.contains(event.target as Node)) setAccountOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAccountOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [accountOpen]);

  return (
    <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/95 max-lg:flex max-lg:max-h-dvh max-lg:flex-col lg:backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl shrink-0 items-center justify-between gap-3 px-4 py-3">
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
            <div ref={accountRef} className="relative">
              <button
                type="button"
                aria-label="حساب کاربری"
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen((v) => !v)}
                className="flex cursor-pointer items-center gap-1 rounded-xl border border-brand-200 px-4 py-2 text-sm text-brand-700 transition hover:bg-brand-50"
              >
                <span className="max-w-32 truncate">{userLabel}</span>
                <span aria-hidden="true" className={`text-[10px] transition ${accountOpen ? "rotate-180" : ""}`}>▾</span>
              </button>
              {accountOpen && (
                <div
                  role="menu"
                  // هر کلیک روی گزینه‌ها (حتی اگر مسیر عوض نشود) منو را می‌بندد.
                  onClickCapture={(event) => {
                    // فقط لینک‌ها منو را می‌بندند؛ بستن منو روی دکمه‌ی خروج فرم را قبل از ثبت حذف می‌کند
                    if ((event.target as HTMLElement).closest("a")) setAccountOpen(false);
                  }}
                  className="absolute end-0 z-30 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
                >
                  <Link
                    href="/my-results"
                    onClick={closeAccount}
                    className="block px-4 py-2 text-sm text-slate-700 hover:bg-brand-50 hover:text-brand-700"
                  >
                    پرونده‌ی من
                  </Link>
                  {extraLinks.map((l) => (
                    <Link
                      key={l.href}
                      href={l.href}
                      onClick={closeAccount}
                      className="block px-4 py-2 text-sm text-slate-700 hover:bg-brand-50 hover:text-brand-700"
                    >
                      {l.label}
                    </Link>
                  ))}
                  <div className="my-1 border-t border-slate-100" />
                  <form action={logout}>
                    <button
                      type="submit"
                      className="block w-full px-4 py-2 text-start text-sm text-rose-600 hover:bg-rose-50"
                    >
                      خروج از حساب
                    </button>
                  </form>
                </div>
              )}
            </div>
          ) : (
            <Link
              href="/login"
              className="whitespace-nowrap rounded-xl border border-brand-200 px-4 py-2 text-sm text-brand-700 hover:bg-brand-50"
            >
              ورود / ثبت‌نام
            </Link>
          )}
          <Link href={primary.href} className="whitespace-nowrap rounded-xl bg-brand-600 px-4 py-2 text-sm text-white hover:bg-brand-700">
            {primary.label}
          </Link>
        </div>

        <button
          className="shrink-0 rounded-lg p-2 text-slate-600 lg:hidden"
          aria-label="منو"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "✕" : "☰"}
        </button>
      </div>

      {userLabel && quickLinks.length > 0 && (
        <div className="hidden border-t border-slate-100 bg-surface/70 lg:block">
          <div className="mx-auto flex max-w-6xl items-center gap-1.5 overflow-x-auto px-4 py-1.5 text-xs">
            <span className="shrink-0 pe-1 text-slate-400">دسترسی سریع:</span>
            {quickLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-slate-600 transition hover:border-brand-300 hover:text-brand-700"
              >
                {l.icon ? `${l.icon} ` : ""}
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      )}

      {open && (
        /* منوی موبایل داخل ارتفاع قابل‌مشاهده‌ی صفحه می‌ماند و مستقل اسکرول می‌شود تا گزینه‌های پایین (و خروج) همیشه در دسترس باشند. */
        <nav className="min-h-0 shrink overflow-y-auto overscroll-contain border-t border-slate-100 bg-white px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden">
          {userLabel ? (
            <div className="mb-2 rounded-xl bg-surface p-3">
              <p className="text-xs text-slate-500">وارد شده به عنوان</p>
              <p className="mt-0.5 font-bold text-brand-700">{userLabel}</p>
            </div>
          ) : (
            <Link href="/login" onClick={() => setOpen(false)} className="block py-3 font-bold text-brand-700">
              ورود / ثبت‌نام
            </Link>
          )}

          {userLabel && quickLinks.length > 0 && (
            <div className="mb-2">
              <p className="pb-1 text-[11px] text-slate-400">دسترسی سریع</p>
              <div className="grid grid-cols-2 gap-1.5">
                {quickLinks.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:border-brand-300 hover:text-brand-700"
                  >
                    {l.icon ? `${l.icon} ` : ""}
                    {l.label}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {mobile.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="block py-3 text-slate-700">
              {l.label}
            </Link>
          ))}

          {userLabel && (
            <form action={logout} className="border-t border-slate-100 pt-2">
              <button type="submit" className="w-full rounded-xl bg-rose-50 py-2.5 text-sm font-bold text-rose-700">
                خروج از حساب
              </button>
            </form>
          )}
        </nav>
      )}
    </header>
  );
}
