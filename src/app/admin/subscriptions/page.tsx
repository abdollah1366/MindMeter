import type { Metadata } from "next";
import { requireAdminModule } from "@/lib/auth/guards";
import Link from "next/link";
import PlanForm from "@/components/subscription/PlanForm";
import { db } from "@/lib/db";
import { displayName, clinicianFullName } from "@/lib/clinicians";
import { formatJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";
import { ensurePlans } from "@/lib/subscriptions";
import { formatToman } from "@/lib/tehran-time";
import { grantSubscription } from "@/server/subscriptions";

export const metadata: Metadata = { title: "اشتراک متخصصان" };

const KIND_LABEL: Record<string, string> = { TRIAL: "آزمایشی", PAID: "پرداختی", GRANT: "اعطای مدیر" };
const STATUS_LABEL: Record<string, { label: string; style: string }> = {
  ACTIVE: { label: "فعال", style: "bg-emerald-50 text-emerald-700" },
  PENDING: { label: "در انتظار پرداخت", style: "bg-amber-50 text-amber-700" },
  EXPIRED: { label: "منقضی", style: "bg-slate-100 text-slate-600" },
  CANCELLED: { label: "لغوشده", style: "bg-rose-50 text-rose-700" },
};

type Props = { searchParams: Promise<{ plan?: string }> };

export default async function AdminSubscriptions({ searchParams }: Props) {
  await requireAdminModule("subscriptions");
  await ensurePlans();
  const { plan: planCode } = await searchParams;
  const [plans, subscriptions, clinicians] = await Promise.all([
    db.subscriptionPlan.findMany({ orderBy: [{ sort: "asc" }, { days: "asc" }] }),
    db.clinicianSubscription.findMany({
      include: { clinician: { include: { user: true } }, plan: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    db.clinicianProfile.findMany({
      where: { status: "APPROVED" },
      include: { user: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const editing = planCode ? plans.find((p) => p.code === planCode) : undefined;
  const now = new Date();
  const active = subscriptions.filter((s) => s.status === "ACTIVE" && s.endsAt > now);
  const trials = active.filter((s) => s.kind === "TRIAL");
  const expiring = active.filter((s) => s.endsAt.getTime() - now.getTime() <= 3 * 86_400_000);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">اشتراک متخصصان</h1>
          <p className="mt-1 text-sm text-slate-500">
            پلن‌ها، قیمت‌ها و اشتراک‌های فعال را مدیریت کنید. صفحه‌ی عمومی:{" "}
            <Link href="/subscriptions" target="_blank" className="text-brand-700 hover:underline">
              /subscriptions
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">{toPersianDigits(active.length)} فعال</span>
          <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-700">{toPersianDigits(trials.length)} آزمایشی</span>
          <span className="rounded-full bg-rose-50 px-3 py-1 text-rose-700">{toPersianDigits(expiring.length)} تا ۳ روز آینده</span>
        </div>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-extrabold">پلن‌ها</h2>
            <ul className="mt-3 divide-y divide-slate-100">
              {plans.map((plan) => (
                <li key={plan.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="font-bold">
                      {plan.name}{" "}
                      <span className={`ms-1 rounded-full px-2 py-0.5 text-[11px] ${plan.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                        {plan.active ? "فعال" : "پنهان"}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500" dir="ltr">
                      {plan.code} · {toPersianDigits(plan.days)} روز · {toPersianDigits(plan.testQuota)} تست
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-brand-700">{formatToman(plan.price)}</span>
                    <Link
                      href={`/admin/subscriptions?plan=${plan.code}`}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:border-brand-300 hover:text-brand-700"
                    >
                      ویرایش
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-extrabold">آخرین اشتراک‌ها</h2>
            {subscriptions.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">هنوز اشتراکی ثبت نشده است.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 text-start">متخصص</th>
                      <th className="py-2 text-start">نوع</th>
                      <th className="py-2 text-start">پایان</th>
                      <th className="py-2 text-start">مبلغ</th>
                      <th className="py-2 text-start">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subscriptions.map((s) => {
                      const st = STATUS_LABEL[s.status] ?? { label: s.status, style: "bg-slate-100 text-slate-600" };
                      const isActive = s.status === "ACTIVE" && s.endsAt > now;
                      return (
                        <tr key={s.id} className="border-b border-slate-100">
                          <td className="py-2">
                            <Link href={`/clinicians/${s.clinicianId}`} target="_blank" className="font-medium text-brand-700 hover:underline">
                              {clinicianFullName(s.clinician, s.clinician.user)}
                            </Link>
                          </td>
                          <td className="py-2 text-slate-600">
                            {KIND_LABEL[s.kind] ?? s.kind}
                            {s.plan ? ` · ${s.plan.name}` : ""}
                          </td>
                          <td className={`py-2 text-xs ${isActive ? "text-slate-500" : "text-rose-600"}`}>{formatJalali(s.endsAt)}</td>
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

        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-extrabold">{editing ? "ویرایش پلن" : "پلن جدید"}</h2>
              {editing && (
                <Link href="/admin/subscriptions" className="text-xs text-slate-500 hover:text-brand-700">
                  انصراف
                </Link>
              )}
            </div>
            <p className="mt-1 text-xs leading-6 text-slate-500">تغییر قیمت روی پرداخت‌های قبلی اثر ندارد.</p>
            <div className="mt-3">
              <PlanForm key={editing?.code ?? "new"} plan={editing} />
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-extrabold">اعطای اشتراک دستی</h2>
            <p className="mt-1 text-xs leading-6 text-slate-500">برای مهمان، جبران اختلال یا همکاری ویژه. روزها به انتهای اعتبار فعلی اضافه می‌شوند.</p>
            <form action={grantSubscription} className="mt-3 grid gap-3">
              <label>
                <span className="text-xs text-slate-600">متخصص</span>
                <select name="clinicianId" required className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                  <option value="">انتخاب کنید…</option>
                  {clinicians.map((c) => (
                    <option key={c.id} value={c.id}>
                      {clinicianFullName(c, c.user)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-xs text-slate-600">مدت (روز)</span>
                <input name="days" required inputMode="numeric" defaultValue={30} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label>
                <span className="text-xs text-slate-600">سهمیه‌ی تست (اختیاری)</span>
                <input name="testQuota" inputMode="numeric" defaultValue={0} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label>
                <span className="text-xs text-slate-600">یادداشت (اختیاری)</span>
                <input name="note" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <button className="rounded-xl bg-calm-700 px-4 py-2 text-sm font-bold text-white hover:bg-calm-800">اعطای اشتراک</button>
            </form>
          </section>
        </div>
      </div>
    </>
  );
}
