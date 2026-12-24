import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireClinician } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { getTest } from "@/data/tests";
import { clinicianCanAccessConnersSubject } from "@/lib/conners/conners.server";
import { compareParentTeacher, describeParentTeacherDifferences } from "@/lib/conners/compare";
import { buildConnersLongitudinal, longitudinalMetric } from "@/lib/conners/longitudinal";
import { CONNERS_COMMON_COMPARE_KEYS, connersTimepointLabel } from "@/lib/conners/types";
import type { ConnersScaleScore } from "@/lib/conners/scoring";
import { ageYearsAt } from "@/lib/conners/scoring";
import { MODE_LABEL, RESPONDENT_LABEL, SESSION_STATUS_LABEL, SEX_LABEL, faDate, faDateTime, faNum } from "@/lib/conners/ui";
import { ConnersCancelSessionForm, ConnersResultLink, ConnersSendForms } from "@/components/conners/ConnersSendForms";
import ConnersLongitudinalChart from "@/components/conners/ConnersLongitudinalChart";

export const metadata: Metadata = { title: "پرونده کانرز آزمودنی | پنل متخصص" };
export const dynamic = "force-dynamic";

const CARD = "rounded-3xl border border-slate-200 bg-white p-5";

type Props = { params: Promise<{ subjectId: string }> };

function parseScores(json: string): ConnersScaleScore[] {
  try {
    const v = JSON.parse(json) as unknown;
    return Array.isArray(v) ? (v as ConnersScaleScore[]) : [];
  } catch {
    return [];
  }
}

export default async function PanelConnersSubjectPage({ params }: Props) {
  const { subjectId } = await params;
  const currentUser = await getCurrentUser();
  if (!currentUser) redirect(`/login?next=${encodeURIComponent(`/panel/conners/${subjectId}`)}`);
  const isAdmin = currentUser.role === "ADMIN";
  const clinician = isAdmin ? null : await requireClinician(`/panel/conners/${subjectId}`);
  const subject = await db.connersSubject.findUnique({
    where: { id: subjectId },
    include: {
      sessions: {
        orderBy: { createdAt: "desc" },
        include: {
          result: { select: { id: true, completedAt: true, scoresJson: true, definitionVersion: true, normSource: true } },
          interpretation: { select: { status: true } },
        },
      },
    },
  });
  if (!subject) notFound();
  if (!isAdmin && !(await clinicianCanAccessConnersSubject(clinician!.profile.id, clinician!.user.id, subject))) notFound();

  const completedSessions = subject.sessions.filter((s) => s.result);
  const latestParent = subject.sessions.find((s) => s.respondentType === "PARENT" && s.result);
  const latestTeacher = subject.sessions.find((s) => s.respondentType === "TEACHER" && s.result);
  const compareRows = (() => {
    if (!latestParent?.result || !latestTeacher?.result) return null;
    const pScores = parseScores(latestParent.result.scoresJson);
    const tScores = parseScores(latestTeacher.result.scoresJson);
    // فرم بلند معلم (CTRS) کلیدهای متفاوتی از فرم والدین دارد؛ مقایسه مستقیم فقط با کلیدهای مشترک معتبر است
    const commonOk = CONNERS_COMMON_COMPARE_KEYS.every(
      (k) => pScores.some((s) => s.key === k) && tScores.some((s) => s.key === k),
    );
    return commonOk ? compareParentTeacher(pScores, tScores) : null;
  })();

  const longitudinal = buildConnersLongitudinal(
    completedSessions
      .filter((s) => s.result)
      .map((s) => ({
        resultId: s.result!.id,
        sessionId: s.id,
        testSlug: s.testSlug,
        respondentType: s.respondentType,
        timepoint: s.timepoint,
        definitionVersion: s.result!.definitionVersion,
        normSource: s.result!.normSource,
        completedAt: s.result!.completedAt,
        scales: parseScores(s.result!.scoresJson),
      })),
  );

  return (
    <div className="space-y-5">
      <header>
        <Link href="/panel/conners" className="text-xs font-bold text-brand-700 hover:underline">
          → همه آزمودنی‌های کانرز
        </Link>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">{subject.displayName}</h1>
        <p className="mt-1 text-xs leading-6 text-slate-500">
          {faNum(ageYearsAt(subject.birthDate, new Date()))} سال · {SEX_LABEL[subject.sex] ?? subject.sex}
          {subject.grade ? ` · ${subject.grade}` : ""}
          {" · "}تاریخ تولد: {faDate(subject.birthDate)}
          {subject.patientUserId ? " · متصل به پرونده مراجع" : " · بدون حساب مراجع (پاسخ‌دهنده با لینک)"}
        </p>
        <p className="mt-2">
          <a href={`/api/conners/export?subjectId=${subject.id}`} className="text-xs font-bold text-brand-700 hover:underline">
            خروجی CSV نتایج این آزمودنی
          </a>
        </p>
      </header>

      <section className={CARD} aria-label="خلاصه پرونده تخصصی">
        <h2 className="text-sm font-extrabold text-slate-900">خلاصه پرونده تخصصی ADHD</h2>
        <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
          {(["PARENT", "TEACHER", "SELF"] as const).map((type) => {
            const latest = subject.sessions.find((s) => s.respondentType === type && s.result);
            return latest?.result ? (
              <span key={type} className="rounded-full bg-surface px-3 py-1.5 font-bold text-slate-700">
                {RESPONDENT_LABEL[type]}: آخرین نتیجه {faDate(latest.result.completedAt)} ·{" "}
                <Link href={`/conners/results/${latest.result.id}`} className="text-brand-700 hover:underline">
                  گزارش
                </Link>
              </span>
            ) : (
              <span key={type} className="rounded-full bg-surface px-3 py-1.5 font-bold text-slate-400">
                {RESPONDENT_LABEL[type]}: هنوز نتیجه‌ای ثبت نشده است
              </span>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] leading-6 text-slate-500">
          تعداد جلسات: {faNum(subject.sessions.length)} · نتایج تکمیل‌شده: {faNum(completedSessions.length)} · مقایسه و روند طولی در بخش‌های پایین همین صفحه است.
        </p>
      </section>

      <section id="send-forms" aria-label="ارسال فرم جدید">
        <h2 className="text-base font-extrabold text-slate-900">ارسال فرم جدید</h2>
        <div className="mt-3">
          <ConnersSendForms subjectId={subject.id} />
        </div>
      </section>

      <section className={CARD} aria-label="جلسات و نتایج">
        <h2 className="text-base font-extrabold text-slate-900">جلسات ({faNum(subject.sessions.length)})</h2>
        {subject.sessions.length === 0 ? (
          <p className="mt-3 rounded-xl bg-surface p-4 text-sm text-slate-500">هنوز جلسه‌ای ساخته نشده است.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {subject.sessions.map((s) => (
              <li key={s.id} className="rounded-2xl border border-slate-100 p-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-slate-800">
                      {getTest(s.testSlug)?.title ?? s.testSlug}
                      <span className="ms-2 text-[11px] font-normal text-slate-500">
                        {RESPONDENT_LABEL[s.respondentType] ?? s.respondentType} · {connersTimepointLabel(s.timepoint, s.timepointLabel)} · {MODE_LABEL[s.administrationMode] ?? s.administrationMode}
                      </span>
                    </p>
                    <p className="mt-1 leading-6 text-slate-500">
                      ساخت: {faDateTime(s.createdAt)}
                      {s.result ? ` · تکمیل: ${faDateTime(s.result.completedAt)}` : ""}
                      {s.expiresAt && s.status !== "COMPLETED" ? ` · انقضا: ${faDateTime(s.expiresAt)}` : ""}
                      {s.interventionStartDate ? ` · شروع مداخله: ${faDate(s.interventionStartDate)}` : ""}
                    </p>
                    {s.medicationNote && <p className="mt-1 leading-6 text-slate-600">دارو/مداخله ثبت‌شده: {s.medicationNote}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        s.status === "COMPLETED"
                          ? "bg-emerald-50 text-emerald-700"
                          : s.status === "CANCELLED"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {SESSION_STATUS_LABEL[s.status] ?? s.status}
                    </span>
                    {s.result && <ConnersResultLink resultId={s.result.id} />}
                    {s.status !== "COMPLETED" && s.status !== "CANCELLED" && <ConnersCancelSessionForm sessionId={s.id} />}
                  </div>
                </div>
                {s.interpretation && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    تفسیر متخصص: {s.interpretation.status === "APPROVED" ? "تأیید شده" : "پیش‌نویس (نیازمند تأیید)"}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {compareRows && (
        <section className={CARD} aria-label="مقایسه والد و معلم">
          <h2 className="text-base font-extrabold text-slate-900">مقایسه والد و معلم (نمره استاندارد T)</h2>
          <p className="mt-1 text-[11px] leading-6 text-slate-500">
            مقایسه فقط روی نمره استاندارد آخرین اجرای هر فرم است؛ نمرات خام دو فرم مستقیماً مقایسه نمی‌شوند و میانگین تشخیصی ساخته نمی‌شود.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-xs">
              <thead className="text-slate-500">
                <tr>
                  <th className="p-2 text-start">شاخص</th>
                  <th className="p-2 text-start">والد (T)</th>
                  <th className="p-2 text-start">معلم (T)</th>
                  <th className="p-2 text-start">اختلاف توصیفی (معلم − والد)</th>
                </tr>
              </thead>
              <tbody>
                {compareRows.map((r) => (
                  <tr key={r.key} className="border-t border-slate-100">
                    <td className="p-2 font-bold text-slate-800">{r.title}</td>
                    <td className="p-2 text-slate-700">{r.parentT !== null ? faNum(r.parentT) : "—"}</td>
                    <td className="p-2 text-slate-700">{r.teacherT !== null ? faNum(r.teacherT) : "—"}</td>
                    <td className="p-2 font-bold text-brand-700">{r.diffT !== null ? faNum(r.diffT) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-3 list-inside list-disc space-y-1 text-xs leading-6 text-slate-700">
            {describeParentTeacherDifferences(compareRows).map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </section>
      )}

      {longitudinal.groups.length > 0 && (
        <section className={CARD} aria-label="روند طولی">
          <h2 className="text-base font-extrabold text-slate-900">روند طولی درمان</h2>
          <p className="mt-1 text-[11px] leading-6 text-slate-500">
            هر گروه فقط اجراهای هم‌فرم و هم‌پاسخ‌دهنده را شامل می‌شود. مقادیر بر اساس T نمایش داده می‌شوند و نبود T معتبر در همه نقاط با نمره خام جایگزین می‌شود؛ تغییر فقط وقتی گزارش می‌شود که نسخه تعریف و منبع هنجار یکسان باشند؛ بهبود به‌معنای اثربخشی قطعی درمان نیست.
          </p>
          <div className="mt-3 space-y-4">
            {longitudinal.groups.map((g) => {
              const metric = longitudinalMetric(g.points);
              const metricSuffix = metric === "T" ? "T" : "نمره خام";
              return (
              <div key={g.key}>
                <h3 className="text-xs font-extrabold text-slate-700">
                  {getTest(g.testSlug)?.title ?? g.testSlug} — {RESPONDENT_LABEL[g.respondentType] ?? g.respondentType}
                </h3>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[640px] text-[11px]">
                    <thead className="text-slate-500">
                      <tr>
                        <th className="p-1.5 text-start">تاریخ / نقطه زمانی</th>
                        {g.points[0]?.scales.map((s) => (
                          <th key={s.key} className="p-1.5 text-start">{s.title} ({metricSuffix})</th>
                        ))}
                        <th className="p-1.5 text-start">پرچم‌ها</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.points.map((p) => (
                        <tr key={p.resultId} className="border-t border-slate-100">
                          <td className="whitespace-nowrap p-1.5 text-slate-600">
                            {faDate(p.completedAt)} · {connersTimepointLabel(p.timepoint)}
                          </td>
                          {p.scales.map((s) => {
                            const cellValue = metric === "T" ? s.tScore : s.raw;
                            const delta = p.deltaVsPrevious?.comparable
                              ? metric === "T"
                                ? p.deltaVsPrevious.tDelta[s.key]
                                : p.deltaVsPrevious.rawDelta[s.key]
                              : null;
                            return (
                              <td key={s.key} className="whitespace-nowrap p-1.5 font-bold text-slate-700">
                                {cellValue !== null && cellValue !== undefined ? faNum(cellValue) : "—"}
                                {delta !== null && delta !== undefined && (
                                  <span className={`ms-1 text-[10px] ${delta < 0 ? "text-emerald-700" : delta > 0 ? "text-rose-700" : "text-slate-400"}`}>
                                    ({delta > 0 ? "+" : ""}{faNum(delta)})
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          <td className="p-1.5 text-slate-500">{p.flags.length ? p.flags.join("، ") : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ConnersLongitudinalChart points={g.points} />
              </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
