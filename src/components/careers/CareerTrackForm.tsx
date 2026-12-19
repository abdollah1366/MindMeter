"use client";

import Link from "next/link";
import { useActionState } from "react";
import { trackCareerApplication, type TrackState } from "@/server/careers";

const inputCls =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

/** فرم عمومی پیگیری درخواست با کد پیگیری؛ فقط وضعیت ساده‌شده نمایش داده می‌شود. */
export default function CareerTrackForm() {
  const [state, action, pending] = useActionState<TrackState, FormData>(trackCareerApplication, {});
  const r = state.result;

  return (
    <div className="space-y-4">
      <form action={action} noValidate className="space-y-3">
        <label htmlFor="career-track-code" className="block text-sm font-bold text-slate-700">
          کد پیگیری درخواست
        </label>
        <p id="career-track-help" className="text-xs leading-6 text-slate-500">
          کدی که پس از ثبت درخواست دریافت کرده‌اید (نمونه: MM-AB12C-DE34F). کد قدیمی (reference) نیز پذیرفته می‌شود.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            id="career-track-code"
            name="code"
            required
            maxLength={40}
            dir="ltr"
            autoComplete="off"
            spellCheck={false}
            aria-describedby="career-track-help"
            aria-invalid={state.error ? true : undefined}
            placeholder="MM-XXXXX-XXXXX"
            className={inputCls + " flex-1 font-mono tracking-wider sm:max-w-xs"}
          />
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-brand-700 disabled:opacity-60"
          >
            {pending ? "در حال پیگیری…" : "پیگیری وضعیت"}
          </button>
        </div>
      </form>

      {state.error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm leading-7 text-rose-800">
          {state.error}
        </div>
      )}

      {state.ok && r && (
        <section
          aria-live="polite"
          aria-label="وضعیت درخواست"
          className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500">موقعیت</p>
              <h2 className="mt-0.5 text-base font-extrabold text-slate-900">{r.positionTitle}</h2>
              <p className="mt-1 text-xs text-slate-500">
                کد پیگیری:{" "}
                <span dir="ltr" className="rounded bg-surface px-1.5 py-0.5 font-mono font-bold tracking-wider text-slate-700">
                  {r.trackingCode}
                </span>
              </p>
            </div>
            <span className="rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-extrabold text-brand-800">
              {r.statusLabel}
            </span>
          </div>
          <p className="mt-3 rounded-2xl bg-surface p-3 text-sm leading-7 text-slate-600">{r.statusDescription}</p>
          <dl className="mt-3 grid gap-2 text-xs text-slate-500 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-100 bg-white p-3">
              <dt className="font-bold text-slate-600">تاریخ ثبت</dt>
              <dd className="mt-0.5">{r.submittedAt}</dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-white p-3">
              <dt className="font-bold text-slate-600">آخرین به‌روزرسانی</dt>
              <dd className="mt-0.5">{r.updatedAt}</dd>
            </div>
          </dl>
          <p className="mt-3 text-[11px] leading-6 text-slate-400">
            برای مشاهده‌ی جزئیات کامل به پرتال همکاری وارد شوید. امتیازها، تحلیل‌ها و یادداشت‌های داخلی هرگز در این صفحه نمایش داده نمی‌شوند.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/careers/my" className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700">
              ورود به پرتال همکاری
            </Link>
            <Link href="/careers/support" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:border-brand-300">
              فرم همکاری پشتیبانی
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
