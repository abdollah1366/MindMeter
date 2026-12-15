import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { ageFrom } from "@/lib/jalali";
import { formatTehran } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";
import { canAccessMocaSession, canReviewMocaSession } from "@/lib/moca/access";
import { resolveMocaActor } from "@/lib/moca/access.server";
import { MOCHA_SCORED_DOMAINS, type MocaDomainKey } from "@/lib/moca/types";
import { aggregateApprovedScores } from "@/lib/moca/ai/pipeline";
import { mocaResearchPseudonym } from "@/lib/moca/export";
import {
  approveInterpretationDraftAction,
  createReportRevisionAction,
  generateInterpretationDraftAction,
  saveFollowUpNotesAction,
} from "@/server/moca-report";
import MocaRadarChart from "@/components/moca/MocaRadarChart";
import { buildMemoryProfile } from "@/lib/moca/memory-profile";
import PrintButton from "@/components/PrintButton";

export const metadata: Metadata = { title: "گزارش ارزیابی موکا", robots: { index: false, follow: false } };

const MODE_LABELS: Record<string, string> = {
  SPECIALIST: "اجرای توسط متخصص",
  AI_SUPERVISED: "تحت نظارت هوش مصنوعی",
  RESEARCH_DEMO: "نمایشی/پژوهشی (غیربالینی)",
};

const SEX_LABELS: Record<string, string> = { MALE: "مرد", FEMALE: "زن", OTHER: "—" };

function parseArray(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function parseObject(value: string | null | undefined): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export default async function MocaReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ view?: string; ok?: string; error?: string }>;
}) {
  const { sessionId } = await params;
  const { view: viewRaw, ok: okMsg, error: errorMsg } = await searchParams;
  const view = viewRaw === "patient" || viewRaw === "research" ? viewRaw : "specialist";
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/speech/moca/report/${sessionId}`);
  const actor = await resolveMocaActor(user);

  const session = await db.mocaSession.findUnique({
    where: { id: sessionId },
    include: {
      patient: { select: { firstName: true, lastName: true, username: true, birthDate: true, sex: true } },
      specialist: { select: { firstName: true, lastName: true, username: true } },
      version: { select: { contentVersion: true, licenseStatus: true, approvedForClinicalUse: true } },
      finalResult: {
        include: { finalizedBy: { select: { firstName: true, lastName: true, username: true } } },
      },
      domainScores: true,
      responses: { select: { itemKey: true, domain: true, missing: true, rawResponseJson: true } },
      reportRevisions: { orderBy: { revisionNo: "asc" }, select: { id: true, revisionNo: true, reportType: true, createdAt: true } },
      interpretationDrafts: { orderBy: { createdAt: "desc" }, take: 5 },
    },
  });
  if (!session) notFound();
  if (!canAccessMocaSession(actor, session)) notFound();
  // بیمار مالک جلسه نمای متخصص را نمی‌بیند: نمای پیش‌فرض او گزارش بیمارپسند است (حسابرسی فاز ۶).
  if (view === "specialist" && user.id === session.patientId && !canReviewMocaSession(actor, session)) {
    redirect(`/speech/moca/report/${sessionId}?view=patient`);
  }

  const finalized = Boolean(session.finalResult);
  await audit(user.id, "moca.report.view", { targetType: "MocaSession", targetId: sessionId, meta: { finalized } });

  // حوزه‌ها: نهایی از ردیف‌های ذخیره‌شده؛ وگرنه پیش‌نمایش از نمرات تأییدشده/ثبت‌شده.
  let domainRows = session.domainScores.map((row) => ({
    domain: row.domain as MocaDomainKey,
    score: row.score,
    maxScore: row.maxScore,
  }));
  if (!finalized) {
    const [items, responses, evaluations] = await Promise.all([
      db.mocaAssessmentItem.findMany({ where: { versionId: session.versionId, maxScore: { gt: 0 } }, select: { key: true, domain: true, maxScore: true } }),
      db.mocaResponse.findMany({ where: { sessionId }, select: { id: true, itemKey: true, score: true } }),
      db.mocaAiEvaluation.findMany({
        where: { sessionId, status: "APPROVED" },
        orderBy: { reviewedAt: "desc" },
        select: { responseId: true, specialistScore: true, rationaleJson: true },
      }),
    ]);
    const responseById = new Map(responses.map((response) => [response.id, response]));
    const responseByItem = new Map(responses.map((response) => [response.itemKey, response]));
    const approvedByItem = new Map<string, number>();
    for (const evaluation of evaluations) {
      if (evaluation.specialistScore === null) continue;
      const fromResponse = evaluation.responseId ? responseById.get(evaluation.responseId) : undefined;
      const rationale = parseObject(evaluation.rationaleJson);
      const result = (rationale.result && typeof rationale.result === "object" ? rationale.result : {}) as { itemId?: string };
      const key = fromResponse?.itemKey ?? result.itemId;
      if (key && !approvedByItem.has(key)) approvedByItem.set(key, evaluation.specialistScore);
    }
    const aggregated = aggregateApprovedScores(
      items.map((item) => ({
        itemKey: item.key,
        domain: item.domain as MocaDomainKey,
        maxScore: item.maxScore,
        score: approvedByItem.get(item.key) ?? responseByItem.get(item.key)?.score ?? null,
      })),
    );
    domainRows = MOCHA_SCORED_DOMAINS.map((spec) => ({
      domain: spec.key,
      score: aggregated.domains[spec.key]?.score ?? null,
      maxScore: spec.maxScore,
    }));
  }

  const evaluations = await db.mocaAiEvaluation.findMany({
    where: { sessionId },
    select: { rationaleJson: true },
  });
  const qualityFlags = new Set<string>();
  for (const evaluation of evaluations) {
    const rationale = parseObject(evaluation.rationaleJson);
    const result = (rationale.result && typeof rationale.result === "object" ? rationale.result : {}) as { qualityFlags?: unknown };
    if (Array.isArray(result.qualityFlags)) {
      for (const flag of result.qualityFlags) if (typeof flag === "string") qualityFlags.add(flag);
    }
  }
  const deviations = parseArray(session.protocolDeviationsJson);
  const age = session.age ?? (session.patient.birthDate ? ageFrom(session.patient.birthDate) : null);
  const patientName =
    [session.patient.firstName, session.patient.lastName].filter(Boolean).join(" ") || session.patient.username || "مراجع";
  const finalizerName = session.finalResult?.finalizedBy
    ? [session.finalResult.finalizedBy.firstName, session.finalResult.finalizedBy.lastName].filter(Boolean).join(" ") ||
      session.finalResult.finalizedBy.username ||
      "متخصص"
    : null;

  const canReview = canReviewMocaSession(actor, session);
  const reportId = `MOCA-${session.id.slice(-6).toUpperCase()}`;
  const currentRevisionNo = session.reportRevisions.length
    ? session.reportRevisions[session.reportRevisions.length - 1].revisionNo
    : null;

  if (view === "patient") {
    if (session.patientId !== user.id) notFound();
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center justify-between gap-2 print:hidden">
          <Link href="/moca/history" className="text-sm font-bold text-brand-700 underline">بازگشت به سوابق من</Link>
          <PrintButton />
        </div>
        <article className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm print:border-0 print:shadow-none sm:p-8">
          <header className="border-b border-slate-200 pb-4 text-center">
            <h1 className="text-2xl font-extrabold">نتیجه‌ی ارزیابی شناختی مونترال</h1>
            <p className="mt-1 text-sm text-slate-500">{formatTehran(session.completedAt ?? session.createdAt)} ـ شناسه گزارش: {reportId}{currentRevisionNo !== null ? ` ـ نسخه ${toPersianDigits(currentRevisionNo)}` : ""}</p>
          </header>
          {session.finalResult ? (
            <>
              <div className="rounded-3xl bg-brand-600 p-6 text-center text-white">
                <p className="text-sm opacity-85">نمره‌ی نهایی شما</p>
                <p className="text-5xl font-extrabold">{toPersianDigits(session.finalResult.adjustedTotalScore)}<span className="text-2xl"> از ۳۰</span></p>
              </div>
              <section>
                <h2 className="font-extrabold">خلاصه‌ی متخصص</h2>
                <p className="mt-2 whitespace-pre-wrap rounded-2xl bg-slate-50 p-4 text-lg leading-9 text-slate-700">
                  {session.clinicalNotes?.trim() || "خلاصه‌ای توسط متخصص ثبت نشده است."}
                </p>
              </section>
              <section>
                <h2 className="font-extrabold">پیگیری پیشنهادی</h2>
                <p className="mt-2 whitespace-pre-wrap rounded-2xl bg-slate-50 p-4 text-lg leading-9 text-slate-700">
                  {session.followUpNotes?.trim() || "توصیه‌ی پیگیری توسط متخصص ثبت نشده است."}
                </p>
              </section>
              <section>
                <h2 className="font-extrabold">عملکرد شما در بخش‌های مختلف</h2>
                <div className="mt-2 space-y-2">
                  {domainRows.map((row) => {
                    const spec = MOCHA_SCORED_DOMAINS.find((domain) => domain.key === row.domain);
                    const percent = row.score !== null && row.maxScore > 0 ? Math.round((row.score / row.maxScore) * 100) : 0;
                    return (
                      <div key={row.domain}>
                        <div className="flex justify-between text-base">
                          <span className="font-bold">{spec?.titleFa ?? row.domain}</span>
                          <span>{row.score === null ? "—" : `${toPersianDigits(row.score)} از ${toPersianDigits(row.maxScore)}`}</span>
                        </div>
                        <div className="h-3.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div className="h-full rounded-full bg-brand-600" style={{ width: `${percent}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          ) : (
            <p className="rounded-2xl bg-amber-50 p-4 text-lg leading-9 text-amber-900">
              نتیجه‌ی شما پس از تأیید متخصص در این صفحه نمایش داده می‌شود.
            </p>
          )}
          <p className="text-center text-sm leading-7 text-slate-500">
            این آزمون یک غربالگری است و به‌تنهایی تشخیص پزشکی محسوب نمی‌شود. نتیجه را با متخصص خود در میان بگذارید.
          </p>
        </article>
      </div>
    );
  }

  if (view === "research") {
    if (user.role !== "ADMIN") notFound();
    const saltEnv = process.env.MOCA_RESEARCH_SALT?.trim();
    if (!saltEnv && process.env.NODE_ENV === "production") notFound();
    const salt = saltEnv || "mindmeter-moca-dev";
    const pseudonym = mocaResearchPseudonym(session.patientId, salt);
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center justify-between gap-2 print:hidden">
          <span className="text-sm font-bold text-slate-500">نمای پژوهشی ناشناس — فقط مدیر</span>
          <PrintButton />
        </div>
        <article className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm print:border-0 print:shadow-none sm:p-8">
          <header className="border-b border-slate-200 pb-4 text-center">
            <h1 className="text-2xl font-extrabold">گزارش پژوهشی ناشناس موکا</h1>
            <p className="mt-1 text-sm text-slate-500">شناسه‌ی پژوهشی: {pseudonym} ـ نسخه: {session.version.contentVersion}</p>
          </header>
          <dl className="grid gap-2 text-base sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-3"><dt className="text-sm text-slate-500">شیوه‌ی اجرا</dt><dd className="font-bold">{session.administrationMode}</dd></div>
            <div className="rounded-xl bg-slate-50 p-3"><dt className="text-sm text-slate-500">وضعیت</dt><dd className="font-bold">{session.status}</dd></div>
            <div className="rounded-xl bg-slate-50 p-3"><dt className="text-sm text-slate-500">سن ـ تحصیلات</dt><dd className="font-bold">{age === null ? "—" : toPersianDigits(age)} سال ـ {session.educationYears === null ? "—" : toPersianDigits(session.educationYears)} سال</dd></div>
            <div className="rounded-xl bg-slate-50 p-3"><dt className="text-sm text-slate-500">تاریخ جلسه</dt><dd className="font-bold">{(session.completedAt ?? session.createdAt).toISOString().slice(0, 10)}</dd></div>
            <div className="rounded-xl bg-slate-50 p-3"><dt className="text-sm text-slate-500">خام / اصلاح / نهایی</dt><dd className="font-bold">{session.finalResult ? `${toPersianDigits(session.finalResult.rawTotalScore)} / +${toPersianDigits(session.finalResult.educationAdjustment)} / ${toPersianDigits(session.finalResult.adjustedTotalScore)}` : "—"}</dd></div>
            <div className="rounded-xl bg-slate-50 p-3"><dt className="text-sm text-slate-500">پرچم وقفه</dt><dd className="font-bold">{session.interruptionFlagged ? "بله" : "خیر"}</dd></div>
          </dl>
          <section>
            <h2 className="font-extrabold">نمرات حوزه‌ها</h2>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {domainRows.map((row) => (
                <p key={row.domain} className="rounded-xl bg-slate-50 p-3 text-base">
                  {MOCHA_SCORED_DOMAINS.find((d) => d.key === row.domain)?.titleFa ?? row.domain}:{" "}
                  <b>{row.score === null ? "—" : `${toPersianDigits(row.score)}/${toPersianDigits(row.maxScore)}`}</b>
                </p>
              ))}
            </div>
          </section>
          {qualityFlags.size > 0 && (
            <p className="text-sm leading-7 text-slate-500">پرچم‌های کیفیت فنی: {[...qualityFlags].join("، ")}</p>
          )}
          <p className="text-xs leading-6 text-slate-400">
            این نمای پژوهشی عمداً فاقد نام، یادداشت بالینی، رونویسی و فایل صوتی است. نشانگرهای آزمایشی در خروجی جداگانه صادر می‌شوند.
          </p>
        </article>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <nav aria-label="مسیر" className="flex flex-wrap gap-2 text-sm text-slate-500">
          <Link href="/speech" className="hover:text-brand-600">ارزیابی گفتار و زبان</Link>
          <span aria-hidden>/</span>
          <Link href="/speech/moca" className="hover:text-brand-600">ارزیابی شناختی مونترال (موکا)</Link>
          <span aria-hidden>/</span>
          <span className="text-slate-700">گزارش جلسه</span>
        </nav>
        <PrintButton />
      </div>

      {okMsg && (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700 print:hidden">{okMsg}</p>
      )}
      {errorMsg && (
        <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 print:hidden">{errorMsg}</p>
      )}

      {!finalized && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-base leading-7 text-amber-900 print:hidden">
          این گزارش هنوز نهایی نشده است و نمرات آن پیش‌نمایش‌اند؛ پس از تأیید نهایی متخصص، نسخه‌ی نهایی صادر می‌شود.
        </p>
      )}
      {session.version.licenseStatus === "DEMO_ONLY" && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-base leading-7 text-amber-900">
          این جلسه با محتوای نمایشی (غیربالینی) اجرا شده است و نتیجه‌ی آن ارزش بالینی ندارد.
        </p>
      )}

      <article className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm print:border-0 print:shadow-none sm:p-8">
        <header className="border-b border-slate-200 pb-4 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="مایندمتر" className="mx-auto mb-2 h-12 w-12 rounded-2xl" />
          <h1 className="text-2xl font-extrabold">گزارش ارزیابی شناختی مونترال (MoCA)</h1>
          <p className="mt-1 text-sm text-slate-500">
            غربالگری شناختی چندحوزه‌ای ـ مجموع ۳۰ نمره ـ نسخه‌ی محتوا: <span dir="ltr">{session.version.contentVersion}</span>
          </p>
          <p className="mt-1 text-xs text-slate-400">
            شناسه‌ی گزارش: <span dir="ltr">{reportId}</span>
            {currentRevisionNo !== null ? ` ـ نسخه‌ی گزارش ${toPersianDigits(currentRevisionNo)}` : " ـ پیش‌نویس (بدون نسخه‌ی صادرشده)"}
            {" "}ـ محرمانه، فقط برای تیم درمان
          </p>
        </header>

        <section>
          <h2 className="font-extrabold">مشخصات مراجع و شرایط اجرا</h2>
          <dl className="mt-2 grid gap-2 text-base sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-3"><dt className="text-sm text-slate-500">نام مراجع</dt><dd className="font-bold">{patientName}</dd></div>
            <div className="rounded-xl bg-slate-50 p-3"><dt className="text-sm text-slate-500">سن ـ جنسیت</dt><dd className="font-bold">{age === null ? "—" : `${toPersianDigits(age)} سال`} ـ {SEX_LABELS[session.patient.sex ?? ""] ?? "—"}</dd></div>
            <div className="rounded-xl bg-slate-50 p-3"><dt className="text-sm text-slate-500">سال‌های تحصیلات</dt><dd className="font-bold">{session.educationYears === null ? "—" : toPersianDigits(session.educationYears)}</dd></div>
            <div className="rounded-xl bg-slate-50 p-3"><dt className="text-sm text-slate-500">شیوه‌ی اجرا</dt><dd className="font-bold">{MODE_LABELS[session.administrationMode] ?? session.administrationMode}</dd></div>
            <div className="rounded-xl bg-slate-50 p-3"><dt className="text-sm text-slate-500">رضایت</dt><dd className="font-bold">{session.consentStatus === "GRANTED" ? "ثبت‌شده" : session.consentStatus}</dd></div>
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-sm text-slate-500">زمان اجرا</dt>
              <dd className="font-bold">{formatTehran(session.startedAt ?? session.createdAt)}{session.completedAt ? ` تا ${formatTehran(session.completedAt)}` : ""}</dd>
            </div>
          </dl>
        </section>

        <section>
          <h2 className="font-extrabold">نمرات</h2>
          {session.finalResult ? (
            <div className="mt-2 grid gap-2 text-center sm:grid-cols-3">
              <div className="rounded-2xl bg-slate-50 p-4"><p className="text-sm text-slate-500">نمره‌ی خام</p><p className="text-3xl font-extrabold">{toPersianDigits(session.finalResult.rawTotalScore)}</p></div>
              <div className="rounded-2xl bg-slate-50 p-4"><p className="text-sm text-slate-500">اصلاح تحصیلات</p><p className="text-3xl font-extrabold">+{toPersianDigits(session.finalResult.educationAdjustment)}</p></div>
              <div className="rounded-2xl bg-brand-600 p-4 text-white"><p className="text-sm opacity-80">نمره‌ی نهایی تعدیل‌شده</p><p className="text-3xl font-extrabold">{toPersianDigits(session.finalResult.adjustedTotalScore)} از ۳۰</p></div>
            </div>
          ) : (
            <p className="mt-2 rounded-xl bg-amber-50 p-3 text-base text-amber-900">نمره‌ی نهایی پس از تأیید متخصص محاسبه می‌شود؛ جدول زیر پیش‌نمایش است.</p>
          )}

          <div className="mt-4 space-y-2.5">
            {domainRows.map((row) => {
              const spec = MOCHA_SCORED_DOMAINS.find((domain) => domain.key === row.domain);
              const percent = row.score !== null && row.maxScore > 0 ? Math.round((row.score / row.maxScore) * 100) : 0;
              return (
                <div key={row.domain}>
                  <div className="flex items-center justify-between text-base">
                    <span className="font-bold">{spec?.titleFa ?? row.domain}</span>
                    <span>
                      {row.score === null ? "ناقص" : `${toPersianDigits(row.score)} از ${toPersianDigits(row.maxScore)}`}
                    </span>
                  </div>
                  <div className="h-3.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full rounded-full bg-brand-600" style={{ width: `${percent}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-xs leading-6 text-slate-500">
            پروفایل توصیفی حوزه‌ها در برابر سقف همان حوزه است و به‌تنهایی تفسیر تشخیصی محسوب نمی‌شود.
          </p>
          <div className="mt-4">
            <h3 className="font-extrabold">پروفایل شناختی (درصد از سقف هر حوزه)</h3>
            <MocaRadarChart
              points={domainRows.map((row) => ({
                label: MOCHA_SCORED_DOMAINS.find((domain) => domain.key === row.domain)?.titleFa ?? row.domain,
                percent: row.score !== null && row.maxScore > 0 ? (row.score / row.maxScore) * 100 : null,
              }))}
            />
            <p className="text-center text-xs text-slate-400">این درصدها نسبت به سقفِ در دسترسِ همین حوزه‌اند، نه نمره‌ی هنجاری جمعیتی.</p>
          </div>
        </section>

        {(() => {
          const memory = buildMemoryProfile(session.responses, { interruptionFlagged: session.interruptionFlagged });
          const presentations = new Map<string, number>();
          for (const r of session.responses) {
            try {
              const raw = JSON.parse(r.rawResponseJson) as { stimulus?: { presentationMode?: string } | null };
              const mode = raw.stimulus?.presentationMode;
              if (mode) presentations.set(mode, (presentations.get(mode) ?? 0) + 1);
            } catch {
              // ignore corrupt raw
            }
          }
          return (
            <>
              <section>
                <h2 className="font-extrabold">شرایط ارائه و محرک‌ها</h2>
                <p className="mt-2 text-base leading-8 text-slate-700">
                  {presentations.size
                    ? [...presentations.entries()].map(([mode, count]) => `${mode}: ${toPersianDigits(count)} قلم`).join(" ـ ")
                    : "فراداده‌ی ارائه‌ی محرک در این جلسه ثبت نشده است."}
                  {" "}ـ نسخه‌ی محتوا: <span dir="ltr">{session.version.contentVersion}</span>
                </p>
                <p className="mt-1 text-xs leading-6 text-slate-500">
                  محرک‌های آزمایشی (رنگی/ترتیبی) با فرم کاغذی یا دیجیتال استاندارد معادل فرض نمی‌شوند.
                </p>
              </section>
              <section>
                <h2 className="font-extrabold">پروفایل حافظه</h2>
                <p className="mt-2 text-base leading-8 text-slate-700">
                  تلاش‌های ثبت فوری: {memory.learningTrials.map((t) => (t.missing ? "غایب" : "ثبت‌شده")).join("، ")}
                  {" "}ـ یادآوری خودانگیخته: {memory.spontaneousRecall ? "ثبت‌شده" : "ثبت‌نشده"}
                  {" "}ـ سرنخ: {memory.cuedRecall ? "ثبت‌شده (مرحله جدا)" : "ثبت‌نشده"}
                  {" "}ـ تأخیر اندازه‌گیری‌شده: {memory.recallDelayMs === null ? "—" : `${toPersianDigits(Math.round(memory.recallDelayMs / 1000))} ثانیه`}
                </p>
                <p className="mt-1 text-xs leading-6 text-slate-500">
                  ثبت فوری در نمره کل ۳۰ نمره‌ای وارد نمی‌شود. انطباق زمانی بدون پروتکل مجاز قابل تأیید نیست.
                </p>
              </section>
            </>
          );
        })()}

        <section>
          <h2 className="font-extrabold">تفسیر متخصص</h2>
          <p className="mt-2 whitespace-pre-wrap rounded-2xl bg-slate-50 p-4 text-base leading-8 text-slate-700">
            {session.clinicalNotes?.trim() || "تفسیر متخصص در این جلسه ثبت نشده است."}
          </p>
        </section>

        {(deviations.length > 0 || qualityFlags.size > 0 || session.interruptionFlagged) && (
          <section>
            <h2 className="font-extrabold">انحراف پروتکل و پرچم‌های کیفیت فنی</h2>
            <ul className="mt-2 list-inside list-disc space-y-1 text-base leading-7 text-slate-700">
              {session.interruptionFlagged && <li>وقفه‌ی فنی مؤثر بر اجرای استاندارد (نیازمند توجه در تفسیر).</li>}
              {deviations.map((deviation, index) => (
                <li key={index}>{deviation}</li>
              ))}
              {[...qualityFlags].map((flag) => (
                <li key={flag}><span dir="ltr">{flag}</span></li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-slate-500">پرچم‌های فنی، پاسخ شناختی محسوب نمی‌شوند.</p>
          </section>
        )}

        {canReview && finalized && (
          <>
            <section className="rounded-2xl border border-violet-100 bg-violet-50/50 p-4 print:hidden">
              <h2 className="font-extrabold text-violet-900">پیش‌نویس تفسیر کمکی</h2>
              <p className="mt-1 text-sm leading-7 text-slate-600">
                پیش‌نویس توصیفی از روی نمرات تأییدشده ساخته می‌شود؛ تا تأیید شما در گزارش نمی‌آید و تشخیص تولید نمی‌کند.
              </p>
              {session.interpretationDrafts.map((draft) => {
                let summary = "";
                try {
                  summary = (JSON.parse(draft.contentJson) as { summaryFa?: string }).summaryFa ?? "";
                } catch {
                  summary = "";
                }
                return (
                  <div key={draft.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3 text-sm">
                    <span>
                      <b>{draft.status === "APPROVED" ? "تأییدشده" : draft.status === "REJECTED" ? "ردشده" : "پیش‌نویس"}</b> ـ {formatTehran(draft.createdAt)}
                      {summary ? <span className="block text-slate-500">{summary.slice(0, 140)}…</span> : null}
                    </span>
                    {draft.status === "DRAFT" && (
                      <form action={approveInterpretationDraftAction}>
                        <input type="hidden" name="draftId" value={draft.id} />
                        <button type="submit" className="min-h-11 rounded-xl bg-violet-600 px-4 font-bold text-white hover:bg-violet-700">
                          تأیید و درج در جلسه
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
              <form action={generateInterpretationDraftAction} className="mt-3">
                <input type="hidden" name="sessionId" value={session.id} />
                <button type="submit" className="min-h-12 rounded-xl bg-slate-800 px-5 font-bold text-white hover:bg-slate-900">
                  ساخت پیش‌نویس تفسیر جدید
                </button>
              </form>
            </section>

            <section className="rounded-2xl border border-slate-200 p-4 print:hidden">
              <h2 className="font-extrabold">نسخه‌های گزارش صادرشده</h2>
              {session.reportRevisions.length ? (
                <ul className="mt-2 space-y-1 text-sm text-slate-600">
                  {session.reportRevisions.map((revision) => (
                    <li key={revision.id}>
                      نسخه {toPersianDigits(revision.revisionNo)} ـ {revision.reportType} ـ {formatTehran(revision.createdAt)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-slate-500">هنوز نسخه‌ای صادر نشده است.</p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {(["specialist", "patient", "research"] as const).map((type) => (
                  <form key={type} action={createReportRevisionAction}>
                    <input type="hidden" name="sessionId" value={session.id} />
                    <input type="hidden" name="reportType" value={type} />
                    <button type="submit" className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50">
                      صدور نسخه‌ی {type === "specialist" ? "متخصص" : type === "patient" ? "بیمار" : "پژوهشی"}
                    </button>
                  </form>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 p-4 print:hidden">
              <h2 className="font-extrabold">توصیه‌های پیگیری (گزارش بیمار)</h2>
              <form action={saveFollowUpNotesAction} className="mt-2 space-y-2">
                <input type="hidden" name="sessionId" value={session.id} />
                <textarea
                  name="followUpNotes"
                  defaultValue={session.followUpNotes}
                  rows={2}
                  placeholder="توصیه‌ی پیگیری که در گزارش بیمارپسند نمایش داده می‌شود…"
                  className="w-full rounded-2xl border border-slate-300 p-3 text-base leading-8"
                />
                <button type="submit" className="min-h-12 rounded-xl bg-slate-800 px-5 font-bold text-white hover:bg-slate-900">
                  ذخیره‌ی توصیه‌های پیگیری
                </button>
              </form>
            </section>
          </>
        )}

        <footer className="border-t border-slate-200 pt-4 text-base">
          <p>
            <span className="font-bold">وضعیت تأیید:</span>{" "}
            {finalized
              ? `نهایی‌شده توسط ${finalizerName ?? "متخصص"} در ${formatTehran(session.finalResult?.finalizedAt ?? session.updatedAt)}`
              : "در انتظار تأیید نهایی متخصص"}
          </p>
          <p className="mt-1 text-slate-500">
            متخصص ناظر: {session.specialist ? [session.specialist.firstName, session.specialist.lastName].filter(Boolean).join(" ") || session.specialist.username : "—"}
          </p>
          <p className="mt-2 text-xs leading-6 text-slate-400">
            این گزارش غربالگری شناختی است و به‌تنهایی تشخیص پزشکی محسوب نمی‌شود. تفسیر نهایی با متخصص و بر اساس
            شرایط اجرای این جلسه انجام شده است.
          </p>
        </footer>
      </article>
    </div>
  );
}
