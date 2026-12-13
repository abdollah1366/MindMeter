import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { displayName } from "@/lib/clinicians";
import { ageFrom } from "@/lib/jalali";
import { formatTehran } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";
import { canAccessMocaSession } from "@/lib/moca/access";
import { MOCHA_SCORED_DOMAINS, type MocaDomainKey } from "@/lib/moca/types";
import { aggregateApprovedScores } from "@/lib/moca/ai/pipeline";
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

export default async function MocaReportPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/speech/moca/report/${sessionId}`);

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
    },
  });
  if (!session) notFound();
  if (!canAccessMocaSession({ userId: user.id, role: user.role }, session)) notFound();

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
          <h1 className="text-2xl font-extrabold">گزارش ارزیابی شناختی مونترال (MoCA)</h1>
          <p className="mt-1 text-sm text-slate-500">
            غربالگری شناختی چندحوزه‌ای ـ مجموع ۳۰ نمره ـ نسخه‌ی محتوا: <span dir="ltr">{session.version.contentVersion}</span>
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
        </section>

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
