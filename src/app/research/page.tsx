import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatTehran } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";
import {
  RESEARCH_SESSION_LABEL,
  RESEARCH_SESSION_STATUS_LABEL,
  RESEARCH_TASK_SHORT,
} from "@/lib/research-types";
import { TRAINING_PROGRAM_CODE, TRAINING_PROGRAM_LABEL } from "@/lib/research-training";
import { startTrainingSession } from "@/server/research";

export const metadata: Metadata = { title: "ارزیابی شناختی پژوهش", robots: { index: false, follow: false } };

export default async function ResearchHome({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireUser("/research");
  const { error, ok } = await searchParams;
  const participations = await db.researchParticipant.findMany({
    where: { userId: user.id },
    include: {
      study: true,
      sessions: {
        orderBy: [{ sequence: "asc" }, { createdAt: "asc" }],
        include: {
          assignments: {
            where: { kind: "ASSESSMENT" },
            orderBy: { order: "asc" },
            select: { id: true, taskKey: true, status: true },
          },
        },
      },
      assignments: {
        where: { kind: "TRAINING" },
        orderBy: [{ sessionNo: "asc" }, { createdAt: "asc" }],
        select: { id: true, programCode: true, sessionNo: true, status: true, scoreMain: true, completedAt: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-l from-brand-50 to-calm-50 p-5">
        <p className="text-xs text-slate-500">پژوهش</p>
        <h1 className="text-2xl font-extrabold">ارزیابی شناختی پژوهش</h1>
        <p className="mt-1 text-sm text-slate-600">
          فقط تکالیفی که برای شما تخصیص داده شده‌اند نمایش داده می‌شوند. نمره‌ها به‌صورت پیش‌فرض برای شرکت‌کننده نمایش داده نمی‌شوند.
        </p>
      </div>

      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{ok}</p>}

      {participations.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          در حال حاضر در هیچ مطالعه‌ی پژوهشی ثبت نشده‌اید. برای شرکت در مطالعه با محقق تماس بگیرید.
        </div>
      ) : (
        participations.map((participation) => {
          const study = participation.study;
          const total = participation.sessions.reduce((sum, session) => sum + session.assignments.length, 0);
          const done = participation.sessions.reduce(
            (sum, session) => sum + session.assignments.filter((assignment) => assignment.status === "COMPLETED").length,
            0,
          );
          const trainings = participation.assignments;
          const trainingsDone = trainings.filter((item) => item.status === "COMPLETED").length;
          const nextTraining = trainings.find((item) => item.status !== "COMPLETED");
          const trainingLabel = (code: string | null) => (code === TRAINING_PROGRAM_CODE ? TRAINING_PROGRAM_LABEL : code ?? "تمرین شناختی");
          return (
            <section key={participation.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">کد مطالعه {study.code}</p>
                  <h2 className="text-lg font-extrabold">{study.title}</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    کد پژوهشی شما: <span className="font-bold text-slate-800">{participation.researchCode}</span>
                  </p>
                </div>
                <div className="text-left text-xs text-slate-500">
                  <p>پیشرفت کل: {toPersianDigits(done)} از {toPersianDigits(total)} تکلیف</p>
                  <p className={study.collectionEnabled ? "text-emerald-700" : "text-amber-700"}>
                    {study.collectionEnabled ? "جمع‌آوری رسمی فعال است" : "جمع‌آوری رسمی هنوز فعال نشده است"}
                  </p>
                  {!study.collectionEnabled && <p>برای شروع آزمون با محقق هماهنگ کنید.</p>}
                </div>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {participation.sessions.map((session) => {
                  const completed = session.assignments.filter((assignment) => assignment.status === "COMPLETED").length;
                  return (
                    <Link
                      key={session.id}
                      href={`/research/session/${session.id}`}
                      className="rounded-2xl border border-slate-200 p-4 transition hover:border-brand-300 hover:bg-brand-50/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold">
                          {RESEARCH_SESSION_LABEL[session.label] ?? session.label}
                          {session.sequence > 1 ? ` ${toPersianDigits(session.sequence)}` : ""}
                        </p>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                          {RESEARCH_SESSION_STATUS_LABEL[session.status] ?? session.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {session.scheduledAt ? `زمان برنامه‌ریزی‌شده: ${formatTehran(session.scheduledAt)}` : "بدون زمان برنامه‌ریزی‌شده"}
                      </p>
                      <p className="mt-2 text-sm text-slate-700">
                        تکمیل‌شده: {toPersianDigits(completed)} از {toPersianDigits(session.assignments.length)}
                      </p>
                      <p className="mt-2 text-xs text-brand-700">
                        تکالیف: {session.assignments.map((assignment) => RESEARCH_TASK_SHORT[assignment.taskKey as keyof typeof RESEARCH_TASK_SHORT] ?? assignment.taskKey).join("، ")}
                      </p>
                    </Link>
                  );
                })}
              </div>

              {trainings.length > 0 && (
                <div className="mt-4 rounded-2xl border border-brand-100 bg-brand-50/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-extrabold text-slate-800">جلسات تمرین شناختی</h3>
                    <span className="text-xs text-slate-600">
                      {toPersianDigits(trainingsDone)} از {toPersianDigits(trainings.length)} جلسه تکمیل شده است
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    هر جلسه شامل تمرین‌های توجه، حافظه کاری و کنترل اجرایی است و بین ارزیابی پیش‌آزمون و پس‌آزمون انجام می‌شود.
                  </p>
                  {nextTraining && (
                    <form action={startTrainingSession} className="mt-3">
                      <input type="hidden" name="assignmentId" value={nextTraining.id} />
                      <button
                        type="submit"
                        disabled={!study.collectionEnabled}
                        className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {nextTraining.status === "IN_PROGRESS" ? "ادامه‌ی" : "شروع"} جلسه {toPersianDigits(nextTraining.sessionNo ?? 0)} ـ {trainingLabel(nextTraining.programCode)}
                      </button>
                      {!study.collectionEnabled && <span className="mr-2 text-xs text-amber-700">جمع‌آوری رسمی فعال نیست.</span>}
                    </form>
                  )}
                  <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                    {trainings.map((item) => (
                      <span
                        key={item.id}
                        className={`rounded-full px-2 py-1 ${
                          item.status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-800"
                            : item.status === "IN_PROGRESS"
                              ? "bg-amber-100 text-amber-800"
                              : item.status === "INCOMPLETE"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-white text-slate-600 ring-1 ring-slate-200"
                        }`}
                      >
                        جلسه {toPersianDigits(item.sessionNo ?? 0)}
                        {item.status === "COMPLETED" && item.scoreMain != null ? ` ـ ${toPersianDigits(Math.round(item.scoreMain * 10) / 10)}٪` : ""}
                        {item.status === "COMPLETED" && item.completedAt ? ` ـ ${formatTehran(item.completedAt)}` : ""}
                        {item.status === "IN_PROGRESS" ? " ـ در حال اجرا" : item.status === "INCOMPLETE" ? " ـ ناتمام" : ""}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
