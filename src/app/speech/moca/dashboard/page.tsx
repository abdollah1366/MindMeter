import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { formatTehran } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";
import { canAccessMocaSession } from "@/lib/moca/access";
import { resolveMocaActor } from "@/lib/moca/access.server";
import { buildLongitudinalSeries, domainChangeSummary } from "@/lib/moca/longitudinal";
import { MOCHA_SCORED_DOMAINS } from "@/lib/moca/types";

export const metadata: Metadata = { title: "داشبورد متخصص موکا", robots: { index: false, follow: false } };

const PAGE_SIZE = 25;

function logicalReviewState(session: {
  status: string;
  finalResult: { adjustedTotalScore: number } | null;
  pendingEvals: number;
  approvedEvals: number;
}): string {
  if (session.finalResult) return "گزارش نهایی صادر شده";
  if (session.status === "PENDING_SPECIALIST_REVIEW") return "در انتظار بازبینی متخصص";
  if (session.status === "AI_PROCESSING") return "پردازش هوش مصنوعی در جریان";
  if (session.status === "COMPLETED") return "تکمیل اجرا — آماده پردازش/بازبینی";
  if (session.approvedEvals > 0) return "بازبینی در جریان";
  void session.pendingEvals;
  return session.status;
}

export default async function MocaSpecialistDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; patient?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/speech/moca/dashboard");
  const isAdmin = user.role === "ADMIN";
  if (!isAdmin) {
    const profile = await db.clinicianProfile.findUnique({ where: { userId: user.id }, select: { status: true } });
    if (profile?.status !== "APPROVED") notFound();
  }
  const { page: pageRaw, patient: patientParam } = await searchParams;
  const page = Math.max(1, Number(pageRaw) || 1);

  const where = isAdmin ? {} : { specialistId: user.id };
  const [total, sessions] = await Promise.all([
    db.mocaSession.count({ where }),
    db.mocaSession.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        patient: { select: { id: true, firstName: true, lastName: true, username: true } },
        version: { select: { contentVersion: true } },
        finalResult: { select: { adjustedTotalScore: true, rawTotalScore: true } },
        domainScores: { select: { domain: true, score: true } },
        _count: {
          select: {
            aiEvaluations: true,
            responses: true,
            audioRecordings: true,
          },
        },
      },
    }),
  ]);

  const sessionIds = sessions.map((s) => s.id);
  const [pendingBySession, failedBySession] = await Promise.all([
    db.mocaAiEvaluation.groupBy({
      by: ["sessionId"],
      where: { sessionId: { in: sessionIds }, status: "PENDING" },
      _count: { _all: true },
    }),
    db.mocaResponse.groupBy({
      by: ["sessionId"],
      where: { sessionId: { in: sessionIds }, processingStatus: "FAILED" },
      _count: { _all: true },
    }),
  ]);
  const pendingMap = new Map(pendingBySession.map((r) => [r.sessionId, r._count._all]));
  const failedMap = new Map(failedBySession.map((r) => [r.sessionId, r._count._all]));
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  let longitudinal: React.ReactNode = null;
  if (patientParam) {
    const patientSessions = await db.mocaSession.findMany({
      where: { patientId: patientParam, finalResult: { isNot: null } },
      orderBy: { completedAt: "asc" },
      include: {
        version: { select: { contentVersion: true } },
        finalResult: { select: { rawTotalScore: true, educationAdjustment: true, adjustedTotalScore: true } },
        domainScores: { select: { domain: true, score: true } },
      },
    });
    const first = patientSessions[0];
    if (first && !isAdmin && first.specialistId !== user.id) notFound();
    if (first) {
      const actor = await resolveMocaActor(user);
      if (!canAccessMocaSession(actor, first)) notFound();
    }
    const series = buildLongitudinalSeries(
      patientSessions.map((s) => ({
        sessionId: s.id,
        completedAt: s.completedAt ?? s.createdAt,
        contentVersion: s.version.contentVersion,
        administrationMode: s.administrationMode,
        rawTotal: s.finalResult?.rawTotalScore ?? null,
        educationAdjustment: s.finalResult?.educationAdjustment ?? 0,
        adjustedTotal: s.finalResult?.adjustedTotalScore ?? null,
        domains: Object.fromEntries(s.domainScores.map((d) => [d.domain, d.score])) as Record<string, number | null>,
      })),
    );
    const changes = domainChangeSummary(series);
    longitudinal = (
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">مقایسه طولی مراجع</h2>
        {series.points.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">ارزیابی نهایی‌شده‌ای برای این مراجع وجود ندارد.</p>
        ) : (
          <>
            <div className="mt-2 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-right text-xs text-slate-500">
                  <tr><th className="py-1.5">تاریخ</th><th className="py-1.5">نسخه</th><th className="py-1.5">شیوه</th><th className="py-1.5">خام</th><th className="py-1.5">اصلاح تحصیل</th><th className="py-1.5">نهایی</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {series.points.map((p) => (
                    <tr key={p.sessionId}>
                      <td className="py-1.5">{formatTehran(new Date(p.completedAt))}</td>
                      <td className="py-1.5" dir="ltr">{p.contentVersion}</td>
                      <td className="py-1.5">{p.administrationMode}</td>
                      <td className="py-1.5">{p.rawTotal === null ? "—" : toPersianDigits(p.rawTotal)}</td>
                      <td className="py-1.5">{toPersianDigits(p.educationAdjustment)}</td>
                      <td className="py-1.5 font-bold">{p.adjustedTotal === null ? "—" : toPersianDigits(p.adjustedTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
              {changes.map((c) => (
                <p key={c.domain} className="rounded-lg bg-slate-50 px-3 py-1.5">
                  {MOCHA_SCORED_DOMAINS.find((d) => d.key === c.domain)?.titleFa ?? c.domain}:{" "}
                  {c.first === null ? "—" : toPersianDigits(c.first)} ← {c.last === null ? "—" : toPersianDigits(c.last)}
                  {c.delta !== null ? ` (تغییر ${c.delta >= 0 ? "+" : ""}${toPersianDigits(c.delta)})` : ""}
                </p>
              ))}
            </div>
            {series.flags.map((f, i) => (
              <p key={i} className="mt-1 rounded-lg bg-amber-50 px-3 py-1.5 text-sm text-amber-900">⚠ {f.detailFa}</p>
            ))}
            <p className="mt-2 text-xs leading-6 text-slate-500">
              تغییرها صرفاً توصیفی‌اند؛ اثربخشی درمان یا تغییر بالینی از آن‌ها استنتاج نمی‌شود و RCI فقط با پارامتر پایایی معتبر محاسبه می‌شود.
            </p>
          </>
        )}
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="rounded-2xl bg-gradient-to-l from-brand-600 to-calm-700 p-5 text-white">
        <p className="text-xs opacity-80">داشبورد متخصص</p>
        <h1 className="text-2xl font-extrabold">جلسه‌های ارزیابی شناختی مونترال</h1>
        <p className="mt-1 text-sm text-brand-100">
          {isAdmin ? "همه جلسه‌ها (مدیر)" : "جلسه‌های تعیین‌شده برای شما"} ـ {toPersianDigits(total)} جلسه
        </p>
      </div>

      {longitudinal}

      <section className="space-y-3">
        {sessions.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">جلسه‌ای در این بخش وجود ندارد.</p>
        ) : (
          sessions.map((s) => {
            const durationMs =
              s.startedAt && s.completedAt ? Math.round((s.completedAt.getTime() - s.startedAt.getTime()) / 1000) : null;
            return (
              <article key={s.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-extrabold">
                      {[s.patient.firstName, s.patient.lastName].filter(Boolean).join(" ") || s.patient.username}
                      <span className="ms-2 text-sm font-normal text-slate-500">{formatTehran(s.createdAt)}</span>
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      نسخه: <span dir="ltr">{s.version.contentVersion}</span> ـ مدت:{" "}
                      {durationMs === null ? "—" : `${toPersianDigits(durationMs)} ثانیه`} ـ وضعیت: {s.status}
                      {s.interruptionFlagged ? " ـ ⚠ وقفه فنی" : ""}
                    </p>
                    <p className="mt-1 text-sm">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-bold">
                        {logicalReviewState({ status: s.status, finalResult: s.finalResult, pendingEvals: pendingMap.get(s.id) ?? 0, approvedEvals: 0 })}
                      </span>
                      {s.finalResult ? (
                        <span className="ms-2 font-bold text-emerald-700">نمره نهایی تأییدشده: {toPersianDigits(s.finalResult.adjustedTotalScore)} از ۳۰</span>
                      ) : (
                        <span className="ms-2 text-slate-500">نمره نهایی: — (در انتظار بازبینی)</span>
                      )}
                      <span className="ms-2 text-slate-500">
                        در انتظار بازبینی AI: {toPersianDigits(pendingMap.get(s.id) ?? 0)} ـ رونویسی ناموفق: {toPersianDigits(failedMap.get(s.id) ?? 0)}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/speech/moca/review?session=${s.id}`} className="min-h-11 rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white">بازبینی</Link>
                    <Link href={`/speech/moca/report/${s.id}`} className="min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700">گزارش</Link>
                    <Link href={`/speech/moca/monitor?session=${s.id}`} className="min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700">پایش زنده</Link>
                    <Link href={`/speech/moca/dashboard?patient=${s.patient.id}`} className="min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700">طولی</Link>
                  </div>
                </div>
              </article>
            );
          })
        )}
        {totalPages > 1 && (
          <nav className="flex items-center justify-center gap-2 text-sm" aria-label="صفحه‌بندی">
            {page > 1 && <Link href={`/speech/moca/dashboard?page=${page - 1}`} className="rounded-lg border border-slate-300 px-3 py-1.5 font-bold">قبلی</Link>}
            <span>صفحه {toPersianDigits(page)} از {toPersianDigits(totalPages)}</span>
            {page < totalPages && <Link href={`/speech/moca/dashboard?page=${page + 1}`} className="rounded-lg border border-slate-300 px-3 py-1.5 font-bold">بعدی</Link>}
          </nav>
        )}
      </section>
    </div>
  );
}
