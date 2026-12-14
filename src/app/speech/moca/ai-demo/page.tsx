import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { resolveMocaFeatureFlags } from "@/lib/moca/feature-flags";
import MocaAiDemo from "@/components/moca/MocaAiDemo";

export const metadata: Metadata = {
  title: "خط لوله‌ی AI آزمون موکا (نمایشی)",
  description: "محیط نمایشی ارزیابی هوش مصنوعی MoCA: پیشنهاد نمره، شواهد، نشانگرهای آزمایشی و جداسازی از نمره‌ی استاندارد. بدون اعتبار بالینی.",
  robots: { index: false, follow: false },
};

export default async function MocaAiDemoPage() {
  const assessment = await db.speechAssessment.findUnique({
    where: { slug: "moca" },
    select: { published: true, status: true },
  });
  if (!assessment?.published || (assessment.status !== "IN_DEVELOPMENT" && assessment.status !== "AVAILABLE")) {
    notFound();
  }
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/speech/moca/ai-demo");
  if (!resolveMocaFeatureFlags().demoEnabled) notFound();

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <nav aria-label="مسیر" className="flex flex-wrap gap-2 text-sm text-slate-500">
        <Link href="/speech" className="hover:text-brand-600">ارزیابی گفتار و زبان</Link>
        <span aria-hidden>/</span>
        <Link href="/speech/moca" className="hover:text-brand-600">ارزیابی شناختی مونترال (موکا)</Link>
        <span aria-hidden>/</span>
        <span className="text-slate-700">خط لوله‌ی AI نمایشی</span>
      </nav>

      <header className="rounded-3xl bg-gradient-to-bl from-brand-600 via-brand-700 to-calm-700 px-6 py-6 text-white">
        <h1 className="text-2xl font-extrabold">خط لوله‌ی ارزیابی AI (نمایشی)</h1>
        <p className="mt-1 text-sm leading-7 text-brand-100/90">
          پیشنهاد نمره فقط بر اساس روبریک نمایشی ساخته می‌شود، همیشه نیازمند بازبینی متخصص است و هرگز به‌صورت
          خودکار وارد نمره‌ی استاندارد MoCA نمی‌شود.
        </p>
      </header>

      <MocaAiDemo />
    </div>
  );
}
