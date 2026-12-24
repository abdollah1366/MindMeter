import type { Metadata } from "next";
import Link from "next/link";
import DailyGame from "@/components/game/DailyGame";
import { getCurrentUser } from "@/lib/auth/session";
import { getDailyGameState } from "@/server/daily-game";
import { CONTINUE_TOKEN_COST, STATIONS_PER_STAGE, TOKEN_PACKS } from "@/lib/daily-game";
import { toPersianDigits } from "@/lib/scoring";
import { formatToman } from "@/lib/tehran-time";

export const metadata: Metadata = {
  title: "بازی روزانه‌ی ذهن",
  description: "چالش مرحله‌ای روزانه: سؤال‌های روان‌شناسی، فیلم و اطلاعات عمومی + حافظه‌ی رنگی؛ امتیاز، ژتون، زنجیره‌ی روزانه و جدول رتبه‌بندی.",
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
            هر روز مرحله‌های تازه: سؤال‌های روان‌شناسی و فیلم و اطلاعات عمومی، چالش حافظه‌ی رنگی،
            ژتون و امتیاز بگیرید، زنجیره‌ی روزانه بسازید و در جدول رتبه‌بندی بالا بروید.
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
          هر روز مسیر مرحله‌ای تازه: در هر مرحله {toPersianDigits(STATIONS_PER_STAGE)} ایستگاه (سؤال‌های روان‌شناسی،
          فیلم و اطلاعات عمومی + حافظه‌ی رنگی). پاسخ درستِ متوالی کمبو و امتیاز بیشتر می‌سازد؛
          هر مرحله‌ی پاک‌شده ژتون می‌دهد و با {toPersianDigits(CONTINUE_TOKEN_COST)} ژتون می‌توانید پس از تمام‌شدن قلب‌ها ادامه دهید.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center">
            <p className="text-xs text-slate-500">امتیاز کل</p>
            <p className="mt-1 text-2xl font-black text-brand-700">{toPersianDigits(state.totalPoints)}</p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center">
            <p className="text-xs text-amber-700">ژتون</p>
            <p className="mt-1 text-2xl font-black text-amber-800">{toPersianDigits(state.tokens)}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center">
            <p className="text-xs text-slate-500">زنجیره‌ی روزانه</p>
            <p className="mt-1 text-2xl font-black text-amber-700">{toPersianDigits(state.streak)} روز</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center">
            <p className="text-xs text-slate-500">رتبه‌ی همه‌تاریخ</p>
            <p className="mt-1 text-2xl font-black text-calm-700">{state.myAllTimeRank > 0 ? toPersianDigits(state.myAllTimeRank) : "—"}</p>
          </div>
        </div>
      </section>

      <DailyGame
        initial={{
          played: state.played,
          awaitingContinue: state.awaitingContinue,
          tokens: state.tokens,
          creditBalance: state.creditBalance,
          todayPoints: state.todayPoints,
          currentStage: state.currentStage,
          finishedStage: state.finishedStage,
          hearts: state.hearts,
          tokensEarned: state.tokensEarned,
          tokensSpent: state.tokensSpent,
          streak: state.streak,
          totalPoints: state.totalPoints,
        }}
        nextResetAt={state.nextResetAt.toISOString()}
      />

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border border-slate-200 bg-white p-6">
          <h2 className="font-extrabold">امتیاز و ژتون چگونه به دست می‌آید؟</h2>
          <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-600">
            <li>• پاسخ درست به سؤال: ۱۰ امتیاز × ضریب کمبو (۲ پاسخ درست متوالی ×۱٫۵، چهار پاسخ ×۲).</li>
            <li>• تکرار درست دنباله‌ی رنگی: ۱۵ امتیاز × ضریب کمبو.</li>
            <li>• هر پاسخ اشتباه یک قلب کم می‌کند (شروع روز با ۳ قلب).</li>
            <li>• پاک‌کردن یک مرحله: حداقل ۱ ژتون؛ مرحله‌ی بی‌نقص و هر مرحله‌ی پنجم ژتون بیشتری می‌دهد.</li>
            <li>• هدیه‌ی ورود روزانه ۲ یا ۳ ژتون است؛ کاربر تازه‌وارد ۵ ژتون خوش‌آمد می‌گیرد.</li>
            <li>• پایان موفق روز با زنجیره‌ی روزانه تا {toPersianDigits(5)} امتیاز جایزه دارد.</li>
            <li>• بسته‌های ژتون: {TOKEN_PACKS.map((p) => `${toPersianDigits(p.tokens)} ژتون ${formatToman(p.price)}`).join(" · ")} (از اعتبار حساب یا پرداخت آنلاین).</li>
          </ul>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-6">
          <h2 className="font-extrabold">قواعد بازی</h2>
          <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-600">
            <li>• هر روز (به وقت تهران) یک اجرای روزانه؛ مرحله‌ها تا وقتی قلب دارید ادامه دارند.</li>
            <li>• امتیاز و ژتون فقط با بررسی پاسخ در سرور ثبت می‌شوند.</li>
            <li>• با تمام‌شدن قلب‌ها می‌توانید با {toPersianDigits(CONTINUE_TOKEN_COST)} ژتون همان مرحله را از نو ادامه دهید یا بازی امروز را پایان دهید.</li>
            <li>• سؤال‌ها از روان‌شناسی، فیلم و روان‌شناسی و اطلاعات عمومی‌اند و هرچه مرحله بالاتر، دشوارتر می‌شوند.</li>
            <li>• امتیاز باشگاه جدا از اعتبار تومانی است و در پروفایل نمایش داده می‌شود.</li>
            <li>
              • این بازی برای سرگرمی و تمرین ذهن است و{" "}
              <Link href="/pricing" className="text-brand-700 underline">
                ارزیابی بالینی
              </Link>{" "}
              نیست.
            </li>
          </ul>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <LeaderboardCard title="جدول هفتگی" subtitle="بر اساس امتیاز ۷ روز اخیر" rows={state.leaderboard} empty="هنوز امتیازی در این هفته ثبت نشده است؛ اولین نفر باشید." />
        <LeaderboardCard title="جدول همه‌تاریخ" subtitle="رتبه‌ی کلی باشگاه مایندمتر" rows={state.allTimeLeaderboard} empty="هنوز امتیازی ثبت نشده است؛ اولین نفر باشید." />
      </section>

      <section className="rounded-3xl bg-brand-700 p-6 text-white sm:p-8">
        <h2 className="text-xl font-extrabold">امتیازت را کجا ببینم؟</h2>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-brand-100">
          امتیاز کل و ژتون‌ها در همین صفحه و در بخش «امتیاز باشگاه» پروفایل نمایش داده می‌شوند. امتیاز فعلاً برای جدول‌های رتبه‌بندی و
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

function LeaderboardCard({ title, subtitle, rows, empty }: { title: string; subtitle: string; rows: { name: string; points: number; isMe: boolean }[]; empty: string }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-extrabold">{title}</h2>
        <p className="text-xs text-slate-400">{subtitle}</p>
      </div>
      {rows.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-surface p-4 text-sm text-slate-500">{empty}</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-400">
                <th className="py-2 text-start">رتبه</th>
                <th className="py-2 text-start">کاربر</th>
                <th className="py-2 text-start">امتیاز</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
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
    </div>
  );
}
