import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { resolveMocaFeatureFlags } from "@/lib/moca/feature-flags";
import MocaVerbalDemo from "@/components/moca/MocaVerbalDemo";

export const metadata: Metadata = {
  title: "موتور اجرای کلامی موکا (نمایشی)",
  description:
    "محیط نمایشی موتور اجرای کلامی فارسی MoCA: دستور صوتی، ضبط پاسخ، نرمال‌سازی متن فارسی و کنترلر قطعی. فاقد اعتبار بالینی.",
  robots: { index: false, follow: false },
};

export default async function MocaVerbalPage() {
  const assessment = await db.speechAssessment.findUnique({
    where: { slug: "moca" },
    select: { published: true, status: true },
  });
  if (!assessment?.published || (assessment.status !== "IN_DEVELOPMENT" && assessment.status !== "AVAILABLE")) {
    notFound();
  }
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/speech/moca/verbal");
  if (!resolveMocaFeatureFlags().demoEnabled) notFound();

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <nav aria-label="مسیر" className="flex flex-wrap gap-2 text-sm text-slate-500">
        <Link href="/speech" className="hover:text-brand-600">
          ارزیابی گفتار و زبان
        </Link>
        <span aria-hidden>/</span>
        <Link href="/speech/moca" className="hover:text-brand-600">
          ارزیابی شناختی مونترال (موکا)
        </Link>
        <span aria-hidden>/</span>
        <span className="text-slate-700">موتور کلامی نمایشی</span>
      </nav>

      <header className="rounded-3xl bg-gradient-to-bl from-brand-600 via-brand-700 to-calm-700 px-6 py-6 text-white">
        <h1 className="text-2xl font-extrabold">موتور اجرای کلامی فارسی (نمایشی)</h1>
        <p className="mt-1 text-sm leading-7 text-brand-100/90">
          دستور صوتی، ضبط پاسخ و نرمال‌سازی متن فارسی با کنترلر قطعی — محرک‌ها نمایشی‌اند، چیزی روی سرور ذخیره
          نمی‌شود و نتیجه‌ی بالینی ندارد.
        </p>
      </header>

      <MocaVerbalDemo />
    </div>
  );
}
