import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { formatTehran } from "@/lib/tehran-time";
import { canReviewMocaSession } from "@/lib/moca/access";
import { resolveMocaActor } from "@/lib/moca/access.server";
import { MOCHA_SCORED_DOMAINS, type MocaScoredDomainKey, type MocaSessionStatus } from "@/lib/moca/types";
import MocaSpecialistMonitor, { type MocaMonitorSnapshot } from "@/components/moca/MocaSpecialistMonitor";
import MocaMonitorRefresher from "@/components/moca/MocaMonitorRefresher";

export const metadata: Metadata = {
  title: "پایش متخصص آزمون موکا",
  robots: { index: false, follow: false },
};

const MODE_LABELS: Record<string, string> = {
  SPECIALIST: "اجرای توسط متخصص",
  AI_SUPERVISED: "تحت نظارت هوش مصنوعی",
  RESEARCH_DEMO: "نمایشی/پژوهشی (غیربالینی)",
};

const CONSENT_LABELS: Record<string, string> = {
  GRANTED: "ثبت‌شده",
  PENDING: "در انتظار",
  DECLINED: "ردشده",
  WITHDRAWN: "لغوشده",
};

function parseArrayCount(json: string | null | undefined): number {
  try {
    const parsed = JSON.parse(json ?? "[]") as unknown;
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

/**
 * پایش متخصص (فاز ۷): با ?session= داده‌ی واقعی همان جلسه (فقط‌خواندنی، بدون پاسخ/محرک)
 * و تازه‌سازی هر ۵ ثانیه؛ بدون پارامتر، نمایشیِ برچسب‌دار قبلی می‌ماند.
 * دسترسی حالت واقعی: مدیر یا متخصص تعیین‌شده‌ی تأییدشده (canReview) — بیمار هرگز.
 */
export default async function MocaMonitorPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/speech/moca/monitor");

  const profile =
    user.role === "ADMIN"
      ? null
      : await db.clinicianProfile.findUnique({ where: { userId: user.id }, select: { status: true } });
  const allowed = user.role === "ADMIN" || profile?.status === "APPROVED";
  if (!allowed) notFound();

  const { session: sessionId } = await searchParams;

  if (!sessionId) {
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
    const ownSessions = await db.mocaSession.findMany({
      where: user.role === "ADMIN" ? {} : { specialistId: user.id },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, status: true, createdAt: true },
    });
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <nav aria-label="مسیر" className="flex flex-wrap gap-2 text-sm text-slate-500">
          <Link href="/speech" className="hover:text-brand-600">ارزیابی گفتار و زبان</Link>
          <span aria-hidden>/</span>
          <Link href="/speech/moca" className="hover:text-brand-600">ارزیابی شناختی مونترال (موکا)</Link>
          <span aria-hidden>/</span>
          <span className="text-slate-700">پایش متخصص</span>
        </nav>
        {ownSessions.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="font-extrabold">جلسه‌های واقعی — پایش زنده</h2>
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {ownSessions.map((s) => (
                <li key={s.id}>
                  <Link href={`/speech/moca/monitor?session=${s.id}`} className="flex justify-between py-2 font-bold text-brand-700 underline">
                    <span>جلسه‌ی {s.id.slice(-6)}</span>
                    <span className="font-normal text-slate-500">{s.status} ـ {formatTehran(s.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <MocaSpecialistMonitor snapshot={snapshot} demo />
      </div>
    );
  }

  const session = await db.mocaSession.findUnique({
    where: { id: sessionId },
    include: {
      patient: { select: { firstName: true, lastName: true, username: true } },
      version: { select: { contentVersion: true } },
    },
  });
  if (!session) notFound();
  const actor = await resolveMocaActor(user);
  if (!canReviewMocaSession(actor, session)) notFound();

  const [totalItems, responses, recordings, evaluations] = await Promise.all([
    db.mocaAssessmentItem.count({ where: { versionId: session.versionId } }),
    db.mocaResponse.findMany({
      where: { sessionId },
      select: { itemKey: true, domain: true, missing: true, processingStatus: true },
    }),
    db.mocaAudioRecording.findMany({
      where: { sessionId },
      select: { id: true, durationMs: true },
    }),
    db.mocaAiEvaluation.groupBy({
      by: ["status"],
      where: { sessionId },
      _count: { _all: true },
    }),
  ]);
  const items = await db.mocaAssessmentItem.findMany({
    where: { versionId: session.versionId },
    orderBy: { order: "asc" },
    select: { key: true, domain: true },
  });
  const answeredKeys = new Set(responses.map((r) => r.itemKey));
  const currentItem = items.find((item) => !answeredKeys.has(item.key)) ?? null;
  const pendingReviews = evaluations.filter((e) => e.status === "PENDING").reduce((sum, e) => sum + e._count._all, 0);
  const sttCounts = responses.reduce<Record<string, number>>((acc, r) => {
    acc[r.processingStatus] = (acc[r.processingStatus] ?? 0) + 1;
    return acc;
  }, {});

  const snapshot: MocaMonitorSnapshot = {
    sessionLabel: `جلسه‌ی ${session.id.slice(-6)} ـ نسخه‌ی ${session.version.contentVersion}`,
    status: session.status as MocaSessionStatus,
    administrationModeLabel: MODE_LABELS[session.administrationMode] ?? session.administrationMode,
    consentStatusLabel: CONSENT_LABELS[session.consentStatus] ?? session.consentStatus,
    currentDomain: currentItem && MOCHA_SCORED_DOMAINS.some((d) => d.key === currentItem.domain)
      ? (currentItem.domain as MocaScoredDomainKey)
      : null,
    currentItemKey: currentItem?.key ?? null,
    progressPercent: totalItems ? (responses.length / totalItems) * 100 : 0,
    interruptionFlagged: session.interruptionFlagged,
    startedAtLabel: formatTehran(session.startedAt ?? session.createdAt),
    patientCodeLabel:
      [session.patient.firstName, session.patient.lastName].filter(Boolean).join(" ") || session.patient.username || "—",
    currentTaskLabel: currentItem
      ? (MOCHA_SCORED_DOMAINS.find((d) => d.key === currentItem.domain)?.titleFa ?? currentItem.domain)
      : "همه‌ی اقلام پاسخ گرفته‌اند",
    recordingStatusLabel: `${recordings.length} ضبط`,
    transcriptionStatusLabel: `تکمیل‌شده: ${sttCounts["COMPLETED"] ?? 0}، در انتظار: ${sttCounts["PENDING"] ?? 0}، در حال پردازش: ${sttCounts["PROCESSING"] ?? 0}، ناموفق: ${sttCounts["FAILED"] ?? 0}`,
    audioQualityLabel: `اقلام بی‌پاسخ: ${responses.filter((r) => r.missing).length}`,
    technicalInterruptionsLabel: `${parseArrayCount(session.technicalInterruptionsJson)} وقفه‌ی فنی ثبت‌شده`,
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <MocaMonitorRefresher enabled />
      <nav aria-label="مسیر" className="flex flex-wrap gap-2 text-sm text-slate-500">
        <Link href="/speech" className="hover:text-brand-600">ارزیابی گفتار و زبان</Link>
        <span aria-hidden>/</span>
        <Link href="/speech/moca" className="hover:text-brand-600">ارزیابی شناختی مونترال (موکا)</Link>
        <span aria-hidden>/</span>
        <Link href="/speech/moca/monitor" className="hover:text-brand-600">پایش متخصص</Link>
        <span aria-hidden>/</span>
        <span className="text-slate-700">جلسه‌ی {session.id.slice(-6)}</span>
      </nav>
      <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
        پایش زنده هر ۵ ثانیه تازه می‌شود. اقلام در انتظار بازبینی متخصص: {pendingReviews} ـ پاسخ‌های ذخیره‌شده:{" "}
        {responses.length} از {totalItems}. پاسخ‌ها و محرک‌ها در این نما نمایش داده نمی‌شوند.
      </p>
      <MocaSpecialistMonitor snapshot={snapshot} demo={false} />
    </div>
  );
}
