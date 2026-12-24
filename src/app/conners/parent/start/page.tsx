import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { getConnersGateState, hasConnersLicensedFile } from "@/lib/conners/conners.server";
import { createSelfParentConnersSessionAction } from "@/server/conners";
import { faNum } from "@/lib/conners/ui";
import JalaliDatePicker from "@/components/JalaliDatePicker";

export const metadata: Metadata = { title: "شروع فرم کانرز والدین" };
export const dynamic = "force-dynamic";

const INPUT = "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400";
const LABEL = "block text-xs font-bold text-slate-700";

type Props = { searchParams: Promise<{ error?: string }> };

export default async function ParentConnersStartPage({ searchParams }: Props) {
  const user = await requireUser("/conners/parent/start");
  const sp = await searchParams;
  const hasFile = hasConnersLicensedFile("conners-parent");
  const gate = await getConnersGateState("conners-parent");
  const live = hasFile && gate.enabled;

  async function start(form: FormData) {
    "use server";
    const res = await createSelfParentConnersSessionAction({}, form);
    if (res.ok && res.sessionId) redirect(`/conners/run/${res.sessionId}`);
    redirect(`/conners/parent/start?error=${encodeURIComponent(res.error ?? "خطا")}`);
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <div className="rounded-3xl border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-extrabold text-slate-900">فرم کانرز والدین</h1>
        <p className="mt-2 text-sm leading-8 text-slate-600">
          این فرم را والد یا سرپرست کودک بر اساس رفتار او در یک ماه گذشته تکمیل می‌کند. {faNum(26)} گویه، زمان تقریبی {faNum(10)} دقیقه.
        </p>
        {!live ? (
          <p role="status" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold leading-7 text-amber-900">
            این فرم در حال حاضر فعال نیست و پس از تکمیل فعال‌سازی در دسترس قرار می‌گیرد.
          </p>
        ) : (
          <form action={start} className="mt-5">
            {sp.error && (
              <p role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold leading-6 text-rose-800">
                {sp.error}
              </p>
            )}
            <p className="text-xs leading-6 text-slate-500">
              شما به‌عنوان <span className="font-bold text-slate-700">{user.firstName ?? ""} {user.lastName ?? ""}</span> وارد شده‌اید.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className={LABEL}>
                نام کودک *
                <input name="childName" required minLength={2} maxLength={80} className={INPUT} />
              </label>
              <label className={LABEL}>
                تاریخ تولد کودک *
                <JalaliDatePicker name="birthDate" required className={INPUT} placeholder="تاریخ تولد (شمسی)" />
              </label>
              <label className={LABEL}>
                جنسیت کودک *
                <select name="sex" required defaultValue="" className={INPUT}>
                  <option value="" disabled>انتخاب کنید…</option>
                  <option value="FEMALE">دختر</option>
                  <option value="MALE">پسر</option>
                  <option value="OTHER">سایر</option>
                </select>
              </label>
              <label className={LABEL}>
                پایه تحصیلی
                <input name="grade" maxLength={60} className={INPUT} placeholder="مثلاً: سوم ابتدایی" />
              </label>
            </div>
            <button type="submit" className="mt-5 rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
              شروع آزمون
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
