import type { Metadata } from "next";
import Link from "next/link";
import PlanActions from "@/components/subscription/PlanActions";
import { requireClinician } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";
import { ensurePlans, planFeatures, subscriptionState, subscriptionTestCredit, TRIAL_ACTIVE_DAYS, TRIAL_DAYS } from "@/lib/subscriptions";
import { formatToman } from "@/lib/tehran-time";
import { balanceOf } from "@/lib/wallet";

export const metadata: Metadata = { title: "اشتراک من", robots: { index: false } };

const KIND_LABEL: Record<string, string> = {
  TRIAL: "دوره‌ی آزمایشی",
  PAID: "اشتراک پرداختی",
  GRANT: "اعطای مدیر",
};

const STATUS_LABEL: Record<string, { label: string; style: string }> = {
  ACTIVE: { label: "فعال", style: "bg-emerald-50 text-emerald-700" },
  PENDING: { label: "در انتظار پرداخت", style: "bg-amber-50 text-amber-700" },
  EXPIRED: { label: "منقضی", style: "bg-slate-100 text-slate-600" },
  CANCELLED: { label: "لغوشده", style: "bg-rose-50 text-rose-700" },
};

const ACTIVITY = [
  { key: "visits", label: "ویزیت انجام‌شده" },
  { key: "referrals", label: "پذیرش ارجاع" },
  { key: "grants", label: "اشتراک پرونده" },
  { key: "courses", label: "فروش دوره" },
] as const;

type Props = { searchParams: Promise<{ paid?: string; error?: string }> };

export default async function PanelSubscriptionPage({ searchParams }: Props) {
  const { profile } = await requireClinician("/panel/subscription");
  const sp = await searchParams;
  const [plans, state, balance, history, testCredit] = await Promise.all([
    ensurePlans(),
    subscriptionState(profile.id),
    balanceOf(profile.id),
    db.clinicianSubscription.findMany({
      where: { clinicianId: profile.id },
      include: { plan: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    subscriptionTestCredit(profile.id),
  ]);

  const totalDays = state.subscription
    ? Math.max(1, Math.round((state.subscription.endsAt.getTime() - state.subscription.startsAt.getTime()) / 86_400_000))
    : TRIAL_DAYS;
  const usedPercent = state.subscription
    ? Math.min(100, Math.max(0, Math.round(((totalDays - state.daysLeft) / totalDays) * 100)))
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">اشتراک من</h1>
          <p className="mt-1 text-sm text-slate-500">وضعیت اشتراک، فعالیت‌های دوره‌ی آزمایشی و تمدید.</p>
        </div>
        <Link href="/subscriptions" className="text-sm text-brand-700 hover:underline">
          معرفی پلن‌ها و شرایط ←
        </Link>
      </div>

      {sp.paid && (
        <p className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-800">✓ پرداخت انجام شد و اشتراک شما فعال است.</p>
      )}
      {sp.error === "plan" && <p className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">پلن انتخاب‌شده در دسترس نیست.</p>}
      {sp.error === "gateway" && (
        <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
          درگاه پرداخت آنلاین در حال حاضر تنظیم نشده است؛ می‌توانید از موجودی کیف پول استفاده کنید یا با پشتیبانی تماس بگیرید.
        </p>
      )}

      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-extrabold">{state.subscription ? KIND_LABEL[state.subscription.kind] ?? "اشتراک" : "بدون اشتراک"}</h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  state.active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                }`}
              >
                {state.active ? "فعال" : "غیرفعال"}
              </span>
              {state.extended && <span className="rounded-full bg-calm-50 px-2.5 py-0.5 text-xs text-calm-700">تمدیدشده با فعالیت</span>}
            </div>
            <p className="mt-2 text-sm text-slate-600">
              {state.active
                ? `${toPersianDigits(state.daysLeft)} روز تا پایان اعتبار`
                : "برای پذیرش نوبت جدید، یکی از پلن‌های زیر را فعال کنید."}
            </p>
            {state.subscription && (
              <p className="mt-1 text-xs text-slate-400">
                از {formatJalali(state.subscription.startsAt)} تا {formatJalali(state.subscription.endsAt)}
                {state.subscription.planName ? ` · ${state.subscription.planName}` : ""}
              </p>
            )}
            <p className="mt-1 text-xs text-slate-500">
              سهمیه‌ی تست باقی‌مانده: <b className="text-brand-700">{toPersianDigits(testCredit.remaining)}</b> اجرا
            </p>
          </div>
          <div className="rounded-2xl bg-surface px-4 py-3 text-center">
            <p className="text-xs text-slate-500">موجودی کیف پول</p>
            <p className="mt-1 text-lg font-extrabold text-brand-700">{formatToman(balance)}</p>
            <Link href="/panel/wallet" className="mt-1 inline-block text-[11px] text-slate-500 hover:text-brand-700">
              مدیریت کیف پول
            </Link>
          </div>
        </div>

        <div className="mt-5">
          <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${state.active ? "bg-brand-500" : "bg-rose-400"}`}
              style={{ width: `${state.active ? Math.max(4, 100 - usedPercent) : 100}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400">
            {state.active ? `${toPersianDigits(state.daysLeft)} روز باقی‌مانده` : "اشتراک منقضی شده است"}
          </p>
        </div>

        <div className="mt-5 grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
          {ACTIVITY.map((a) => {
            const count = state.activity[a.key];
            return (
              <div key={a.key} className={`rounded-xl border p-3 ${count > 0 ? "border-emerald-200 bg-emerald-50/60" : "border-slate-200 bg-surface"}`}>
                <p className="font-medium text-slate-700">{a.label}</p>
                <p className={`mt-1 font-bold ${count > 0 ? "text-emerald-700" : "text-slate-400"}`}>
                  {count > 0 ? `✓ ${toPersianDigits(count)}` : "هنوز ثبت نشده"}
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
        {!state.active && (
          <p className="mt-4 rounded-xl bg-rose-50 p-3 text-xs leading-6 text-rose-800">
            در حال حاضر پذیرش نوبت جدید برای پروفایل شما غیرفعال است. نوبت‌های قبلی و دسترسی به پرونده‌های موجود حفظ می‌شود.
          </p>
        )}
      </section>

      <section>
        <h2 className="text-lg font-extrabold">تمدید یا انتخاب پلن</h2>
        <p className="mt-1 text-sm text-slate-500">روزهای پلن جدید به انتهای اعتبار فعلی اضافه می‌شود.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {plans.map((plan) => (
            <div key={plan.id} className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5">
              <p className="font-extrabold">{plan.name}</p>
              <p className="mt-1 text-xl font-extrabold text-brand-700">{formatToman(plan.price)}</p>
              <p className="mt-0.5 text-xs text-slate-400">
                {toPersianDigits(plan.days)} روز · {toPersianDigits(plan.testQuota)} اجرای تست
              </p>
              <ul className="mt-3 flex-1 space-y-1.5 text-[11px] leading-5 text-slate-600">
                {planFeatures(plan).map((f) => (
                  <li key={f} className="flex gap-1.5">
                    <span className="text-emerald-600">✓</span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <PlanActions planId={plan.id} price={plan.price} priceLabel={formatToman(plan.price)} balance={balance} compact />
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="font-extrabold">تاریخچه‌ی اشتراک</h2>
        {history.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">هنوز سابقه‌ای ثبت نشده است.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 text-start">نوع</th>
                  <th className="py-2 text-start">پلن</th>
                  <th className="py-2 text-start">شروع</th>
                  <th className="py-2 text-start">پایان</th>
                  <th className="py-2 text-start">مبلغ</th>
                  <th className="py-2 text-start">وضعیت</th>
                </tr>
              </thead>
              <tbody>
                {history.map((s) => {
                  const st = STATUS_LABEL[s.status] ?? { label: s.status, style: "bg-slate-100 text-slate-600" };
                  return (
                    <tr key={s.id} className="border-b border-slate-100">
                      <td className="py-2">{KIND_LABEL[s.kind] ?? s.kind}</td>
                      <td className="py-2 text-slate-600">{s.plan?.name ?? "—"}</td>
                      <td className="py-2 text-xs text-slate-500">{formatJalali(s.startsAt)}</td>
                      <td className="py-2 text-xs text-slate-500">{formatJalali(s.endsAt)}</td>
                      <td className="py-2 text-slate-600">{s.amount ? formatToman(s.amount) : "—"}</td>
                      <td className="py-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs ${st.style}`}>{st.label}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
