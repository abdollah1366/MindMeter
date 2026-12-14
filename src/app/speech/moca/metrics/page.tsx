import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { formatTehran } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";
import { summarizeAiPerformance } from "@/lib/moca/ai-monitor";

export const metadata: Metadata = { title: "نشانگرهای آزمایشی دیجیتال موکا", robots: { index: false, follow: false } };

function parseObject(value: string | null | undefined): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const BIOMARKER_LABELS: Record<string, string> = {
  drawingDurationMs: "مدت نقاشی",
  drawingStrokeCount: "تعداد ضربه",
  drawingCorrections: "اصلاحات",
  drawingPauseCount: "مکث‌ها",
  drawingPathLength: "طول مسیر",
  speechLatencyMs: "تأخیر پاسخ",
  speechDurationMs: "مدت گفتار",
  speechRateWpm: "سرعت گفتار (واژه/دقیقه)",
  speechMeanPauseMs: "میانگین مکث",
  trailCompletionMs: "زمان اتصال مسیر",
  trailPathLength: "طول مسیر اتصال",
  vigilanceHits: "ضربه‌های درست هوشیاری",
  vigilanceFalseAlarms: "ضربه‌های اضافی هوشیاری",
};

/**
 * پنل پژوهشی نشانگرهای دیجیتال آزمایشی — جدا از نمره‌ی استاندارد و بدون تفسیر بالینی.
 * داده‌ها از آخرین ارزیابی هر قلم در هر جلسه خوانده می‌شوند.
 */
export default async function MocaMetricsPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/speech/moca/metrics");
  if (user.role !== "ADMIN") {
    const profile = await db.clinicianProfile.findUnique({ where: { userId: user.id }, select: { status: true } });
    if (profile?.status !== "APPROVED") notFound();
  }
  const { session: sessionParam } = await searchParams;

  // دامنه‌ی دسترسی (حسابرسی فاز ۶): متخصص فقط جلسه‌های تعیین‌شده‌ی خودش را می‌بیند.
  const scope = user.role === "ADMIN" ? {} : { specialistId: user.id };
  const sessions = await db.mocaSession.findMany({
    where: sessionParam ? { ...scope, id: sessionParam } : { ...scope, finalResult: { isNot: null } },
    orderBy: { createdAt: "desc" },
    take: sessionParam ? 1 : 20,
    select: {
      id: true,
      status: true,
      administrationMode: true,
      createdAt: true,
      version: { select: { contentVersion: true } },
      finalResult: { select: { adjustedTotalScore: true } },
    },
  });

  const sessionIds = sessions.map((session) => session.id);
  const evaluations = sessionIds.length
    ? await db.mocaAiEvaluation.findMany({
        where: { sessionId: { in: sessionIds } },
        orderBy: { createdAt: "desc" },
        select: { sessionId: true, domain: true, status: true, suggestedScore: true, specialistScore: true, confidence: true, model: true, rationaleJson: true },
      })
    : [];
  const summary = summarizeAiPerformance(
    evaluations.map((evaluation) => ({
      itemKey: (parseObject(evaluation.rationaleJson).result as { itemId?: string })?.itemId ?? "",
      domain: evaluation.domain ?? "unknown",
      status: evaluation.status,
      suggestedScore: evaluation.suggestedScore,
      specialistScore: evaluation.specialistScore,
      confidence: evaluation.confidence,
      model: evaluation.model,
      rationaleJson: evaluation.rationaleJson,
    })),
  );

  const latestBySessionItem = new Map<string, Record<string, unknown>>();
  for (const evaluation of evaluations) {
    const result = (parseObject(evaluation.rationaleJson).result && typeof parseObject(evaluation.rationaleJson).result === "object"
      ? (parseObject(evaluation.rationaleJson).result as Record<string, unknown>)
      : {}) as { itemId?: string; biomarkers?: Record<string, unknown> };
    const key = `${evaluation.sessionId}:${result.itemId ?? "unknown"}`;
    if (!latestBySessionItem.has(key) && result.biomarkers) latestBySessionItem.set(key, result.biomarkers);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="rounded-2xl bg-gradient-to-l from-brand-50 to-calm-50 p-5">
        <p className="text-xs text-slate-500">پژوهش</p>
        <h1 className="text-2xl font-extrabold">نشانگرهای دیجیتال آزمایشی موکا</h1>
        <p className="mt-1 text-sm leading-7 text-slate-600">
          این ویژگی‌ها صرفاً توصیف‌گرهای محاسباتی برای پژوهش‌اند؛ اعتبارسنجی بالینی نشده‌اند، با نمره‌ی استاندارد
          ۳۰ نمره‌ای جمع نمی‌شوند و نباید مبنای تصمیم بالینی قرار گیرند.
        </p>
      </div>

      <section className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">کل ارزیابی‌های AI</p><p className="text-xl font-extrabold">{toPersianDigits(summary.totalEvaluations)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">موافقت دقیق با متخصص</p><p className="text-xl font-extrabold">{summary.exactAgreementRate === null ? "—" : `${toPersianDigits(Math.round(summary.exactAgreementRate * 100))}٪`}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">میانگین اختلاف مطلق (AI–متخصص)</p><p className="text-xl font-extrabold">{summary.meanAbsoluteDifference === null ? "—" : toPersianDigits(summary.meanAbsoluteDifference)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">نرخ بازنویسی متخصص</p><p className="text-xl font-extrabold">{summary.overrideRate === null ? "—" : `${toPersianDigits(Math.round(summary.overrideRate * 100))}٪`}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">در انتظار بازبینی</p><p className="text-xl font-extrabold">{toPersianDigits(summary.pending)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">حل‌نشده</p><p className="text-xl font-extrabold">{toPersianDigits(summary.unresolved)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">میانگین زمان پردازش (ms)</p><p className="text-xl font-extrabold">{summary.averageProcessingMs === null ? "—" : toPersianDigits(summary.averageProcessingMs)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">نسخه‌های مدل/روبریک</p><p className="font-mono text-xs" dir="ltr">{[...summary.modelVersions, ...summary.rubricVersions].join(" · ") || "—"}</p></div>
      </section>

      <div className="space-y-4">
        {sessions.map((session) => {
          const rows = [...latestBySessionItem.entries()].filter(([key]) => key.startsWith(session.id));
          return (
            <section key={session.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-extrabold">
                  جلسه‌ی {session.id.slice(-6)} ـ {session.version.contentVersion} ـ {session.administrationMode}
                </h2>
                <span className="text-xs text-slate-500">
                  {formatTehran(session.createdAt)}
                  {session.finalResult ? ` ـ نهایی: ${toPersianDigits(session.finalResult.adjustedTotalScore)} از ۳۰` : ""}
                </span>
              </div>
              {rows.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">برای این جلسه نشانگر آزمایشی ثبت نشده است.</p>
              ) : (
                <div className="mt-3 space-y-3">
                  {rows.map(([key, biomarkers]) => {
                    const itemKey = key.split(":").slice(1).join(":");
                    const entries = Object.entries(biomarkers).filter(([, value]) => value !== null && value !== undefined);
                    if (!entries.length) return null;
                    return (
                      <div key={key}>
                        <p className="font-mono text-xs text-slate-500" dir="ltr">{itemKey}</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {entries.map(([name, value]) => (
                            <span key={name} className="rounded-full bg-slate-50 px-2.5 py-1 text-xs text-slate-700 ring-1 ring-slate-200">
                              {BIOMARKER_LABELS[name] ?? name}: <b>{String(value)}</b>
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
        {sessions.length === 0 && (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            جلسه‌ای یافت نشد. <Link href="/speech/moca/ai-demo" className="font-bold text-brand-700 underline">دموی خط لوله‌ی AI</Link> را ببینید.
          </p>
        )}
      </div>
    </div>
  );
}
