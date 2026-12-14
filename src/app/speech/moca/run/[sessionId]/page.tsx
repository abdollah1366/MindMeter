import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { canAccessMocaSession } from "@/lib/moca/access";
import { resolveMocaActor } from "@/lib/moca/access.server";
import { resolveMocaFeatureFlags } from "@/lib/moca/feature-flags";
import MocaAssessmentFlow from "@/components/moca/MocaAssessmentFlow";

export const metadata: Metadata = {
  title: "اجرای ارزیابی موکا",
  description: "اجرای جلسه‌ی ارزیابی شناختی مونترال روی جلسه‌ی مشخص؛ نتایج خام برای بازبینی متخصص ذخیره می‌شود.",
  robots: { index: false, follow: false },
};

/**
 * صفحه‌ی اجرای واقعی روی جلسه (حسابرسی فاز ۶): فقط صاحب جلسه/متخصص تعیین‌شده/مدیر،
 * با رضایت GRANTED و جلسه‌ی باز. نتایج پس از اجرا ذخیره و جلسه COMPLETED می‌شود.
 */
export default async function MocaRunPage({
  params,
  searchParams,
}: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { sessionId } = await params;
  const { error } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/speech/moca/run/${sessionId}`);
  if (!resolveMocaFeatureFlags().demoEnabled) notFound();

  const session = await db.mocaSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      patientId: true,
      specialistId: true,
      status: true,
      consentStatus: true,
      version: { select: { contentVersion: true } },
    },
  });
  if (!session) notFound();
  if (!canAccessMocaSession(await resolveMocaActor(user), session)) notFound();
  if (session.status === "FINALIZED" || session.status === "CANCELLED") notFound();

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <nav aria-label="مسیر" className="flex flex-wrap gap-2 text-sm text-slate-500">
        <Link href="/speech" className="hover:text-brand-600">ارزیابی گفتار و زبان</Link>
        <span aria-hidden>/</span>
        <Link href="/speech/moca" className="hover:text-brand-600">ارزیابی شناختی مونترال (موکا)</Link>
        <span aria-hidden>/</span>
        <span className="text-slate-700">اجرای جلسه</span>
      </nav>

      <header className="rounded-3xl bg-gradient-to-bl from-brand-600 via-brand-700 to-calm-700 px-6 py-6 text-white">
        <h1 className="text-2xl font-extrabold">اجرای جلسه‌ی ارزیابی شناختی مونترال</h1>
        <p className="mt-1 text-sm leading-7 text-brand-100/90">
          نسخه‌ی محتوا: <span dir="ltr">{session.version.contentVersion}</span>
          {session.consentStatus !== "GRANTED" && (
            <span className="block font-bold text-amber-200">
              توجه: رضایت این جلسه هنوز ثبت نشده است؛ نتایج ذخیره نخواهند شد.
            </span>
          )}
        </p>
      </header>

      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

      <MocaAssessmentFlow sessionId={session.id} />
    </div>
  );
}
