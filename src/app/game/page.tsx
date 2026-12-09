import type { Metadata } from "next";
import Link from "next/link";
import DailyGame from "@/components/game/DailyGame";
import { getCurrentUser } from "@/lib/auth/session";
import { getDailyGameState } from "@/server/daily-game";
import { GAME_ROUNDS, MAX_DAILY_POINTS, MAX_STREAK_BONUS, PERFECT_BONUS, POINTS_PER_ROUND } from "@/lib/daily-game";
import { toPersianDigits } from "@/lib/scoring";

export const metadata: Metadata = {
  title: "بازی روزانه‌ی ذهن",
  description: "هر روز یک چالش حافظه‌ی کوتاه انجام دهید و امتیاز باشگاه مایندمتر کسب کنید.",
};

export default async function GamePage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl">
        <section className="rounded-3xl border border-brand-100 bg-gradient-to-l from-brand-50 via-white to-calm-50 p-8 text-center">
          <p className="text-4xl">🎮</p>
          <h1 className="mt-3 text-2xl font-extrabold">بازی روزانه‌ی ذهن</h1>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-7 text-slate-600">
            هر روز یک چالش حافظه‌ی کوتاه؛ امتیاز بگیرید، زنجیره‌ی روزانه بسازید و در جدول هفتگی بالا بروید.
            برای ثبت امتیاز و شرکت در جدول، وارد حساب شوید.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/login?next=/game" className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
              ورود / ثبت‌نام
            </Link>
            <Link href="/tests" className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm text-slate-600 hover:text-brand-700">
              مشاهده‌ی تست‌ها
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const state = await getDailyGameState(user.id);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section className="overflow-hidden rounded-3xl border border-brand-100 bg-gradient-to-l from-brand-50 via-white to-calm-50 p-6 sm:p-8">
        <span className="rounded-full bg-calm-700 px-3 py-1 text-xs font-bold text-white">باشگاه مایندمتر</span>
        <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">بازی روزانه‌ی ذهن</h1>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600">
          هر روز یک چالش حافظه‌ی سه‌دوره‌ای. دنباله‌ی رنگ‌ها را به خاطر بسپارید، همان ترتیب را تکرار کنید و امتیاز بگیرید.
          هر روز فقط یک تلاش دارید تا نتیجه‌ی جدول منصفانه بماند.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center">
            <p className="text-xs text-slate-500">امتیاز کل</p>
            <p className="mt-1 text-2xl font-black text-brand-700">{toPersianDigits(state.totalPoints)}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center">
            <p className="text-xs text-slate-500">زنجیره‌ی روزانه</p>
            <p className="mt-1 text-2xl font-black text-amber-700">{toPersianDigits(state.streak)} روز</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center">
            <p className="text-xs text-slate-500">امتیاز ۷ روز اخیر</p>
            <p className="mt-1 text-2xl font-black text-calm-700">{toPersianDigits(state.weeklyPoints)}</p>
          </div>
        </div>
      </section>

      <DailyGame
        playedInitially={state.played}
        initialResult={state.result}
        nextResetAt={state.nextResetAt.toISOString()}
      />

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border border-slate-200 bg-white p-6">
          <h2 className="font-extrabold">امتیازها چگونه محاسبه می‌شوند؟</h2>
          <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-600">
            <li>• هر دور درست: {toPersianDigits(POINTS_PER_ROUND)} امتیاز.</li>
            <li>• هر سه دور درست: {toPersianDigits(PERFECT_BONUS)} امتیاز جایزه.</li>
            <li>• زنجیره‌ی روزهای متوالی: تا {toPersianDigits(MAX_STREAK_BONUS)} امتیاز جایزه.</li>
            <li>• حداکثر امتیاز روزانه: {toPersianDigits(MAX_DAILY_POINTS)} امتیاز.</li>
            <li>• دورها به ترتیب {GAME_ROUNDS.map((length) => toPersianDigits(length)).join("، ")} رنگ هستند.</li>
          </ul>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-6">
          <h2 className="font-extrabold">قواعد بازی</h2>
          <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-600">
            <li>• هر کاربر در هر روز (به وقت تهران) یک تلاش دارد.</li>
            <li>• امتیاز فقط با بررسی پاسخ در سرور ثبت می‌شود.</li>
            <li>• با اولین ترتیب اشتباه، بازی همان دور تمام می‌شود.</li>
            <li>• امتیاز باشگاه جدا از اعتبار تومانی است و در پروفایل نمایش داده می‌شود.</li>
            <li>
              • این بازی برای تمرین حافظه و سرگرمی است و{" "}
              <Link href="/pricing" className="text-brand-700 underline">
                ارزیابی بالینی
              </Link>{" "}
              نیست.
            </li>
          </ul>
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-extrabold">جدول هفتگی</h2>
          <p className="text-xs text-slate-400">بر اساس امتیاز ۷ روز اخیر</p>
        </div>
        {state.leaderboard.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-surface p-4 text-sm text-slate-500">هنوز امتیازی در این هفته ثبت نشده است؛ اولین نفر باشید.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 text-start">رتبه</th>
                  <th className="py-2 text-start">کاربر</th>
                  <th className="py-2 text-start">امتیاز هفته</th>
                </tr>
              </thead>
              <tbody>
                {state.leaderboard.map((row, index) => (
                  <tr key={`${row.name}-${index}`} className={`border-b border-slate-100 ${row.isMe ? "bg-brand-50/60" : ""}`}>
                    <td className="py-2 font-bold text-slate-500">{toPersianDigits(index + 1)}</td>
                    <td className="py-2">
                      {row.name}
                      {row.isMe && <span className="ms-2 rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-bold text-white">شما</span>}
                    </td>
                    <td className="py-2 font-bold text-brand-700">{toPersianDigits(row.points)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-3xl bg-brand-700 p-6 text-white sm:p-8">
        <h2 className="text-xl font-extrabold">امتیازت را کجا ببینم؟</h2>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-brand-100">
          امتیاز کل در این صفحه و در بخش «امتیاز باشگاه» پروفایل نمایش داده می‌شود. امتیاز فعلاً برای جدول هفتگی و
          نشان‌های باشگاه است و به‌صورت خودکار به اعتبار تومانی تبدیل نمی‌شود.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/profile" className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-brand-700 hover:bg-brand-50">
            پروفایل من
          </Link>
          <Link href="/referral" className="rounded-xl border border-brand-400 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-600">
            دریافت اعتبار با معرفی
          </Link>
        </div>
      </section>
    </div>
  );
}
