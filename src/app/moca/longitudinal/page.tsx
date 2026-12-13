import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatTehran } from "@/lib/tehran-time";
import { formatJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";
import { buildLongitudinalSeries, domainChangeSummary, type LongitudinalPointInput } from "@/lib/moca/longitudinal";
import { MOCHA_SCORED_DOMAINS, type MocaDomainKey } from "@/lib/moca/types";
import MocaLongitudinalChart from "@/components/moca/MocaLongitudinalChart";

export const metadata: Metadata = { title: "روند طولی نتایج موکا", robots: { index: false, follow: false } };

const MODE_LABELS: Record<string, string> = {
  SPECIALIST: "متخصص‌اجرا",
  AI_SUPERVISED: "AI‌یار",
  RESEARCH_DEMO: "نمایشی",
};

export default async function MocaLongitudinalPage({
  searchParams,
}: {
  searchParams: Promise<{ patient?: string }>;
}) {
  const user = await requireUser("/moca/longitudinal");
  const { patient: patientParam } = await searchParams;
  let targetPatientId = user.id;
  if (patientParam && patientParam !== user.id) {
    if (user.role === "ADMIN") {
      targetPatientId = patientParam;
    } else {
      const related = await db.mocaSession.findFirst({
        where: { patientId: patientParam, specialistId: user.id },
        select: { id: true },
      });
      if (!related) notFound();
      targetPatientId = patientParam;
    }
  }

  const sessions = await db.mocaSession.findMany({
    where: { patientId: targetPatientId, finalResult: { isNot: null } },
    orderBy: [{ completedAt: "asc" }, { createdAt: "asc" }],
    include: {
      version: { select: { contentVersion: true } },
      finalResult: { select: { rawTotalScore: true, educationAdjustment: true, adjustedTotalScore: true, finalizedAt: true } },
      domainScores: { select: { domain: true, score: true } },
    },
  });

  const points: LongitudinalPointInput[] = sessions.map((session) => ({
    sessionId: session.id,
    completedAt: session.completedAt ?? session.finalResult?.finalizedAt ?? session.createdAt,
    contentVersion: session.version.contentVersion,
    administrationMode: session.administrationMode,
    rawTotal: session.finalResult?.rawTotalScore ?? null,
    educationAdjustment: session.finalResult?.educationAdjustment ?? 0,
    adjustedTotal: session.finalResult?.adjustedTotalScore ?? null,
    domains: Object.fromEntries(session.domainScores.map((row) => [row.domain, row.score])) as LongitudinalPointInput["domains"],
  }));
  const series = buildLongitudinalSeries(points);
  const changes = domainChangeSummary(series);
  const chartPoints = series.points.map((point) => ({
    label: formatJalali(new Date(point.completedAt)),
    adjusted: point.adjustedTotal,
    raw: point.rawTotal,
  }));

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-gradient-to-l from-brand-50 to-calm-50 p-5">
        <p className="text-xs text-slate-500">مقایسه‌ی طولی</p>
        <h1 className="text-2xl font-extrabold">روند نمرات ارزیابی شناختی مونترال</h1>
        <p className="mt-1 text-sm text-slate-600">
          فقط جلسه‌های نهایی‌شده با تأیید متخصص نمایش داده می‌شوند. تغییر نسخه یا فاصله‌ی کوتاه بین دو آزمون
          می‌تواند بر تفسیر اثر بگذارد (پرچم‌ها را ببینید).
        </p>
        <Link href="/moca/history" className="mt-3 inline-block rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">
          بازگشت به سوابق
        </Link>
      </div>

      {points.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          هنوز نتیجه‌ی نهایی‌شده‌ای برای نمایش روند وجود ندارد.
        </p>
      ) : (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <MocaLongitudinalChart points={chartPoints} />
          </section>

          {series.flags.length > 0 && (
            <section className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <h2 className="font-extrabold text-amber-900">هشدارهای روش‌شناختی</h2>
              <ul className="list-inside list-disc text-sm leading-7 text-amber-900">
                {series.flags.map((flag, index) => (
                  <li key={index}>{flag.detailFa}</li>
                ))}
              </ul>
            </section>
          )}

          <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-right text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">تاریخ</th>
                  <th className="px-4 py-3">نسخه</th>
                  <th className="px-4 py-3">شیوه‌ی اجرا</th>
                  <th className="px-4 py-3">خام</th>
                  <th className="px-4 py-3">اصلاح تحصیلات</th>
                  <th className="px-4 py-3">نهایی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {series.points.map((point) => (
                  <tr key={point.sessionId}>
                    <td className="px-4 py-3">{formatTehran(new Date(point.completedAt))}</td>
                    <td className="px-4 py-3 font-mono text-xs" dir="ltr">{point.contentVersion}</td>
                    <td className="px-4 py-3">{MODE_LABELS[point.administrationMode] ?? point.administrationMode}</td>
                    <td className="px-4 py-3">{point.rawTotal === null ? "—" : toPersianDigits(point.rawTotal)}</td>
                    <td className="px-4 py-3">+{toPersianDigits(point.educationAdjustment)}</td>
                    <td className="px-4 py-3 font-extrabold">{point.adjustedTotal === null ? "—" : toPersianDigits(point.adjustedTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-extrabold">تغییر حوزه‌ها (اولین تا آخرین نوبت)</h2>
            <table className="mt-3 min-w-full text-sm">
              <thead className="text-right text-xs text-slate-500">
                <tr>
                  <th className="py-2">حوزه</th>
                  <th className="py-2">اولین</th>
                  <th className="py-2">آخرین</th>
                  <th className="py-2">تغییر</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {changes.map((change) => {
                  const spec = MOCHA_SCORED_DOMAINS.find((domain) => domain.key === (change.domain as MocaDomainKey));
                  return (
                    <tr key={change.domain}>
                      <td className="py-2 font-bold">{spec?.titleFa ?? change.domain}</td>
                      <td className="py-2">{change.first === null ? "—" : toPersianDigits(change.first)}</td>
                      <td className="py-2">{change.last === null ? "—" : toPersianDigits(change.last)}</td>
                      <td className="py-2" dir="ltr">
                        {change.delta === null ? "—" : toPersianDigits(change.delta)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-slate-500">
              تغییر نمره به‌تنهایی به معنای بهبود یا افت قطعی نیست؛ تفسیر با متخصص و با توجه به نسخه، فاصله‌ی
              زمانی و شرایط اجراست.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
