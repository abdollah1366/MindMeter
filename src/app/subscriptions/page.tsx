import type { Metadata } from "next";
import Link from "next/link";
import PlanActions from "@/components/subscription/PlanActions";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";
import { ensurePlans, planFeatures, subscriptionState, TRIAL_ACTIVE_DAYS, TRIAL_DAYS } from "@/lib/subscriptions";
import { formatToman } from "@/lib/tehran-time";
import { balanceOf } from "@/lib/wallet";

export const metadata: Metadata = {
  title: "اشتراک متخصصان",
  description: "اشتراک روانشناسان و پزشکان مایندمتر؛ دو هفته آزمایشی رایگان و تمدید تا یک ماه با فعالیت.",
};

const ACTIVITY = [
  { key: "visits", label: "ویزیت آنلاین انجام‌شده" },
  { key: "referrals", label: "پذیرش درخواست مشاوره" },
  { key: "grants", label: "اشتراک پرونده توسط مراجع" },
  { key: "courses", label: "فروش دوره‌ی آموزشی" },
] as const;

export default async function SubscriptionsPage() {
  const plans = await ensurePlans();
  const user = await getCurrentUser();
  const profile = user ? await db.clinicianProfile.findUnique({ where: { userId: user.id } }) : null;
  const clinician = profile?.status === "APPROVED" ? profile : null;
  const state = clinician ? await subscriptionState(clinician.id) : null;
  const balance = clinician ? await balanceOf(clinician.id) : 0;

  return (
    <div className="mx-auto max-w-5xl">
      <section className="overflow-hidden rounded-3xl border border-brand-100 bg-gradient-to-l from-brand-50 via-white to-calm-50 p-6 sm:p-10">
        <span className="rounded-full bg-brand-600 px-3 py-1 text-xs font-bold text-white">برای روانشناسان و پزشکان</span>
        <h1 className="mt-4 text-3xl font-extrabold leading-tight text-ink sm:text-4xl">اشتراک متخصصان مایندمتر</h1>
        <p className="mt-3 max-w-2xl text-sm leading-8 text-slate-600 sm:text-base">
          پروفایل حرفه‌ای، پذیرش نوبت آنلاین، ویزیت صوتی و تصویری، پرونده‌ی مراجعان، ارسال تست و فروش دوره — همه در یک اشتراک.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-brand-200 bg-white/80 p-4">
            <p className="text-2xl font-extrabold text-brand-700">{toPersianDigits(TRIAL_DAYS)} روز رایگان</p>
            <p className="mt-1 text-xs leading-6 text-slate-500">به‌صورت خودکار برای هر متخصص تأییدشده فعال می‌شود؛ بدون نیاز به کارت بانکی.</p>
          </div>
          <div className="rounded-2xl border border-calm-200 bg-white/80 p-4">
            <p className="text-2xl font-extrabold text-calm-700">تا {toPersianDigits(TRIAL_ACTIVE_DAYS)} روز رایگان</p>
            <p className="mt-1 text-xs leading-6 text-slate-500">
              اگر در دوره‌ی آزمایشی فعالیت واقعی داشته باشید (ویزیت، پذیرش ارجاع، اشتراک پرونده یا فروش دوره)، دوره تا یک ماه تمدید می‌شود.
            </p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-2 text-sm">
          {clinician ? (
            <>
              <Link href="#plans" className="rounded-xl bg-brand-600 px-5 py-2.5 font-bold text-white hover:bg-brand-700">
                انتخاب و تمدید اشتراک
              </Link>
              <Link href="/panel/subscription" className="rounded-xl border border-brand-200 bg-white px-5 py-2.5 text-brand-700 hover:bg-brand-50">
                وضعیت اشتراک من
              </Link>
            </>
          ) : user ? (
            <Link href="/clinician/apply" className="rounded-xl bg-brand-600 px-5 py-2.5 font-bold text-white hover:bg-brand-700">
              درخواست عضویت متخصص
            </Link>
          ) : (
            <Link href="/login?next=/subscriptions" className="rounded-xl bg-brand-600 px-5 py-2.5 font-bold text-white hover:bg-brand-700">
              ورود / ثبت‌نام متخصص
            </Link>
          )}
          <Link href="/clinicians" className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-slate-600 hover:text-brand-700">
            فهرست متخصصان
          </Link>
        </div>
      </section>

      {clinician && state && (
        <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-extrabold">وضعیت اشتراک شما</h2>
              <p className="mt-1 text-sm text-slate-500">
                {state.active
                  ? `${state.trial ? "دوره‌ی آزمایشی" : "اشتراک فعال"} — ${toPersianDigits(state.daysLeft)} روز باقی‌مانده`
                  : "اشتراک فعالی ندارید؛ پذیرش نوبت جدید متوقف است."}
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                state.active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
              }`}
            >
              {state.active ? (state.trial ? "آزمایشی" : "فعال") : "منقضی"}
            </span>
          </div>
          <div className="mt-4 grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
            {ACTIVITY.map((a) => {
              const count = state.activity[a.key];
              return (
                <div key={a.key} className={`rounded-xl border p-3 ${count > 0 ? "border-emerald-200 bg-emerald-50/60" : "border-slate-200 bg-surface"}`}>
                  <p className="font-medium text-slate-700">{a.label}</p>
                  <p className={`mt-1 font-bold ${count > 0 ? "text-emerald-700" : "text-slate-400"}`}>
                    {count > 0 ? `✓ ${toPersianDigits(count)} مورد` : "هنوز ثبت نشده"}
                  </p>
                </div>
              );
            })}
          </div>
          {state.trial && !state.extended && (
            <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-900">
              با ثبت اولین فعالیت، دوره‌ی آزمایشی شما به‌صورت خودکار تا {toPersianDigits(TRIAL_ACTIVE_DAYS)} روز تمدید می‌شود.
            </p>
          )}
          {state.extended && (
            <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs leading-6 text-emerald-800">
              ✓ دوره‌ی آزمایشی شما به دلیل فعالیت، تا {toPersianDigits(TRIAL_ACTIVE_DAYS)} روز تمدید شده است.
            </p>
          )}
          {state.subscription && (
            <p className="mt-2 text-xs text-slate-400">اعتبار تا {formatJalali(state.subscription.endsAt)}</p>
          )}
        </section>
      )}

      <section id="plans" className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-extrabold">پلن‌های اشتراک</h2>
            <p className="mt-1 text-sm text-slate-500">پرداخت آنلاین یا از موجودی کیف پول؛ تمدید زودهنگام روزهای باقی‌مانده را از بین نمی‌برد.</p>
          </div>
          {clinician && <p className="text-xs text-slate-500">موجودی کیف پول: <span className="font-bold text-brand-700">{formatToman(balance)}</span></p>}
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {plans.map((plan) => {
            const features = planFeatures(plan);
            return (
              <div key={plan.id} className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5">
                <p className="font-extrabold text-ink">{plan.name}</p>
                <p className="mt-2 text-2xl font-extrabold text-brand-700">{formatToman(plan.price)}</p>
                <p className="mt-1 text-xs text-slate-400">
                  برای {toPersianDigits(plan.days)} روز · {toPersianDigits(plan.testQuota)} اجرای تست برای مراجعان
                </p>
                {plan.description && <p className="mt-2 text-xs leading-6 text-slate-500">{plan.description}</p>}
                <ul className="mt-4 flex-1 space-y-2 text-xs leading-6 text-slate-600">
                  {features.map((f) => (
                    <li key={f} className="flex gap-2">
                      <span className="text-emerald-600">✓</span>
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                {clinician ? (
                  <PlanActions planId={plan.id} price={plan.price} priceLabel={formatToman(plan.price)} balance={balance} />
                ) : (
                  <Link
                    href={user ? "/clinician/apply" : "/login?next=/subscriptions"}
                    className="mt-5 block rounded-xl bg-brand-600 px-4 py-2.5 text-center text-sm font-bold text-white hover:bg-brand-700"
                  >
                    {user ? "درخواست عضویت متخصص" : "ورود برای خرید"}
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-10 rounded-3xl border border-brand-200 bg-brand-50/40 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-extrabold">سیاست قیمت‌گذاری به زبان ساده</h2>
            <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-600">
              <li>• قیمت همه‌ی پلن‌ها به تومان و بدون هزینه‌ی پنهان است.</li>
              <li>• هر پلن شامل سهمیه‌ی مشخصی اجرای تست برای مراجعان است؛ جزئیات در کارت هر پلن آمده است.</li>
              <li>• اگر سهمیه‌ی اشتراک تمام شود، می‌توانید «بسته‌های اعتبار اضافه» را جداگانه تهیه کنید.</li>
              <li>• تمدید زودهنگام، روزهای باقی‌مانده را از بین نمی‌برد و به انتهای اعتبار اضافه می‌شود.</li>
            </ul>
          </div>
          <Link href="/pricing" className="shrink-0 rounded-xl border border-brand-300 bg-white px-4 py-2 text-sm font-bold text-brand-700 hover:bg-brand-50">
            مشاهده‌ی سیاست کامل
          </Link>
        </div>
      </section>

      <section className="mt-10 grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border border-slate-200 bg-white p-6">
          <h2 className="font-extrabold">شرایط دوره‌ی آزمایشی</h2>
          <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-600">
            <li>• {toPersianDigits(TRIAL_DAYS)} روز اول برای هر متخصص تأییدشده رایگان است.</li>
            <li>• اگر در این مدت حداقل یکی از فعالیت‌های بالا ثبت شود، دوره تا {toPersianDigits(TRIAL_ACTIVE_DAYS)} روز تمدید می‌شود.</li>
            <li>• تمدید خودکار است و نیازی به درخواست ندارد.</li>
            <li>• بعد از پایان دوره، نوبت‌های ثبت‌شده‌ی قبلی برگزار می‌شوند؛ فقط پذیرش نوبت جدید متوقف می‌شود.</li>
          </ul>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-6">
          <h2 className="font-extrabold">پرداخت و تمدید</h2>
          <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-600">
            <li>• پرداخت آنلاین با زرین‌پال یا پرداخت از موجودی کیف پول انجام می‌شود.</li>
            <li>• اگر اشتراک فعال داشته باشید، روزهای پلن جدید به انتهای اعتبار فعلی اضافه می‌شود.</li>
            <li>• صورت‌حساب و تاریخ اعتبار در <Link href="/panel/subscription" className="text-brand-700 underline">صفحه‌ی اشتراک من</Link> قابل مشاهده است.</li>
            <li>• برای سؤال یا مشکل پرداخت از <Link href="/support" className="text-brand-700 underline">پشتیبانی</Link> کمک بگیرید.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
