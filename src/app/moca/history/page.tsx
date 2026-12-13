import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatTehran } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";

export const metadata: Metadata = { title: "سوابق ارزیابی موکا", robots: { index: false, follow: false } };

const MODE_LABELS: Record<string, string> = {
  SPECIALIST: "اجرا توسط متخصص",
  AI_SUPERVISED: "تحت نظارت هوش مصنوعی",
  RESEARCH_DEMO: "نمایشی/پژوهشی",
};

const STATUS_LABELS: Record<string, string> = {
  CREATED: "ساخته‌شده",
  CONSENT_PENDING: "در انتظار رضایت",
  READY: "آماده",
  IN_PROGRESS: "در حال اجرا",
  PAUSED: "متوقف",
  TECHNICAL_INTERRUPTION: "وقفه‌ی فنی",
  COMPLETED: "تکمیل‌شده",
  AI_PROCESSING: "در حال پردازش",
  PENDING_SPECIALIST_REVIEW: "در انتظار تأیید متخصص",
  FINALIZED: "نهایی‌شده",
  CANCELLED: "لغوشده",
};

export default async function MocaHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const user = await requireUser("/moca/history");
  const { ok, error } = await searchParams;
  const sessions = await db.mocaSession.findMany({
    where: { patientId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      version: { select: { contentVersion: true } },
      finalResult: { select: { rawTotalScore: true, adjustedTotalScore: true, finalizedAt: true } },
    },
  });

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-gradient-to-l from-brand-50 to-calm-50 p-5">
        <p className="text-xs text-slate-500">پرونده‌ی من</p>
        <h1 className="text-2xl font-extrabold">سوابق ارزیابی شناختی مونترال (موکا)</h1>
        <p className="mt-1 text-sm text-slate-600">
          آزمون غربالگری شناختی چندحوزه‌ای (۳۰ نمره)؛ نمره‌ها فقط پس از تأیید متخصص نمایش داده می‌شوند و این آزمون
          به‌تنهایی تشخیص پزشکی محسوب نمی‌شود.
        </p>
        <Link href="/moca/longitudinal" className="mt-3 inline-block rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
          مشاهده‌ی روند طولی نمرات
        </Link>
      </div>

      {ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{ok}</p>}
      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

      {sessions.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          هنوز ارزیابی موکایی برای شما ثبت نشده است. در صورت نیاز، متخصص شما جلسه ایجاد می‌کند.
        </p>
      ) : (
        <ul className="space-y-3">
          {sessions.map((session) => (
            <li key={session.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-extrabold">
                    {MODE_LABELS[session.administrationMode] ?? session.administrationMode}
                    <span className="mr-2 text-sm font-normal text-slate-500">نسخه {session.version.contentVersion}</span>
                  </p>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {formatTehran(session.completedAt ?? session.createdAt)} ـ وضعیت: {STATUS_LABELS[session.status] ?? session.status}
                  </p>
                </div>
                {session.finalResult ? (
                  <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">
                    نمره‌ی نهایی: {toPersianDigits(session.finalResult.adjustedTotalScore)} از ۳۰
                    <span className="block text-xs font-normal">خام: {toPersianDigits(session.finalResult.rawTotalScore)}</span>
                  </p>
                ) : (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">در انتظار تأیید متخصص</p>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href={`/speech/moca/report/${session.id}`} className="rounded-lg border border-brand-300 px-3 py-1.5 text-sm font-bold text-brand-700 hover:bg-brand-50">
                  مشاهده‌ی گزارش
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
