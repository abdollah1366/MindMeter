import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import ProfileForm from "@/components/ProfileForm";
import PhoneVerifyForm from "@/components/PhoneVerifyForm";
import { getCurrentUser, isProfileComplete } from "@/lib/auth/session";
import { ageFrom, currentJalaliYear, dateToJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";
import { formatToman } from "@/lib/tehran-time";

export const metadata: Metadata = { title: "اطلاعات من" };

type Props = { searchParams: Promise<{ next?: string; welcome?: string; verify?: string }> };

export default async function ProfilePage({ searchParams }: Props) {
  const { next = "", welcome, verify } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/profile");

  const b = user.birthDate ? dateToJalali(user.birthDate) : null;
  const age = user.birthDate ? ageFrom(user.birthDate) : null;
  const thisYear = currentJalaliYear();
  const years = Array.from({ length: 100 }, (_, i) => thisYear - 5 - i);

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-extrabold">اطلاعات من</h1>
      <div className="mt-2 space-y-1 text-sm text-slate-500">
        {user.username && (
          <p>
            نام کاربری: <span dir="ltr">{user.username}</span>
          </p>
        )}
        {user.phone && (
          <p>
            شماره موبایل: <span dir="ltr">{toPersianDigits(user.phone)}</span>{" "}
            {user.phoneVerifiedAt ? (
              <span className="text-emerald-700">✓ تأییدشده</span>
            ) : (
              <span className="text-amber-700">(تأییدنشده)</span>
            )}
          </p>
        )}
        {age !== null && <p>سن: {toPersianDigits(age)} سال</p>}
      </div>
      {welcome === "1" ? (
        <p className="mt-4 rounded-xl bg-calm-50 p-4 text-sm leading-7 text-calm-700">
          به مایندمتر خوش آمدید! برای ادامه، مشخصات زیر را تکمیل کنید. شهر شما برای پیشنهاد متخصصان و ارسال درخواست مشاوره لازم است.
        </p>
      ) : (
        next && !isProfileComplete(user) && (
          <p className="mt-4 rounded-xl bg-calm-50 p-4 text-sm leading-7 text-calm-700">
            برای صدور گزارش رسمی قابل چاپ و ارسال درخواست به متخصص، تکمیل اطلاعات زیر لازم است. این اطلاعات فقط در گزارش شما و برای متخصصی که به او دسترسی بدهید نمایش داده میشود.
          </p>
        )
      )}
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-6">
            <div>
              <h2 className="font-bold">اعتبار حساب</h2>
              <p className="mt-1 text-2xl font-extrabold text-brand-700">{formatToman(user.creditBalance)}</p>
            </div>
            <div>
              <h2 className="font-bold">امتیاز باشگاه</h2>
              <p className="mt-1 text-2xl font-extrabold text-calm-700">{toPersianDigits(user.points)}</p>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Link href="/referral" className="rounded-xl bg-brand-600 px-4 py-2 text-center text-sm font-bold text-white hover:bg-brand-700">
              معرفی به دوستان
            </Link>
            <Link href="/game" className="rounded-xl border border-calm-200 bg-white px-4 py-2 text-center text-sm font-bold text-calm-700 hover:bg-calm-50">
              بازی روزانه
            </Link>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          اعتبار در خرید آزمون‌های پولی و دوره‌ها قابل استفاده است. با معرفی دوستان و بازی روزانه، اعتبار و امتیاز بیشتری کسب کنید.
        </p>
      </section>

      {verify === "1" && (
        <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-900">
          برای استفاده از این امکان، ابتدا شماره موبایل خود را تأیید کنید.
        </p>
      )}

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">شماره موبایل و تأیید</h2>
          {user.phoneVerifiedAt && <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs text-emerald-700">تأییدشده</span>}
        </div>
        <p className="mt-1 text-xs leading-6 text-slate-500">
          برای رزرو نوبت، درخواست مشاوره و عضویت متخصص، شماره‌ی موبایل تأییدشده لازم است. کد تأیید از طریق کاوه‌نگار پیامک می‌شود.
        </p>
        <div className="mt-4">
          <PhoneVerifyForm currentPhone={user.phone ?? ""} verified={Boolean(user.phone && user.phoneVerifiedAt)} next={next} />
        </div>
      </section>

      <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-6">
        <ProfileForm
          next={next}
          years={years}
          defaults={{
            firstName: user.firstName ?? "",
            lastName: user.lastName ?? "",
            englishName: user.englishName ?? "",
            nationalId: user.nationalId ?? "",
            sex: user.sex ?? "",
            birthYear: b ? String(b.jy) : "",
            birthMonth: b ? String(b.jm) : "",
            birthDay: b ? String(b.jd) : "",
            education: user.education ?? "",
            city: user.city ?? "",
          }}
        />
      </div>
    </div>
  );
}
