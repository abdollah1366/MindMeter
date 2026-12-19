import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { safeCareersNext } from "@/lib/careers/safety";
import PhoneVerifyForm from "@/components/PhoneVerifyForm";

export const metadata: Metadata = {
  title: "تأیید شماره موبایل برای همکاری",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<{ next?: string }> };

export default async function CareerVerifyPage({ searchParams }: Props) {
  const { next = "" } = await searchParams;
  const safeNext = safeCareersNext(next, "/careers");
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(safeNext)}`);
  const verified = Boolean(user.phone && user.phoneVerifiedAt);
  if (verified) redirect(safeNext);

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
        <p className="text-xs font-bold text-brand-700">فرصت‌های همکاری مایندمتر</p>
        <h1 className="mt-1 text-xl font-extrabold text-slate-900">تأیید شماره موبایل</h1>
        <p className="mt-2 text-sm leading-7 text-slate-600">
          برای ثبت درخواست همکاری و دریافت کد پیگیری و اطلاع‌رسانی‌ها، لازم است شماره موبایل شما به حساب‌تان متصل و تأیید شده باشد. کد تأیید به همین شماره پیامک
          می‌شود و فقط برای تأیید مالکیت شماره استفاده می‌گردد.
        </p>
        <div className="mt-4 rounded-2xl border border-slate-200 bg-surface p-4">
          <PhoneVerifyForm currentPhone={user.phone ?? ""} verified={false} next={safeNext} />
        </div>
        <p className="mt-3 text-xs leading-6 text-slate-500">
          پس از تأیید موفق، به‌صورت خودکار به همان صفحه‌ی موقعیت یا فرم بازمی‌گردید. اگر می‌خواهید فعلاً ادامه ندهید،{" "}
          <Link href="/careers" className="font-bold text-brand-700 hover:underline">
            به صفحه‌ی فرصت‌ها بازگردید
          </Link>
          .
        </p>
      </div>
      <p className="text-center text-[11px] leading-6 text-slate-400">
        اگر کد پیامکی را دریافت نکردید، چند لحظه صبر کنید و دوباره تلاش کنید. ارسال مجدد زودهنگام ممکن است موقتاً محدود شود.
      </p>
    </div>
  );
}
