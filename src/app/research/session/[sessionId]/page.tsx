import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatTehran } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";
import {
  RESEARCH_QUALITY_LABEL,
  RESEARCH_RUN_STATUS_LABEL,
  RESEARCH_SESSION_LABEL,
  RESEARCH_SESSION_STATUS_LABEL,
  RESEARCH_TASK_LABEL,
  RESEARCH_TASK_SHORT,
} from "@/lib/research-types";
import { startResearchRun } from "@/server/research";

export const metadata: Metadata = { title: "نوبت ارزیابی پژوهش", robots: { index: false, follow: false } };

const INSTRUCTIONS: Record<string, string[]> = {
  cpt: [
    "در هر کوشش یک شکل نمایش داده می‌شود.",
    "فقط برای شکل هدف (ستاره) کلید فاصله را بزنید.",
    "برای شکل‌های دیگر کلیدی نزنید.",
  ],
  vs: [
    "در هر جست‌وجو یک هدف در یکی از مکان‌ها پنهان است.",
    "روی مکان‌ها کلیک کنید تا هدف پیدا شود.",
    "مکان‌های هدفِ جست‌وجوهای قبلی همان بلوک را دوباره انتخاب نکنید.",
  ],
  sst: [
    "به جهت پیکان با کلید چپ یا راست پاسخ دهید.",
    "اگر علامت «توقف» ظاهر شد، پاسخ ندهید.",
    "پاسخ را سریع و دقیق بدهید و منتظر علامت توقف نمانید.",
  ],
};

export default async function ResearchSessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireUser("/research");
  const { sessionId } = await params;
  const { error, ok } = await searchParams;
  const session = await db.researchSession.findUnique({
    where: { id: sessionId },
    include: {
      study: true,
      participant: true,
      assignments: {
        orderBy: { order: "asc" },
        include: {
          runs: {
            orderBy: { startedAt: "desc" },
            select: {
              id: true,
              status: true,
              qualityStatus: true,
              qualityReason: true,
              scoreMain: true,
              selectedForAnalysis: true,
              startedAt: true,
              completedAt: true,
            },
          },
        },
      },
    },
  });
  if (!session || session.participant.userId !== user.id) notFound();

  const assessments = session.assignments.filter((assignment) => assignment.kind === "ASSESSMENT");
  const training = session.assignments.filter((assignment) => assignment.kind === "TRAINING");
  const completed = assessments.filter((assignment) => assignment.status === "COMPLETED").length;
  const study = session.study;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-l from-brand-50 to-calm-50 p-5">
        <p className="text-xs text-slate-500">{study.title} — کد {study.code}</p>
        <h1 className="text-2xl font-extrabold">
          {RESEARCH_SESSION_LABEL[session.label] ?? session.label}
          {session.sequence > 1 ? ` ${toPersianDigits(session.sequence)}` : ""}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          کد پژوهشی: <span className="font-bold">{session.participant.researchCode}</span> — وضعیت:{" "}
          {RESEARCH_SESSION_STATUS_LABEL[session.status] ?? session.status}
        </p>
        <p className="mt-2 text-sm text-slate-600">
          پیشرفت: {toPersianDigits(completed)} از {toPersianDigits(assessments.length)} تکلیف تکمیل شده است.
        </p>
        {session.scheduledAt && <p className="mt-1 text-xs text-slate-500">زمان برنامه‌ریزی‌شده: {formatTehran(session.scheduledAt)}</p>}
      </div>

      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{ok}</p>}

      {!study.collectionEnabled && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          جمع‌آوری رسمی این مطالعه در پنل محقق فعال نشده است. تا فعال‌سازی، شروع آزمون ممکن نیست.
        </p>
      )}

      <div className="space-y-4">
        {assessments.map((assignment, index) => {
          const lastRun = assignment.runs[0];
          const isComplete = assignment.status === "COMPLETED";
          const hasRunning = assignment.runs.some((run) => run.status === "RUNNING");
          const taskKey = assignment.taskKey;
          return (
            <section key={assignment.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">تکلیف {toPersianDigits(index + 1)}</p>
                  <h2 className="text-lg font-extrabold">{RESEARCH_TASK_LABEL[taskKey as keyof typeof RESEARCH_TASK_LABEL] ?? taskKey}</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {RESEARCH_TASK_SHORT[taskKey as keyof typeof RESEARCH_TASK_SHORT] ?? taskKey} — وضعیت:{" "}
                    {isComplete ? "تکمیل‌شده" : hasRunning ? "در حال اجرا" : "شروع‌نشده"}
                  </p>
                </div>
                <div className="text-left text-xs text-slate-500">
                  {lastRun ? (
                    <>
                      <p>آخرین اجرا: {RESEARCH_RUN_STATUS_LABEL[lastRun.status] ?? lastRun.status}</p>
                      <p>وضعیت داده: {RESEARCH_QUALITY_LABEL[lastRun.qualityStatus] ?? lastRun.qualityStatus}</p>
                      {lastRun.completedAt && <p>{formatTehran(lastRun.completedAt)}</p>}
                    </>
                  ) : (
                    <p>هنوز اجرایی ثبت نشده است.</p>
                  )}
                </div>
              </div>

              <ul className="mt-3 list-inside list-disc space-y-1 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                {(INSTRUCTIONS[taskKey] ?? []).map((line) => (
                  <li key={line}>{line}</li>
                ))}
                <li>مرحله‌ی تمرینی جداگانه با بازخورد دارد و داده‌ی آن در نمره‌ی رسمی حساب نمی‌شود.</li>
                <li>در صورت تغییر زبانه یا از دست رفتن تمرکز، وقفه ثبت می‌شود و ادامه در میانه‌ی کوشش ممکن نیست.</li>
              </ul>

              {isComplete && (
                <div className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
                  این تکلیف تکمیل شده و داده‌ی آن ثبت شده است. اجرای مجدد، اجرای قبلی را حذف نمی‌کند؛ اجرای مورد تأیید برای تحلیل را محقق انتخاب می‌کند.
                </div>
              )}

              {study.participantScoreVisible && lastRun?.status === "COMPLETED" && lastRun.scoreMain != null && (
                <p className="mt-3 rounded-xl bg-brand-50 p-3 text-sm text-brand-800">
                  نمره‌ی اصلی این اجرا: <span className="font-extrabold">{toPersianDigits(lastRun.scoreMain)}</span>{" "}
                  ({RESEARCH_QUALITY_LABEL[lastRun.qualityStatus] ?? lastRun.qualityStatus})
                </p>
              )}

              {lastRun?.status === "RUNNING" && (
                <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                  یک اجرای نیمه‌تمام ثبت شده است. ادامه در میانه‌ی کوشش مجاز نیست؛ با شروع اجرای جدید، اجرای قبلی «ناتمام» ثبت می‌شود و محفوظ می‌ماند.
                </p>
              )}

              <form action={startResearchRun} className="mt-4">
                <input type="hidden" name="assignmentId" value={assignment.id} />
                <button
                  type="submit"
                  disabled={!study.collectionEnabled}
                  className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {lastRun ? (hasRunning ? "شروع اجرای جدید" : "اجرای مجدد") : "شروع آزمون"}
                </button>
              </form>
            </section>
          );
        })}
      </div>

      {training.length > 0 && (
        <section className="rounded-2xl border border-brand-100 bg-brand-50/50 p-5">
          <h2 className="font-extrabold text-slate-800">جلسات تمرین شناختی</h2>
          <p className="mt-1 text-sm text-slate-600">
            تمرین‌های شناختی بین ارزیابی پیش‌آزمون و پس‌آزمون انجام می‌شوند و در صفحه‌ی اصلی پژوهش قابل اجرا هستند؛ نمره‌ی ارزیابی فقط از آزمون‌های رسمی CPT/VS/SST محاسبه می‌شود.
          </p>
          <ul className="mt-3 list-inside list-disc text-sm text-slate-700">
            {training.map((assignment) => (
              <li key={assignment.id}>
                {assignment.programCode ?? assignment.taskKey} — جلسه {toPersianDigits(assignment.sessionNo ?? 0)} —{" "}
                {assignment.status === "COMPLETED" ? "تکمیل‌شده" : assignment.status === "IN_PROGRESS" ? "در حال اجرا" : assignment.status}
              </li>
            ))}
          </ul>
          <Link href="/research" className="mt-3 inline-block rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white">
            رفتن به جلسات تمرین
          </Link>
        </section>
      )}

      <Link href="/research" className="inline-block rounded-xl border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
        بازگشت به فهرست مطالعات
      </Link>
    </div>
  );
}
