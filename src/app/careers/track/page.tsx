import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import CareerTrackForm from "@/components/careers/CareerTrackForm";

export const metadata: Metadata = {
  title: "پیگیری درخواست همکاری با کد پیگیری",
  description:
    "وضعیت ساده‌شده‌ی درخواست همکاری مایندمتر را با کد پیگیری ببینید. برای جزئیات بیشتر وارد پرتال همکاری شوید.",
};

export default async function CareerTrackPage() {
  // اگر کاربر وارد شده باشد، پیشنهاد ورود به پرتال نمایش داده می‌شود؛ اما پیگیری با کد برای عموم آزاد است.
  const user = await getCurrentUser().catch(() => null);

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-6">
      <nav aria-label="مسیر صفحه" className="text-xs text-slate-500">
        <Link href="/careers" className="hover:text-brand-700 hover:underline">
          فرصت‌های همکاری
        </Link>
        <span className="mx-1.5" aria-hidden="true">
          /
        </span>
        <span className="text-slate-700">پیگیری درخواست</span>
      </nav>

      <header className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <p className="text-xs font-bold text-brand-700">پرتال همکاری مایندمتر</p>
        <h1 className="mt-1 text-2xl font-extrabold text-slate-900">پیگیری درخواست با کد پیگیری</h1>
        <p className="mt-2 text-sm leading-7 text-slate-600">
          کد پیگیری خود را وارد کنید تا وضعیت ساده‌شده‌ی درخواست را ببینید. این صفحه فقط وضعیت عمومی، عنوان موقعیت و تاریخ‌ها را نمایش می‌دهد؛
          امتیازها، تحلیل‌های هوشمند و یادداشت‌های داخلی محرمانه‌اند و نمایش داده نمی‌شوند.
        </p>
        {user && (
          <p className="mt-3 rounded-2xl border border-brand-100 bg-brand-50 p-3 text-xs leading-6 text-brand-900">
            وارد حساب خود شده‌اید؛ برای دیدن همه‌ی درخواست‌ها، پیش‌نویس‌ها، دعوت‌ها و پیام‌ها به{" "}
            <Link href="/careers/my" className="font-extrabold underline">
              پرتال درخواست‌های من
            </Link>{" "}
            بروید.
          </p>
        )}
      </header>

      <section aria-label="فرم پیگیری" className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <CareerTrackForm />
      </section>

      <p className="text-center text-[11px] leading-6 text-slate-400">
        درخواست‌های ثبت‌شده پیش از راه‌اندازی حساب کاربری نیز با کد پیگیری قدیمی (reference) قابل پیگیری هستند.
      </p>
    </div>
  );
}
