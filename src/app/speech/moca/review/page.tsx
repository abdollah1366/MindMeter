import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { formatTehran } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";
import { canAccessMocaSession, canReviewMocaSession } from "@/lib/moca/access";
import { resolveMocaActor } from "@/lib/moca/access.server";
import { MOCHA_REGISTRATION_DOMAIN, MOCHA_SCORED_DOMAINS, type MocaDomainKey } from "@/lib/moca/types";
import type { MocaStroke } from "@/lib/moca/drawing";
import MocaDrawingReplay from "@/components/moca/MocaDrawingReplay";
import MocaEvidenceOverlay from "@/components/moca/MocaEvidenceOverlay";
import {
  correctMocaTranscriptAction,
  evaluateMocaResponseAction,
  finalizeMocaResultAction,
  reviewMocaAiEvaluationAction,
  saveMocaClinicalNoteAction,
} from "@/server/moca-ai";

export const metadata: Metadata = { title: "بازبینی متخصص آزمون موکا", robots: { index: false, follow: false } };

function domainTitle(domain: string): string {
  if (domain === "registration") return MOCHA_REGISTRATION_DOMAIN.titleFa;
  return MOCHA_SCORED_DOMAINS.find((item) => item.key === domain)?.titleFa ?? domain;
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

function parseStrokes(value: string): MocaStroke[] {
  try {
    const parsed = JSON.parse(value) as unknown;
    const list = Array.isArray(parsed) ? parsed : (parsed as { strokes?: unknown })?.strokes;
    if (!Array.isArray(list)) return [];
    return list.filter(
      (stroke): stroke is MocaStroke =>
        Boolean(stroke) && typeof stroke === "object" && Array.isArray((stroke as MocaStroke).points),
    );
  } catch {
    return [];
  }
}

type EvaluationView = {
  id: string;
  status: string;
  suggestedScore: number | null;
  specialistScore: number | null;
  confidence: number | null;
  rationale: Record<string, unknown>;
};

export default async function MocaReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; ok?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/speech/moca/review");
  const { session: sessionId, ok, error } = await searchParams;
  const actor = await resolveMocaActor(user);

  if (!sessionId) {
    const sessions = await db.mocaSession.findMany({
      where: user.role === "ADMIN" ? {} : { specialistId: user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        status: true,
        createdAt: true,
        version: { select: { contentVersion: true } },
        patient: { select: { firstName: true, lastName: true, username: true } },
      },
    });
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <h1 className="text-2xl font-extrabold">بازبینی جلسه‌های موکا</h1>
        {ok && <p className="rounded-xl bg-emerald-50 p-3 text-base text-emerald-800">{ok}</p>}
        {error && <p className="rounded-xl bg-rose-50 p-3 text-base text-rose-800">{error}</p>}
        {sessions.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-base text-slate-600">
            جلسه‌ای برای بازبینی وجود ندارد. اجرای جلسه و ثبت پاسخ‌ها در فاز بعد به این صفحه متصل می‌شود.
          </p>
        ) : (
          <ul className="space-y-2">
            {sessions.map((session) => (
              <li key={session.id}>
                <Link
                  href={`/speech/moca/review?session=${session.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 hover:border-brand-300"
                >
                  <span className="font-bold">
                    {[session.patient.firstName, session.patient.lastName].filter(Boolean).join(" ") || session.patient.username || "مراجع"}{" "}
                    ـ {session.version.contentVersion}
                  </span>
                  <span className="text-sm text-slate-500">
                    {session.status} ـ {formatTehran(session.createdAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const session = await db.mocaSession.findUnique({
    where: { id: sessionId },
    include: {
      version: { select: { id: true, contentVersion: true } },
    },
  });
  if (!session) notFound();
  if (!canAccessMocaSession(actor, session)) notFound();
  const canReview = canReviewMocaSession(actor, session);

  const [items, responses, evaluations, recordings, drawings, finalResult] = await Promise.all([
    db.mocaAssessmentItem.findMany({ where: { versionId: session.versionId }, orderBy: { order: "asc" } }),
    db.mocaResponse.findMany({ where: { sessionId } }),
    db.mocaAiEvaluation.findMany({ where: { sessionId }, orderBy: { createdAt: "desc" } }),
    db.mocaAudioRecording.findMany({ where: { sessionId }, orderBy: { createdAt: "desc" } }),
    db.mocaDrawingRecord.findMany({ where: { sessionId }, orderBy: { createdAt: "desc" } }),
    db.mocaFinalResult.findUnique({ where: { sessionId } }),
  ]);

  const responseByItem = new Map(responses.map((response) => [response.itemKey, response]));
  const evaluationsView: EvaluationView[] = evaluations.map((evaluation) => ({
    id: evaluation.id,
    status: evaluation.status,
    suggestedScore: evaluation.suggestedScore,
    specialistScore: evaluation.specialistScore,
    confidence: evaluation.confidence,
    rationale: parseObject(evaluation.rationaleJson),
  }));
  const evalsForItem = (itemKey: string, responseId: string | null) =>
    evaluationsView.filter((evaluation) => {
      const result = (evaluation.rationale.result && typeof evaluation.rationale.result === "object"
        ? (evaluation.rationale.result as Record<string, unknown>)
        : {}) as { itemId?: string };
      return result.itemId === itemKey || (responseId !== null && evaluations.find((e) => e.id === evaluation.id)?.responseId === responseId);
    });

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <nav aria-label="مسیر" className="flex flex-wrap gap-2 text-sm text-slate-500">
        <Link href="/speech" className="hover:text-brand-600">ارزیابی گفتار و زبان</Link>
        <span aria-hidden>/</span>
        <Link href="/speech/moca" className="hover:text-brand-600">ارزیابی شناختی مونترال (موکا)</Link>
        <span aria-hidden>/</span>
        <span className="text-slate-700">بازبینی متخصص</span>
      </nav>

      <header className="rounded-3xl bg-gradient-to-bl from-brand-600 via-brand-700 to-calm-700 px-6 py-6 text-white">
        <h1 className="text-2xl font-extrabold">بازبینی و نهایی‌سازی جلسه‌ی موکا</h1>
        <p className="mt-1 text-sm leading-7 text-brand-100/90">
          نسخه: {session.version.contentVersion} ـ وضعیت: {session.status} ـ شیوه‌ی اجرا: {session.administrationMode}
          {session.interruptionFlagged ? " ـ پرچم وقفه‌ی فنی فعال است" : ""}
        </p>
      </header>

      {ok && <p className="rounded-xl bg-emerald-50 p-3 text-base text-emerald-800">{ok}</p>}
      {error && <p className="rounded-xl bg-rose-50 p-3 text-base leading-7 text-rose-800">{error}</p>}

      {finalResult ? (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <h2 className="font-extrabold text-emerald-900">نتیجه‌ی نهایی ثبت شده است</h2>
          <p className="mt-1 text-base text-emerald-800">
            نمره‌ی خام: {toPersianDigits(finalResult.rawTotalScore)} ـ اصلاح تحصیلات: {toPersianDigits(finalResult.educationAdjustment)} ـ
            نمره‌ی نهایی: {toPersianDigits(finalResult.adjustedTotalScore)} از ۳۰ ـ {formatTehran(finalResult.finalizedAt)}
          </p>
        </section>
      ) : (
        canReview && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-extrabold">نهایی‌سازی نتیجه</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              نهایی‌سازی فقط وقتی ممکن است که همه‌ی قلم‌های نمره‌دار یا نمره‌ی تأییدشده‌ی متخصص داشته باشند یا نمره‌ی
              ثبت‌شده‌ی پاسخ کافی باشد و جلسه در وضعیت «در انتظار بازبینی متخصص» قرار گرفته باشد.
            </p>
            <form action={finalizeMocaResultAction} className="mt-3">
              <input type="hidden" name="sessionId" value={session.id} />
              <button
                type="submit"
                disabled={session.status !== "PENDING_SPECIALIST_REVIEW"}
                className="min-h-14 rounded-2xl bg-emerald-600 px-6 text-lg font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
              >
                تأیید و نهایی‌سازی نتیجه
              </button>
              {session.status !== "PENDING_SPECIALIST_REVIEW" && (
                <span className="mr-2 text-sm text-slate-500">وضعیت فعلی جلسه اجازه‌ی نهایی‌سازی نمی‌دهد.</span>
              )}
            </form>
          </section>
        )
      )}

      {canReview && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-extrabold">یادداشت و تفسیر بالینی متخصص</h2>
          <form action={saveMocaClinicalNoteAction} className="mt-2 space-y-2">
            <input type="hidden" name="sessionId" value={session.id} />
            <textarea
              name="clinicalNotes"
              defaultValue={session.clinicalNotes}
              rows={3}
              className="w-full rounded-2xl border border-slate-300 p-3 text-base leading-8"
              placeholder="تفسیر متخصص (در گزارش نمایش داده می‌شود؛ توسط سیستم تولید نمی‌شود)…"
            />
            <button type="submit" className="min-h-12 rounded-xl bg-slate-800 px-5 font-bold text-white hover:bg-slate-900">
              ذخیره‌ی یادداشت بالینی
            </button>
          </form>
        </section>
      )}

      <div className="space-y-4">
        {items.map((item) => {
          const response = responseByItem.get(item.key);
          const raw = parseObject(response?.rawResponseJson);
          const transcriptOriginal = typeof raw.transcriptOriginal === "string" ? raw.transcriptOriginal : null;
          const transcriptNormalized = typeof raw.transcriptNormalized === "string" ? raw.transcriptNormalized : null;
          const recording = recordings.find((candidate) => candidate.itemKey === item.key);
          const drawing = drawings.find((candidate) => candidate.itemKey === item.key);
          const itemEvals = evalsForItem(item.key, response?.id ?? null);
          const strokes = drawing ? parseStrokes(drawing.strokesJson) : [];
          return (
            <section key={item.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-extrabold text-slate-900">
                    {domainTitle(item.domain as MocaDomainKey)} ـ <span dir="ltr">{item.key}</span>
                  </h3>
                  <p className="text-sm text-slate-500">
                    سقف قلم: {toPersianDigits(item.maxScore)}
                    {response
                      ? response.missing
                        ? " ـ پاسخ ثبت نشده (غایب)"
                        : ` ـ نمره‌ی ثبت‌شده‌ی پاسخ: ${response.score === null ? "—" : toPersianDigits(response.score)}`
                      : " ـ پاسخی ثبت نشده است"}
                  </p>
                </div>
                {canReview && (
                  <form action={evaluateMocaResponseAction}>
                    <input type="hidden" name="sessionId" value={session.id} />
                    <input type="hidden" name="itemKey" value={item.key} />
                    <button type="submit" className="min-h-12 rounded-xl bg-violet-600 px-4 text-base font-bold text-white hover:bg-violet-700">
                      اجرای ارزیابی AI
                    </button>
                  </form>
                )}
              </div>

              {recording?.uploadId && (
                <div>
                  <p className="mb-1 text-sm font-bold text-slate-600">ضبط اصلی پاسخ:</p>
                  <audio controls src={`/api/files/${recording.uploadId}`} className="w-full" aria-label="ضبط صوتی پاسخ" />
                </div>
              )}
              {transcriptOriginal && (
                <div className="grid gap-2 text-base sm:grid-cols-2">
                  <p className="rounded-xl bg-slate-50 p-3 leading-7 text-slate-700">
                    <span className="font-bold">رونویسی اصلی:</span> {transcriptOriginal}
                  </p>
                  <p className="rounded-xl bg-brand-50 p-3 leading-7 text-slate-700">
                    <span className="font-bold">نسخه‌ی نرمال‌شده:</span> {transcriptNormalized ?? "—"}
                  </p>
                </div>
              )}
              {transcriptOriginal && canReview && response && (
                <form action={correctMocaTranscriptAction} className="flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-3">
                  <input type="hidden" name="responseId" value={response.id} />
                  <label className="min-w-56 flex-1 text-sm font-bold text-slate-700">
                    اصلاح رونویسی توسط متخصص (متن اصلی حفظ می‌شود)
                    <input name="correctedText" defaultValue={transcriptOriginal} className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 font-normal" />
                  </label>
                  <button type="submit" className="min-h-12 rounded-xl bg-slate-800 px-4 font-bold text-white hover:bg-slate-900">
                    ثبت اصلاح رونویسی
                  </button>
                </form>
              )}
              {strokes.length > 0 && <MocaDrawingReplay strokes={strokes} title="بازپخش نقاشی" />}

              {itemEvals.map((evaluation) => {
                const result = (evaluation.rationale.result && typeof evaluation.rationale.result === "object"
                  ? (evaluation.rationale.result as Record<string, unknown>)
                  : {}) as { evidence?: { feature: string; value: unknown; detailFa?: string }[]; qualityFlags?: string[]; biomarkers?: Record<string, unknown>; detectedFeatures?: Record<string, unknown> };
                const evidence = Array.isArray(result.evidence) ? result.evidence : [];
                const flags = Array.isArray(result.qualityFlags) ? result.qualityFlags : [];
                return (
                  <div key={evaluation.id} className="space-y-2 rounded-2xl border border-violet-100 bg-violet-50/50 p-4">
                    <div className="flex flex-wrap items-center gap-2 text-base">
                      <span className="font-extrabold text-violet-900">پیشنهاد AI:</span>
                      <span>{evaluation.suggestedScore === null ? "بدون پیشنهاد" : toPersianDigits(evaluation.suggestedScore)}</span>
                      <span className="text-slate-500">
                        اطمینان: {evaluation.confidence === null ? "—" : `${toPersianDigits(Math.round(evaluation.confidence * 100))}٪`}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${evaluation.status === "APPROVED" ? "bg-emerald-100 text-emerald-800" : evaluation.status === "REJECTED" ? "bg-rose-100 text-rose-700" : evaluation.status === "UNRESOLVED" ? "bg-slate-200 text-slate-600" : "bg-amber-100 text-amber-800"}`}>
                        {evaluation.status === "APPROVED"
                          ? `تأییدشده: ${evaluation.specialistScore === null ? "—" : toPersianDigits(evaluation.specialistScore)}`
                          : evaluation.status === "REJECTED"
                            ? "ردشده"
                            : evaluation.status === "UNRESOLVED"
                              ? "حل‌نشده"
                              : "در انتظار بازبینی"}
                      </span>
                    </div>
                    {evidence.length > 0 && (
                      <ul className="space-y-1 text-sm text-slate-600">
                        {evidence.map((entry, index) => (
                          <li key={index}>
                            <span dir="ltr" className="font-mono text-xs">{entry.feature}</span>: {String(entry.value ?? "—")}
                            {entry.detailFa ? <span className="block text-xs text-slate-400">{entry.detailFa}</span> : null}
                          </li>
                        ))}
                      </ul>
                    )}
                    {flags.length > 0 && <p className="text-sm text-amber-800">پرچم‌ها: {flags.join("، ")}</p>}
                    {(item.key === "clock-drawing" || item.key === "cube-copy" || item.key === "trail-making-b") &&
                      typeof result.detectedFeatures === "object" &&
                      result.detectedFeatures !== null && (
                        <MocaEvidenceOverlay
                          kind={item.key === "clock-drawing" ? "clock" : item.key === "cube-copy" ? "cube" : "trail"}
                          strokes={strokes}
                          detectedFeatures={result.detectedFeatures as Record<string, unknown>}
                        />
                      )}
                    {canReview && evaluation.status === "PENDING" && (
                      <form action={reviewMocaAiEvaluationAction} className="flex flex-wrap items-end gap-2 border-t border-violet-100 pt-3">
                        <input type="hidden" name="evaluationId" value={evaluation.id} />
                        <label className="text-sm font-bold text-slate-700">
                          نمره‌ی متخصص
                          <input
                            name="specialistScore"
                            type="number"
                            step={1}
                            min={0}
                            max={item.maxScore}
                            defaultValue={evaluation.suggestedScore ?? ""}
                            className="mt-1 block min-h-12 w-32 rounded-xl border border-slate-300 px-3"
                          />
                        </label>
                        <label className="min-w-48 flex-1 text-sm font-bold text-slate-700">
                          یادداشت بازبینی
                          <input name="note" className="mt-1 block min-h-12 w-full rounded-xl border border-slate-300 px-3" />
                        </label>
                        <label className="flex items-center gap-2 pb-2 text-sm font-bold text-slate-700">
                          <input type="checkbox" name="deviation" className="h-5 w-5 accent-rose-600" />
                          انحراف پروتکل در این قلم
                        </label>
                        <button type="submit" name="decision" value="approve" className="min-h-12 rounded-xl bg-emerald-600 px-4 font-bold text-white hover:bg-emerald-700">
                          تأیید / اصلاح و ثبت
                        </button>
                        <button type="submit" name="decision" value="reject" className="min-h-12 rounded-xl border border-rose-300 bg-white px-4 font-bold text-rose-700 hover:bg-rose-50">
                          رد پیشنهاد
                        </button>
                        <button type="submit" name="decision" value="unresolved" className="min-h-12 rounded-xl border border-slate-300 bg-white px-4 font-bold text-slate-600 hover:bg-slate-50">
                          حل‌نشده بماند
                        </button>
                        <p className="w-full text-xs text-slate-500">تغییر نمره نسبت به پیشنهاد AI نیازمند نوشتن دلیل در یادداشت است.</p>
                      </form>
                    )}
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}
