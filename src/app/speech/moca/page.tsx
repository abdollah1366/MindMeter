import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { toPersianDigits } from "@/lib/scoring";
import {
  MOCHA_CLINICAL_CLASSIFICATION,
  MOCHA_ESTIMATED_MINUTES,
  MOCHA_REGISTRATION_DOMAIN,
  MOCHA_SCORED_DOMAINS,
  MOCHA_TOTAL_MAX_SCORE,
} from "@/lib/moca/types";
import { DEMO_MOKA_MANIFEST, canAdministerMoca } from "@/lib/moca/content";
import MocaGuideImage from "@/components/moca/MocaGuideImage";

export const metadata: Metadata = {
  title: "ارزیابی شناختی مونترال (موکا)",
  description:
    "آزمون غربالگری شناختی چندحوزه‌ای مونترال (MoCA) — چارچوب نمره‌دهی ۳۰ نمره‌ای. نسخه‌ی نمایشی فاز ۱؛ اجرای بالینی پس از ورود محتوای مجاز فارسی فعال می‌شود.",
  robots: { index: false, follow: false },
};

const MODES = [
  { key: "SPECIALIST", label: "اجرای توسط متخصص" },
  { key: "AI_SUPERVISED", label: "تحت نظارت هوش مصنوعی" },
  { key: "RESEARCH_DEMO", label: "پژوهشی / نمایشی (غیربالینی)" },
] as const;

export default async function MocaPage() {
  const assessment = await db.speechAssessment.findUnique({
    where: { slug: "moca" },
    select: { published: true, status: true },
  });
  // صفحه‌ی اطلاع‌رسانی فاز ۱ است: در وضعیت IN_DEVELOPMENT نمایش داده می‌شود،
  // اما اجرای بالینی در آن فعال نیست (گیت مجوز در content.ts).
  if (!assessment?.published || (assessment.status !== "IN_DEVELOPMENT" && assessment.status !== "AVAILABLE")) {
    notFound();
  }

  const gates = MODES.map((mode) => ({ ...mode, gate: canAdministerMoca(DEMO_MOKA_MANIFEST, mode.key) }));

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <nav aria-label="مسیر" className="flex flex-wrap gap-2 text-sm text-slate-500">
        <Link href="/speech" className="hover:text-brand-600">
          ارزیابی گفتار و زبان
        </Link>
        <span aria-hidden>/</span>
        <span className="text-slate-700">ارزیابی شناختی مونترال (موکا)</span>
      </nav>

      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-bl from-brand-600 via-brand-700 to-calm-700 px-6 py-8 text-white sm:px-10">
        <MocaGuideImage
          assetId="moca-cover-webp"
          eager
          className="pointer-events-none absolute -left-4 top-1/2 hidden w-56 -translate-y-1/2 rounded-3xl opacity-90 md:block lg:w-72"
        />
        <div className="relative md:me-64">
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-white/15 px-3 py-1">غربالگری شناختی چندحوزه‌ای</span>
            <span className="rounded-full bg-white/15 px-3 py-1">مجموع {toPersianDigits(MOCHA_TOTAL_MAX_SCORE)} نمره</span>
            <span className="rounded-full bg-white/15 px-3 py-1">{MOCHA_ESTIMATED_MINUTES}</span>
          </div>
          <h1 className="mt-4 text-2xl font-extrabold leading-relaxed sm:text-3xl">ارزیابی شناختی مونترال (MoCA)</h1>
          <p className="mt-1 text-xl font-bold text-brand-100">آزمون هوشمند شناختی مونترال — MoCA Beta</p>
          <p className="mt-2 rounded-xl bg-amber-400/20 px-3 py-2 text-base font-bold leading-8 text-amber-50 ring-1 ring-amber-200/40">
            این نسخه آزمایشی نرم‌افزار است و هنوز اعتبارسنجی بالینی کامل نشده است. نتایج آن نباید مبنای تشخیص یا تصمیم‌گیری درمانی قرار گیرند.
          </p>
          <p dir="ltr" className="mt-1 text-left text-sm text-brand-100/80">
            Montreal Cognitive Assessment (MoCA) — {MOCHA_CLINICAL_CLASSIFICATION}
          </p>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-brand-100/90">
            آزمون غربالگری شناختی چندحوزه‌ای فارسی (fa-IR) با اجرای راست‌به‌چپ؛ شامل حوزه‌های دیداری‌ـ‌فضایی/اجرایی،
            نام‌گذاری، توجه، زبان، انتزاع، یادآوری با تأخیر و جهت‌یابی، به‌علاوه‌ی ثبت فوریِ بدون نمره.
          </p>
          <Link
            href="/speech/moca/demo"
            className="mt-5 inline-block min-h-14 rounded-2xl bg-white px-6 py-3.5 text-lg font-extrabold text-brand-700 shadow hover:bg-brand-50"
          >
            شروع محیط نمایشی ارزیابی
          </Link>
        </div>
      </header>

      <section className="grid gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-extrabold">تجهیزات موردنیاز</h2>
          <ul className="mt-2 list-inside list-disc space-y-1.5 text-base leading-8 text-slate-700">
            <li>تبلت یا رایانه با صفحه‌ی لمسی یا موس</li>
            <li>میکروفون و بلندگو برای دستورهای صوتی و پاسخ گفتاری</li>
            <li>اتصال اینترنت پایدار برای ذخیره و همگام‌سازی امن پاسخ‌ها</li>
            <li>محیط آرام و نور کافی</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-extrabold">شرایط اجرا و نظارت متخصص</h2>
          <ul className="mt-2 list-inside list-disc space-y-1.5 text-base leading-8 text-slate-700">
            <li>اجرا تحت نظارت متخصص واجد شرایط انجام می‌شود؛ بدون کمک اطرافیان پاسخ ندهید.</li>
            <li>در طول آزمون، درست یا غلط بودن پاسخ‌ها نمایش داده نمی‌شود.</li>
            <li>می‌توانید هر زمان درخواست توقف کنید؛ ادامه در میانه‌ی یک تکلیف انجام نمی‌شود.</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 md:col-span-2">
          <h2 className="font-extrabold">حریم خصوصی و رضایت</h2>
          <p className="mt-2 text-base leading-8 text-slate-700">
            پیش از شروع، اهداف ارزیابی، نحوه‌ی نگهداری داده‌ها (پاسخ‌ها، ضبط‌های صوتی و نقاشی‌ها با کد پژوهشی و
            بدون نام در تحلیل‌ها) و حق انصراف در هر زمان توضیح داده و رضایت شما ثبت می‌شود. فایل‌های صوتی فقط
            برای متخصص تعیین‌شده و مدیر سیستم قابل دسترسی‌اند و در گزارش پژوهشی هرگز نام یا شناسه‌ی مستقیم شما
            صادر نمی‌شود.
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-7 text-amber-900">
        <p className="font-extrabold">نسخه‌ی نمایشی فاز ۱ — غیربالینی</p>
        <p className="mt-1">
          در این مرحله فقط معماری، چارچوب نمره‌دهی استاندارد و گیت مجوز پیاده‌سازی شده است و هیچ محتوای واقعی آزمون
          (محرک، واژه یا دستورالعمل رسمی) در سیستم وجود ندارد. اجرای بالینی تا زمان ورود نسخه‌ی مجاز فارسی و ثبت
          مجوز آن غیرفعال می‌ماند. نتایج احتمالی حالت نمایشی ارزش بالینی ندارند و تشخیص خودکار تولید نمی‌شود.
        </p>
      </section>

      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-right text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3">حوزه</th>
              <th className="px-4 py-3">عنوان انگلیسی</th>
              <th className="px-4 py-3">سقف نمره</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr>
              <td className="px-4 py-3 font-bold">{MOCHA_REGISTRATION_DOMAIN.titleFa}</td>
              <td className="px-4 py-3 text-slate-500">{MOCHA_REGISTRATION_DOMAIN.titleEn}</td>
              <td className="px-4 py-3">
                {toPersianDigits(MOCHA_REGISTRATION_DOMAIN.maxScore)}
                <span className="block text-[11px] text-slate-400">بدون نمره؛ پاسخ تلاش‌های یادگیری جداگانه ذخیره می‌شود</span>
              </td>
            </tr>
            {MOCHA_SCORED_DOMAINS.map((domain) => (
              <tr key={domain.key}>
                <td className="px-4 py-3 font-bold">{domain.titleFa}</td>
                <td className="px-4 py-3 text-slate-500">{domain.titleEn}</td>
                <td className="px-4 py-3">{toPersianDigits(domain.maxScore)}</td>
              </tr>
            ))}
            <tr className="bg-brand-50/60 font-extrabold">
              <td className="px-4 py-3">مجموع نمره‌ی خام</td>
              <td className="px-4 py-3 text-slate-500">Total</td>
              <td className="px-4 py-3">{toPersianDigits(MOCHA_TOTAL_MAX_SCORE)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        {gates.map((mode) => (
          <div key={mode.key} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="font-extrabold">{mode.label}</p>
            <p className={`mt-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${mode.gate.allowed ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
              {mode.gate.allowed ? "مجاز" : "غیرفعال"}
            </p>
            <p className="mt-2 text-xs leading-5 text-slate-500">{mode.gate.reason}</p>
            {mode.key === "RESEARCH_DEMO" && mode.gate.allowed && (
              <Link
                href="/speech/moca/demo"
                className="mt-3 inline-block min-h-12 rounded-xl bg-brand-600 px-4 py-3 text-base font-bold text-white hover:bg-brand-700"
              >
                ورود به محیط نمایشی
              </Link>
            )}
            {mode.key === "RESEARCH_DEMO" && mode.gate.allowed && (
              <Link
                href="/speech/moca/verbal"
                className="mt-3 inline-block min-h-12 rounded-xl border border-slate-300 px-4 py-3 text-base font-bold text-slate-700 hover:bg-slate-50"
              >
                موتور کلامی نمایشی
              </Link>
            )}
            {mode.key === "RESEARCH_DEMO" && mode.gate.allowed && (
              <Link
                href="/speech/moca/ai-demo"
                className="mt-3 inline-block min-h-12 rounded-xl border border-slate-300 px-4 py-3 text-base font-bold text-slate-700 hover:bg-slate-50"
              >
                خط لوله‌ی AI نمایشی
              </Link>
            )}
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">شروع ارزیابی</h2>
        <p className="mt-1 text-sm text-slate-600">
          اجرای آزمون در فازهای بعد و پس از ورود محتوای مجاز فعال می‌شود. متخصصان می‌توانند پس از فعال‌سازی، جلسه را
          برای مراجع مجاز خود ایجاد و بر فرایند نظارت و بازبینی کنند.
        </p>
        <button
          type="button"
          disabled
          className="mt-3 cursor-not-allowed rounded-xl bg-slate-300 px-5 py-3 font-bold text-slate-600"
        >
          شروع ارزیابی (غیرفعال — در انتظار مجوز محتوا)
        </button>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/moca/history" className="inline-block rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50">
            سوابق و روند طولی من
          </Link>
          <Link href="/speech/moca/validation" className="inline-block rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50">
            ابزار اعتبارسنجی بالینی
          </Link>
        </div>
        <p className="mt-3 text-sm leading-7 text-slate-500">
          این آزمون ابزار غربالگری است و تشخیص پزشکی محسوب نمی‌شود؛ شروع بالینی آن تا احراز مجوز محتوا،
          اعتبارسنجی و بررسی امنیت (پرچم‌های انتشار) غیرفعال می‌ماند.
        </p>
      </section>
    </div>
  );
}
