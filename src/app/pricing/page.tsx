import type { Metadata } from "next";
import Link from "next/link";
import { getVisibleTests } from "@/lib/tests-service";
import { testPrices } from "@/lib/test-pricing";
import { CLINICIAN_PLAN_LIST } from "@/lib/clinician-plans";
import { ensurePlans, planFeatures, TRIAL_ACTIVE_DAYS, TRIAL_DAYS, TRIAL_TEST_QUOTA } from "@/lib/subscriptions";
import { commissionPercent, MIN_PAYOUT } from "@/lib/wallet";
import { formatToman } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";

export const metadata: Metadata = {
  title: "سیاست قیمت‌گذاری",
  description:
    "سیاست قیمت‌گذاری مایندمتر: قیمت تست‌ها، اشتراک متخصصان، سهمیه‌ی تست، بسته‌های اعتبار اضافه، ویزیت، دوره و کمیسیون سایت.",
};

const PRINCIPLES = [
  {
    title: "قیمت شفاف به تومان",
    text: "همه‌ی مبالغ به تومان نمایش داده می‌شوند و پیش از پرداخت، مبلغ نهایی و مدت اعتبار مشخص است.",
  },
  {
    title: "بدون هزینه‌ی پنهان",
    text: "هیچ مبلغی خارج از قیمت اعلام‌شده از کاربر گرفته نمی‌شود؛ هزینه‌ی درگاه نیز در مبلغ نهایی لحاظ شده است.",
  },
  {
    title: "تمدید منصفانه",
    text: "با تمدید زودهنگام، روزهای باقی‌مانده‌ی اشتراک از بین نمی‌رود و به انتهای اعتبار اضافه می‌شود.",
  },
  {
    title: "تغییر قیمت بدون اثر گذشته",
    text: "تغییر قیمت‌ها فقط روی خریدهای بعدی اثر دارد و پرداخت‌ها و بسته‌های قبلی را تغییر نمی‌دهد.",
  },
];

export default async function PricingPage() {
  const [plans, prices, tests, commission] = await Promise.all([
    ensurePlans(),
    testPrices(),
    getVisibleTests(),
    commissionPercent(),
  ]);
  const paidTests = Object.values(prices).filter((price) => price > 0).length;
  const freeTests = Math.max(0, tests.length - paidTests);

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      <section className="overflow-hidden rounded-3xl border border-brand-100 bg-gradient-to-l from-brand-50 via-white to-calm-50 p-6 sm:p-10">
        <span className="rounded-full bg-brand-600 px-3 py-1 text-xs font-bold text-white">شفاف و بدون هزینه‌ی پنهان</span>
        <h1 className="mt-4 text-3xl font-extrabold leading-tight text-ink sm:text-4xl">سیاست قیمت‌گذاری مایندمتر</h1>
        <p className="mt-3 max-w-2xl text-sm leading-8 text-slate-600 sm:text-base">
          در این صفحه همه‌ی اجزای قیمت‌گذاری یک‌جا آمده است: تست‌های روانشناسی، اشتراک متخصصان و سهمیه‌ی تست،
          بسته‌های اعتبار اضافه، ویزیت آنلاین، دوره‌های آموزشی و کمیسیون سایت.
        </p>
        <div className="mt-6 flex flex-wrap gap-2 text-sm">
          <Link href="/subscriptions" className="rounded-xl bg-brand-600 px-5 py-2.5 font-bold text-white hover:bg-brand-700">
            مشاهده‌ی پلن‌های اشتراک
          </Link>
          <Link href="/tests" className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-slate-600 hover:text-brand-700">
            فهرست تست‌ها و قیمت‌ها
          </Link>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        {PRINCIPLES.map((item) => (
          <div key={item.title} className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-extrabold text-ink">{item.title}</h2>
            <p className="mt-2 text-sm leading-7 text-slate-500">{item.text}</p>
          </div>
        ))}
      </section>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-extrabold">۱. اشتراک متخصصان</h2>
            <p className="mt-1 text-sm text-slate-500">
              اشتراک، دسترسی به پروفایل حرفه‌ای، نوبت‌دهی، ویزیت صوتی/تصویری، پرونده‌ی مراجعان و سهمیه‌ی تست را یک‌جا ارائه می‌کند.
            </p>
          </div>
          <Link href="/subscriptions" className="text-sm text-brand-700 hover:underline">
            صفحه‌ی اشتراک ←
          </Link>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {plans.map((plan) => (
            <div key={plan.id} className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5">
              <p className="font-extrabold text-ink">{plan.name}</p>
              <p className="mt-2 text-2xl font-extrabold text-brand-700">{formatToman(plan.price)}</p>
              <p className="mt-1 text-xs text-slate-400">
                {toPersianDigits(plan.days)} روز · {toPersianDigits(plan.testQuota)} اجرای تست
              </p>
              <ul className="mt-3 flex-1 space-y-1.5 text-xs leading-6 text-slate-600">
                {planFeatures(plan).map((feature) => (
                  <li key={feature} className="flex gap-2">
                    <span className="text-emerald-600">✓</span>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-3 rounded-2xl bg-surface p-4 text-xs leading-6 text-slate-600">
          دوره‌ی آزمایشی {toPersianDigits(TRIAL_DAYS)} روزه و رایگان است و با فعالیت واقعی تا {toPersianDigits(TRIAL_ACTIVE_DAYS)} روز
          تمدید می‌شود. در دوره‌ی آزمایشی {toPersianDigits(TRIAL_TEST_QUOTA)} اجرای تست هدیه در نظر گرفته شده است.
        </p>
      </section>

      <section>
        <h2 className="text-2xl font-extrabold">۲. بسته‌های اعتبار تست اضافه</h2>
        <p className="mt-1 text-sm text-slate-500">
          سهمیه‌ی اشتراک پیش از بسته‌های اضافه مصرف می‌شود. بسته‌های اضافه تاریخ انقضا ندارند و برای همه‌ی متخصصان تأییدشده قابل خرید است.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {CLINICIAN_PLAN_LIST.map((plan) => (
            <div key={plan.kind} className={`rounded-3xl border bg-white p-5 ${plan.featured ? "border-brand-300" : "border-slate-200"}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-extrabold text-ink">{plan.title}</p>
                  <p className="mt-1 text-xs text-slate-500">{plan.subtitle}</p>
                </div>
                {plan.featured && <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700">پیشنهاد ویژه</span>}
              </div>
              <p className="mt-3 text-xl font-extrabold text-brand-700">{formatToman(plan.amount)}</p>
              <p className="mt-1 text-xs text-slate-400">
                {plan.totalTests === null ? "نامحدود" : `${toPersianDigits(plan.totalTests)} اجرای تست`}
                {plan.durationDays ? ` · ${toPersianDigits(plan.durationDays)} روز` : " · بدون انقضا"}
              </p>
              <ul className="mt-3 space-y-1.5 text-xs leading-6 text-slate-600">
                {plan.perks.map((perk) => (
                  <li key={perk}>✓ {perk}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          خرید بسته از صفحه‌ی{" "}
          <Link href="/panel/tests" className="text-brand-700 underline">
            تست‌های مراجعان
          </Link>{" "}
          انجام می‌شود.
        </p>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-2xl font-extrabold">۳. تست‌های روانشناسی برای عموم</h2>
        <p className="mt-2 text-sm leading-7 text-slate-600">
          قیمت هر تست جداگانه و توسط مدیر سایت تعیین می‌شود. تست‌های با قیمت صفر رایگان‌اند؛ برای تست‌های پولی، هر پرداخت
          یک بار اجرا و یک گزارش در پرونده‌ی کاربر ثبت می‌کند. قیمت نهایی پیش از شروع تست نمایش داده می‌شود.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-emerald-50 p-4">
            <p className="text-xs text-emerald-700">تست‌های رایگان</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-800">{toPersianDigits(freeTests)}</p>
          </div>
          <div className="rounded-2xl bg-amber-50 p-4">
            <p className="text-xs text-amber-700">تست‌های پولی</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-800">{toPersianDigits(paidTests)}</p>
            <p className="mt-1 text-[11px] text-amber-700">قیمت هر تست در صفحه‌ی همان تست</p>
          </div>
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-2xl font-extrabold">۴. ویزیت آنلاین و دوره‌های آموزشی</h2>
        <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-600">
          <li>• قیمت ویزیت را هر متخصص در پروفایل خود تعیین می‌کند و پیش از رزرو به مراجع نشان داده می‌شود.</li>
          <li>• قیمت دوره را مدرس تعیین می‌کند؛ دوره‌های رایگان با قیمت صفر ثبت می‌شوند.</li>
          <li>
            • سهم سایت از ویزیت و فروش دوره <b>{toPersianDigits(commission)}٪</b> است و بقیه به کیف پول متخصص اضافه می‌شود.
          </li>
          <li>• حداقل مبلغ تسویه از کیف پول {formatToman(MIN_PAYOUT)} است.</li>
          <li>• کمیسیون سایت توسط مدیر قابل تغییر است و تغییر آن روی تسویه‌های قبلی اثر ندارد.</li>
        </ul>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-2xl font-extrabold">۵. اعتبار هدیه و امتیاز باشگاه</h2>
        <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-600">
          <li>• با معرفی دوست، معرف ۵۰٬۰۰۰ تومان و دوست دعوت‌شده ۲۵٬۰۰۰ تومان اعتبار هدیه می‌گیرد.</li>
          <li>• اعتبار هدیه در خرید تست‌ها و دوره‌ها قابل استفاده است و قابل برداشت نقدی نیست.</li>
          <li>
            • بازی روزانه‌ی ذهن، امتیاز باشگاه می‌دهد؛ این امتیاز جدا از اعتبار تومانی است و در{" "}
            <Link href="/game" className="text-brand-700 underline">
              صفحه‌ی بازی
            </Link>{" "}
            و پروفایل نمایش داده می‌شود.
          </li>
        </ul>
      </section>

      <section className="rounded-3xl bg-brand-700 p-6 text-white sm:p-8">
        <h2 className="text-xl font-extrabold">پرسش یا ابهام در قیمت‌ها؟</h2>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-brand-100">
          اگر مبلغی با توضیحات این صفحه هم‌خوانی نداشت یا درباره‌ی صورت‌حساب سؤالی داشتید، پیش از پرداخت از پشتیبانی بپرسید.
        </p>
        <Link href="/support" className="mt-4 inline-block rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-brand-700 hover:bg-brand-50">
          تماس با پشتیبانی
        </Link>
      </section>
    </div>
  );
}
