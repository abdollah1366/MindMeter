import type { Metadata } from "next";
import { isInventory, headlineChips } from "@/lib/inventory";
import { d2HeadlineChip } from "@/lib/d2";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasAccess, requireClinician } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { displayName, clinicianFullName } from "@/lib/clinicians";
import { ageFrom, formatJalali } from "@/lib/jalali";
import { levelStyle } from "@/lib/levels";
import { toPersianDigits, type Answers } from "@/lib/scoring";
import type { ScaleScore, TestAlert } from "@/lib/types";
import { getTest } from "@/data/tests";
import { getCategory } from "@/data/categories";
import { addClinicalNote } from "@/server/clinician";
import { parseGrbasStored } from "@/lib/speech/grbas-payload";
import { formatGrbasSummary } from "@/lib/speech/grbas-scoring";
import { GRBAS_SAMPLE_SOURCE_LABELS } from "@/lib/speech/grbas-types";
import { referToClinician } from "@/server/referral";
import { CLINICIAN_KIND } from "@/lib/clinicians";
import { RemoteTestForm } from "@/components/ClinicianLinkForms";
import ResultTrends, { type TrendGroup } from "@/components/ResultTrends";
import { parseTrendScales } from "@/lib/result-trends";
import { getVisibleTests } from "@/lib/tests-service";
import { isRemoteTest } from "@/lib/clinician-run";
import { cancelRemoteTest } from "@/server/clinician-links";
import { audit } from "@/lib/audit";

export const metadata: Metadata = { title: "پرونده‌ی مراجع", robots: { index: false } };

const SEX: Record<string, string> = { MALE: "مرد", FEMALE: "زن", OTHER: "سایر" };

export default async function PatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile } = await requireClinician();
  if (!(await hasAccess(profile.id, id))) notFound();
  await audit(profile.userId, "record.view", { targetType: "User", targetId: id, patientId: id });

  const patient = await db.user.findUnique({
    where: { id },
    include: { results: { orderBy: { createdAt: "desc" } } },
  });
  if (!patient) notFound();
  const [availableTests, remoteRuns] = await Promise.all([
    getVisibleTests(),
    db.clinicianTestRun.findMany({
      where: { patientId: id, clinicianId: profile.id, remoteTokenHash: { not: null } },
      select: { id: true, testSlug: true, status: true, remoteExpiresAt: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);
  const remoteTests = availableTests.filter(isRemoteTest).map((t) => ({
    slug: t.slug,
    title: t.title,
    code: t.code,
    englishTitle: t.englishTitle,
    categoryTitle: getCategory(t.category)?.title,
  }));
  const trendGroups = new Map<string, TrendGroup>();
  for (const result of [...patient.results].reverse()) {
    const scales = parseTrendScales(result.scores);
    if (!scales.length) continue;
    const slug = result.testSlug;
    const group = trendGroups.get(slug) ?? { slug, title: getTest(slug)?.title ?? slug, sessions: [] };
    group.sessions.push({
      id: result.id, date: formatJalali(result.createdAt), time: result.createdAt.getTime(), scales,
    });
    trendGroups.set(slug, group);
  }
  const now = new Date();

  const grbasRows = await db.speechResult.findMany({
    where: { userId: id, assessmentSlug: "grbas" },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  const grbasAssessments = grbasRows.flatMap((row) => {
    try {
      const result = parseGrbasStored(JSON.parse(row.data) as unknown);
      return result ? [{ id: row.id, createdAt: row.createdAt, result }] : [];
    } catch {
      return [];
    }
  });
  const notes = await db.clinicalNote.findMany({
    where: { clinicianId: profile.id, patientId: id },
    orderBy: { createdAt: "desc" },
  });
  const colleagues = await db.clinicianProfile.findMany({
    where: { status: "APPROVED", id: { not: profile.id }, userId: { not: id } },
    include: { user: true },
  });

  const info = [
    ["کد ملی", patient.nationalId ? toPersianDigits(patient.nationalId) : "-"],
    ["سن", patient.birthDate ? `${toPersianDigits(ageFrom(patient.birthDate))} سال` : "-"],
    ["جنسیت", patient.sex ? SEX[patient.sex] : "-"],
    ["موبایل", patient.phone ? toPersianDigits(patient.phone) : "-"],
    ["تحصیلات", patient.education ?? "-"],
    ["شهر", patient.city ?? "-"],
  ];

  return (
    <>
      <Link href="/panel" className="text-sm text-slate-400 hover:text-brand-600">→ همه‌ی مراجعان</Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold">{displayName(patient)}</h1>
        <Link
          href={`/panel/tests?patient=${patient.id}`}
          className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700"
        >
          اجرای تست برای این مراجع
        </Link>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        {info.map(([k, v]) => (
          <div key={k} className="rounded-xl bg-white p-3">
            <dt className="text-xs text-slate-500">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-extrabold">ارسال آزمون از راه دور</h2>
        <p className="mt-1 text-sm text-slate-500">یک اعتبار پس از ثبت موفق نتیجه کسر می‌شود.</p>
        <RemoteTestForm patientId={patient.id} canText={Boolean(patient.phone)} tests={remoteTests} />
        {remoteRuns.length > 0 && (
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {remoteRuns.map((run) => {
              const active = run.status === "PENDING" && run.remoteExpiresAt && run.remoteExpiresAt > now;
              const status = run.status === "DONE" ? "ثبت‌شده" : run.status === "CANCELLED" ? "لغوشده" : active ? "در انتظار پاسخ" : "منقضی";
              return (
                <li key={run.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>{getTest(run.testSlug)?.title ?? run.testSlug} · {status}</span>
                  <span className="text-slate-600">{run.remoteExpiresAt && formatJalali(run.remoteExpiresAt)}</span>
                  {active && (
                    <form action={cancelRemoteTest}>
                      <input type="hidden" name="runId" value={run.id} />
                      <button className="rounded-lg border border-slate-200 px-3 py-1 text-rose-700">لغو لینک</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ResultTrends groups={[...trendGroups.values()]} />

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_340px]">
        <section>
          <h2 className="text-lg font-extrabold">تاریخچه‌ی تست‌ها</h2>
          {patient.results.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">مراجع هنوز تستی انجام نداده است.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {patient.results.map((r) => {
                const scores = JSON.parse(r.scores) as ScaleScore[];
                const alerts = JSON.parse(r.alerts) as TestAlert[];
                const t = getTest(r.testSlug);
                const d2Chip = t?.report === "d2" ? d2HeadlineChip(t, JSON.parse(r.answers) as Answers) : null;
                return (
                  <li key={r.id}>
                    <Link href={`/reports/${r.id}`} className="block rounded-2xl border border-slate-200 bg-white p-4 hover:border-brand-400">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold">
                          {t?.code} <span className="text-sm font-normal text-slate-500">{t?.title}</span>
                        </p>
                        <span className="text-xs text-slate-400">{formatJalali(r.createdAt)}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {alerts.length > 0 && <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">⚠ هشدار ایمنی</span>}
                        {d2Chip ? (
                          <span className={`rounded-full border px-2.5 py-0.5 text-xs ${levelStyle(d2Chip.level).badge}`}>{d2Chip.text}</span>
                        ) : t && isInventory(t) ? (
                          headlineChips(t, scores).map((c) => (
                            <span key={c.key} className={`rounded-full border px-2.5 py-0.5 text-xs ${levelStyle(c.level).badge}`}>
                              {c.text}
                            </span>
                          ))
                        ) : (
                          scores.map((s) => (
                            <span key={s.key} className={`rounded-full border px-2.5 py-0.5 text-xs ${levelStyle(s.result?.level).badge}`}>
                              {scores.length > 1 ? `${s.title}: ` : ""}
                              {s.result?.title} ({toPersianDigits(s.score)})
                            </span>
                          ))
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold">ارزیابی‌های ادراکی GRBAS</h2>
            <Link
              href={`/speech/grbas?patient=${patient.id}`}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700"
            >
              ثبت ارزیابی GRBAS
            </Link>
          </div>
          {grbasAssessments.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">هنوز ارزیابی GRBAS برای این مراجع ثبت نشده است.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {grbasAssessments.map(({ id: resultId, createdAt, result }) => (
                <li key={resultId}>
                  <Link
                    href={`/speech/grbas/result/${resultId}`}
                    className="block rounded-2xl border border-slate-200 bg-white p-4 hover:border-brand-400"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold">
                        GRBAS <span className="text-sm font-normal text-slate-500">{GRBAS_SAMPLE_SOURCE_LABELS[result.sampleSource]}</span>
                      </p>
                      <span className="text-xs text-slate-400">{formatJalali(createdAt)}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span dir="ltr" className="rounded-full bg-brand-50 px-2.5 py-1 text-brand-700">
                        {formatGrbasSummary(result.scores)}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600">
                        ۵ مؤلفه
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="text-lg font-extrabold">یادداشت‌های بالینی</h2>
          <p className="mt-1 text-xs text-slate-400">فقط برای شما قابل مشاهده است.</p>
          <form action={addClinicalNote} className="mt-3">
            <input type="hidden" name="patientId" value={patient.id} />
            <textarea name="body" required rows={4} maxLength={5000} placeholder="یادداشت جدید…" className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-brand-500" />
            <button className="mt-2 rounded-xl bg-brand-600 px-5 py-2 text-sm text-white hover:bg-brand-700">ثبت یادداشت</button>
          </form>
          <ul className="mt-4 space-y-2">
            {notes.map((n) => (
              <li key={n.id} className="rounded-xl bg-white p-3 text-sm">
                <p className="text-xs text-slate-400">{formatJalali(n.createdAt)}</p>
                <p className="mt-1 whitespace-pre-line leading-7">{n.body}</p>
              </li>
            ))}
          </ul>
          {colleagues.length > 0 && (
            <form action={referToClinician} className="mt-6 rounded-2xl border border-calm-100 bg-calm-50 p-4">
              <h3 className="text-sm font-bold text-calm-700">ارجاع به متخصص دیگر</h3>
              <input type="hidden" name="patientId" value={patient.id} />
              <select name="toClinicianId" className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                {colleagues.map((c) => (
                  <option key={c.id} value={c.id}>
                    {clinicianFullName(c, c.user)} ({CLINICIAN_KIND[c.kind]} · {c.specialty})
                  </option>
                ))}
              </select>
              <textarea name="reason" required minLength={5} rows={2} placeholder="دلیل ارجاع" className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm" />
              <button className="mt-2 rounded-xl bg-calm-600 px-5 py-2 text-sm text-white">ارسال ارجاع</button>
            </form>
          )}
        </section>
      </div>
    </>
  );
}
