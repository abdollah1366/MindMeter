import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { toPersianDigits } from "@/lib/scoring";
import {
  DEMO_STIMULUS_ASSETS,
  INTERFACE_COVER_ASSET,
  PRACTICE_ILLUSTRATION_ASSET,
  PRACTICE_POINT_ASSET,
} from "@/lib/moca/assets";
import { MOCHA_SCORED_DOMAINS, MOCHA_REGISTRATION_DOMAIN } from "@/lib/moca/types";
import MocaPreviewDeviceCheck from "@/components/moca/MocaPreviewDeviceCheck";
import MocaStimulusRenderer from "@/components/moca/MocaStimulusRenderer";

export const metadata: Metadata = { title: "پیش‌نمایش متخصص آزمون موکا", robots: { index: false, follow: false } };

const DOMAIN_COMPONENTS = [
  { domain: "visuospatialExecutive", component: "VisuospatialTask", note: "بوم نقاشی + اتصال نقطه (بدون اصلاح در نمایشی)" },
  { domain: "naming", component: "NamingTask", note: "پاسخ صوتی/متنی کلامی" },
  { domain: "registration", component: "RegistrationTask", note: "سه تلاش یادگیری پشت سر هم، بدون نمره" },
  { domain: "attention", component: "AttentionTask", note: "فراخنای ارقام کلامی + هوشیاری لمسی نمایشی" },
  { domain: "language", component: "LanguageTask", note: "تکرار جمله + روانی کلامی ۶۰ ثانیه‌ای" },
  { domain: "abstraction", component: "AbstractionTask", note: "شباهت‌ها (کلامی)" },
  { domain: "delayedRecall", component: "DelayedRecallTask", note: "خودانگیخته سپس سرنخ جدا — واژه‌ها نمایش داده نمی‌شوند" },
  { domain: "orientation", component: "OrientationTask", note: "پرسش‌های زمانی/مکانی (کلامی)" },
] as const;

/** دارایی بالینیِ غیرمجاز برای نمایش گیت رندرکننده (هرگز محرک واقعی نیست). */
const GUARD_DEMO_ASSET = {
  stimulusId: "moca-guard-demo",
  assessmentVersion: "fa-demo-1.0.0",
  itemKey: "clock-drawing",
  kind: "image-png" as const,
  path: "/moca-assets/clinical/guard-demo.png",
  displayWidth: 800,
  displayHeight: 600,
  licenseStatus: "PENDING" as const,
  approvedForClinicalUse: false,
  area: "authorized" as const,
  contentHash: null,
  generated: false,
  altTextFa: "دارایی نمایشی گیت ایمنی",
};

/**
 * پیش‌نمایش متخصص (جدا از حالت بیمار): بخش‌های ارزیابی، نسخه‌های دارایی،
 * بررسی سازگاری این دستگاه و گیت ایمنی رندرکننده. فقط مدیر یا متخصص تأییدشده.
 */
export default async function MocaSpecialistPreviewPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/speech/moca/preview");
  if (user.role !== "ADMIN") {
    const profile = await db.clinicianProfile.findUnique({ where: { userId: user.id }, select: { status: true } });
    if (profile?.status !== "APPROVED") notFound();
  }

  const assets = [...DEMO_STIMULUS_ASSETS, PRACTICE_ILLUSTRATION_ASSET, PRACTICE_POINT_ASSET, INTERFACE_COVER_ASSET];

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <nav aria-label="مسیر" className="flex flex-wrap gap-2 text-sm text-slate-500">
        <Link href="/speech" className="hover:text-brand-600">ارزیابی گفتار و زبان</Link>
        <span aria-hidden>/</span>
        <Link href="/speech/moca" className="hover:text-brand-600">ارزیابی شناختی مونترال (موکا)</Link>
        <span aria-hidden>/</span>
        <span className="text-slate-700">پیش‌نمایش متخصص</span>
      </nav>

      <header className="rounded-3xl bg-gradient-to-bl from-brand-600 via-brand-700 to-calm-700 px-6 py-6 text-white">
        <h1 className="text-2xl font-extrabold">پیش‌نمایش متخصص آزمون موکا</h1>
        <p className="mt-1 text-sm leading-7 text-brand-100/90">
          این محیط فقط برای متخصص است و از حالت بیمار جداست. محتوای نمایشی فعال است؛ محتوای بالینی فقط با نسخه‌ی
          مجاز و مجوز معتبر نمایش داده می‌شود.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/speech/moca/demo" className="rounded-xl bg-white px-4 py-2.5 text-sm font-extrabold text-brand-700 hover:bg-brand-50">اجرای دمو</Link>
          <Link href="/speech/moca/verbal" className="rounded-xl bg-white/15 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/25">موتور کلامی نمایشی</Link>
          <Link href="/speech/moca/ai-demo" className="rounded-xl bg-white/15 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/25">خط لوله‌ی AI نمایشی</Link>
          <Link href="/speech/moca/monitor" className="rounded-xl bg-white/15 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/25">پایش نمایشی</Link>
        </div>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">بخش‌های ارزیابی و کامپوننت آن‌ها</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {DOMAIN_COMPONENTS.map((entry) => {
            const spec =
              entry.domain === "registration"
                ? MOCHA_REGISTRATION_DOMAIN
                : MOCHA_SCORED_DOMAINS.find((domain) => domain.key === entry.domain);
            return (
              <div key={entry.domain} className="rounded-xl bg-slate-50 p-3 text-sm">
                <p className="font-bold">
                  {spec?.titleFa ?? entry.domain} <span className="font-normal text-slate-400">({toPersianDigits(spec?.maxScore ?? 0)} نمره)</span>
                </p>
                <p className="mt-0.5 font-mono text-xs text-slate-500" dir="ltr">{entry.component}</p>
                <p className="mt-1 text-slate-600">{entry.note}</p>
              </div>
            );
          })}
          <div className="rounded-xl bg-slate-50 p-3 text-sm">
            <p className="font-bold">ترتیب اجرا</p>
            <p className="mt-1 leading-6 text-slate-600">
              دیداری‌ـ‌فضایی/اجرایی ← نام‌گذاری ← ثبت فوری ← توجه ← زبان ← انتزاع ← یادآوری با تأخیر ← جهت‌یابی
              (ثبت فوری و یادآوری با تأخیر با فعالیت‌های مداخله‌گر فاصله دارند.)
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">بررسی سازگاری این دستگاه</h2>
        <div className="mt-3">
          <MocaPreviewDeviceCheck />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">گیت ایمنی رندرکننده (نمایش زنده)</h2>
        <p className="mt-1 text-sm leading-7 text-slate-600">
          دارایی زیر در پوشه‌ی authorized قرار دارد اما مجوز/تأیید بالینی ندارد؛ رندرکننده باید آن را رد کند:
        </p>
        <div className="mt-3 max-w-md">
          <MocaStimulusRenderer asset={GUARD_DEMO_ASSET} />
        </div>
      </section>

      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">رجیستری دارایی‌ها ({toPersianDigits(assets.length)} دارایی نمایشی)</h2>
        <table className="mt-3 min-w-full text-sm">
          <thead className="text-right text-xs text-slate-500">
            <tr>
              <th className="py-2">شناسه</th>
              <th className="py-2">نوع</th>
              <th className="py-2">ناحیه</th>
              <th className="py-2">مجوز</th>
              <th className="py-2">تأیید بالینی</th>
              <th className="py-2">هش محتوا</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {assets.map((asset) => (
              <tr key={asset.stimulusId}>
                <td className="py-2 font-mono text-xs" dir="ltr">{asset.stimulusId}</td>
                <td className="py-2">{asset.kind}</td>
                <td className="py-2">{asset.area}</td>
                <td className="py-2">{asset.licenseStatus}</td>
                <td className="py-2">{asset.approvedForClinicalUse ? "مجاز" : "غیرمجاز"}</td>
                <td className="py-2 font-mono text-xs" dir="ltr">{asset.contentHash ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs leading-6 text-slate-500">
          محتوای بالینی مجاز در این نسخه وارد نشده است؛ دارایی‌های clinical/authorized خالی‌اند و هر دارایی
          آینده باید هش SHA-256 و مجوز AUTHORIZED داشته باشد تا رندر شود.
        </p>
      </section>
    </div>
  );
}
