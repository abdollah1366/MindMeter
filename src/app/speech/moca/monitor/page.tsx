import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import MocaSpecialistMonitor, { type MocaMonitorSnapshot } from "@/components/moca/MocaSpecialistMonitor";

export const metadata: Metadata = {
  title: "پایش متخصص آزمون موکا",
  robots: { index: false, follow: false },
};

/**
 * رابط پایش متخصص — نمایشی (حسابرسی فاز ۶: هنوز به MocaSession واقعی وصل نیست).
 * دسترسی: مدیر سایت یا متخصص تأییدشده. اسنپ‌شات ثابت نمایشی است و هیچ داده‌ای
 * به سرور نمی‌فرستد؛ اجرای واقعی جلسه در /speech/moca/run/[sessionId] انجام می‌شود.
 */
export default async function MocaMonitorPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/speech/moca/monitor");

  const profile =
    user.role === "ADMIN"
      ? null
      : await db.clinicianProfile.findUnique({ where: { userId: user.id }, select: { status: true } });
  const allowed = user.role === "ADMIN" || profile?.status === "APPROVED";
  if (!allowed) notFound();

  const snapshot: MocaMonitorSnapshot = {
    sessionLabel: "جلسه‌ی نمایشی موکا",
    status: "IN_PROGRESS",
    administrationModeLabel: "نمایشی/پژوهشی",
    consentStatusLabel: "ثبت‌شده (نمایشی)",
    currentDomain: "attention",
    currentItemKey: "serial-seven",
    progressPercent: 38,
    interruptionFlagged: false,
    startedAtLabel: "شروع نمایشی",
    patientCodeLabel: "DEMO-001",
    currentTaskLabel: "فراخنای ارقام معکوس (نمایشی)",
    microphoneStatusLabel: "متصل و فعال (نمایشی)",
    audioQualityLabel: "خوب — نویز محیط کم",
    recordingStatusLabel: "در حال ضبط قلم جاری",
    transcriptionStatusLabel: "در انتظار ضبط (ناهمگن)",
    technicalInterruptionsLabel: "۰ مورد",
  };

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
        <span className="text-slate-700">پایش متخصص</span>
      </nav>

      <MocaSpecialistMonitor snapshot={snapshot} demo />
    </div>
  );
}
