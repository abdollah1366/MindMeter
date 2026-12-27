import Link from "next/link";
import { redirect } from "next/navigation";
import { requireClinician } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { displayName, clinicianFullName } from "@/lib/clinicians";
import { subscriptionState } from "@/lib/subscriptions";
import { toPersianDigits } from "@/lib/scoring";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const currentUser = await getCurrentUser();
  if (!currentUser) redirect("/login?next=/panel");
  if (currentUser.role === "ADMIN") {
    const adminProfile = await db.clinicianProfile.findUnique({ where: { userId: currentUser.id } });
    if (!adminProfile || adminProfile.status !== "APPROVED") {
      // مدیر بدون پروفایل متخصص: پوسته ساده (صفحات پنل گارد خودشان را همچنان دارند؛ فقط صفحات مدیرپذیر مثل پرونده کانرز باز می‌شوند)
      return (
        <div>
          <p className="mb-4 rounded-2xl bg-gradient-to-l from-brand-50 to-calm-50 p-4 text-xs font-bold text-slate-600">
            پنل متخصص — دسترسی مدیر سایت
          </p>
          {children}
        </div>
      );
    }
  }
  const { user, profile } = await requireClinician();
  const sub = await subscriptionState(profile.id);
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-l from-brand-50 to-calm-50 p-5">
        <div>
          <p className="text-xs text-slate-500">پنل متخصص</p>
          <p className="text-lg font-extrabold">
            {clinicianFullName(profile, user)}
          </p>
          <p className="mt-0.5 text-xs">
            {sub.active ? (
              <span className={sub.trial ? "text-amber-700" : "text-emerald-700"}>
                {sub.trial ? "دوره‌ی آزمایشی" : "اشتراک فعال"} · {toPersianDigits(sub.daysLeft)} روز باقی‌مانده
              </span>
            ) : (
              <span className="text-rose-700">اشتراک غیرفعال — پذیرش نوبت جدید متوقف است</span>
            )}
          </p>
        </div>
        <nav className="flex flex-wrap gap-2 text-sm">
          <Link href="/panel" className="rounded-xl bg-white px-4 py-2 hover:text-brand-600">مراجعان</Link>
          <Link href="/panel/tests" className="rounded-xl bg-white px-4 py-2 hover:text-brand-600">تست‌های مراجعان</Link>
          <Link href="/panel/moca" className="rounded-xl bg-white px-4 py-2 hover:text-brand-600">موکا</Link>
          <Link href="/panel/conners" className="rounded-xl bg-white px-4 py-2 hover:text-brand-600">ارزیابی کانرز</Link>
          <Link href="/panel/appointments" className="rounded-xl bg-white px-4 py-2 hover:text-brand-600">نوبت‌ها</Link>
          <Link href="/panel/referrals" className="rounded-xl bg-white px-4 py-2 hover:text-brand-600">ارجاع‌ها</Link>
          <Link href="/panel/schedule" className="rounded-xl bg-white px-4 py-2 hover:text-brand-600">برنامه‌ی کاری</Link>
          <Link href="/panel/courses" className="rounded-xl bg-white px-4 py-2 hover:text-brand-600">دوره‌های آموزشی</Link>
          <Link href="/panel/wallet" className="rounded-xl bg-white px-4 py-2 hover:text-brand-600">کیف پول</Link>
          <Link href="/panel/subscription" className="rounded-xl bg-white px-4 py-2 font-bold text-brand-700 hover:bg-brand-50">
            اشتراک {sub.active ? `(${toPersianDigits(sub.daysLeft)} روز)` : "(غیرفعال)"}
          </Link>
          <Link href="/panel/profile" className="rounded-xl bg-white px-4 py-2 hover:text-brand-600">پروفایل من</Link>
          <Link href="/panel/tickets" className="rounded-xl bg-white px-4 py-2 hover:text-brand-600">تیکتهای پزشکان</Link>
          <Link href={`/clinicians/${profile.id}`} className="rounded-xl bg-white px-4 py-2 hover:text-brand-600">پروفایل عمومی</Link>
        </nav>
      </div>
      {!sub.active && (
        <p className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm leading-7 text-rose-800">
          اشتراک شما فعال نیست؛ پذیرش نوبت جدید متوقف شده است. نوبت‌های قبلی و پرونده‌های موجود در دسترس هستند.{" "}
          <Link href="/panel/subscription" className="font-bold underline">
            فعال‌سازی اشتراک
          </Link>
        </p>
      )}
      {sub.active && sub.daysLeft <= 3 && (
        <p className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-900">
          تنها {toPersianDigits(sub.daysLeft)} روز از اشتراک شما باقی مانده است.{" "}
          <Link href="/panel/subscription" className="font-bold underline">
            تمدید اشتراک
          </Link>
        </p>
      )}
      {children}
    </div>
  );
}
