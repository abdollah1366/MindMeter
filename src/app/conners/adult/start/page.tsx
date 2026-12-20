import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { getConnersGateState, hasCaarsSvLicensedFile } from "@/lib/conners/conners.server";
import { createSelfConnersSessionAction } from "@/server/conners";
import { faNum } from "@/lib/conners/ui";

export const metadata: Metadata = { title: "شروع آزمون کانرز بزرگسالان" };
export const dynamic = "force-dynamic";

export default async function AdultConnersStartPage() {
  const user = await requireUser("/conners/adult/start");
  const hasFile = hasCaarsSvLicensedFile();
  const gate = await getConnersGateState("conners-adult");

  async function start() {
    "use server";
    const res = await createSelfConnersSessionAction();
    if (res.ok && res.sessionId) redirect(`/conners/run/${res.sessionId}`);
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <div className="rounded-3xl border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-extrabold text-slate-900">تست بیش‌فعالی و نقص توجه بزرگسالان</h1>
        <p className="mt-2 text-sm leading-8 text-slate-600">
          پرسشنامه کانرز بزرگسالان (نسخه غربالگری خودگزارشی، {faNum(30)} گویه) در چهار شاخص کمبود توجه، بیش‌فعالی و تکانشگری،
          شاخص ADHD و نشانگان کلی ADHD نمره‌گذاری می‌شود. زمان تقریبی اجرا {faNum(12)} دقیقه است.
        </p>
        {!hasFile || !gate.enabled ? (
          <p role="status" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold leading-7 text-amber-900">
            این آزمون در حال حاضر فعال نیست و پس از تکمیل فعال‌سازی در دسترس قرار می‌گیرد.
          </p>
        ) : (
          <form action={start} className="mt-5">
            <p className="text-xs leading-6 text-slate-500">
              شما به‌عنوان <span className="font-bold text-slate-700">{user.firstName ?? ""} {user.lastName ?? ""}</span> وارد شده‌اید.
              پاسخ‌ها به‌صورت خودکار ذخیره می‌شوند و می‌توانید ادامه دهید.
            </p>
            <button type="submit" className="mt-4 rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
              شروع آزمون
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
