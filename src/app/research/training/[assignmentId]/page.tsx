import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { TRAINING_PROGRAM_LABEL, TRAINING_EXERCISES } from "@/lib/research-training";
import TrainingRunner from "@/components/research/TrainingRunner";

export const metadata: Metadata = { title: "جلسه‌ی تمرین شناختی", robots: { index: false, follow: false } };

export default async function ResearchTrainingPage({ params }: { params: Promise<{ assignmentId: string }> }) {
  const user = await requireUser("/research");
  const { assignmentId } = await params;
  const assignment = await db.researchAssignment.findUnique({
    where: { id: assignmentId },
    include: { participant: true, study: true },
  });
  if (!assignment || assignment.kind !== "TRAINING") notFound();
  if (assignment.participant.userId !== user.id && user.role !== "ADMIN") notFound();

  if (assignment.status === "COMPLETED") {
    redirect("/research?ok=" + encodeURIComponent("این جلسه‌ی تمرین قبلاً تکمیل شده است."));
  }
  if (assignment.status !== "IN_PROGRESS") {
    redirect("/research");
  }

  const programLabel =
    assignment.programCode === "REHAB12" ? TRAINING_PROGRAM_LABEL : (assignment.programCode ?? "تمرین شناختی");

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-slate-900 p-5 text-white">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-slate-400">{assignment.study.title} — کد {assignment.study.code}</p>
            <h1 className="text-xl font-extrabold">توانبخشی شناختی</h1>
            <p className="mt-1 text-sm text-slate-300">
              کد پژوهشی: {assignment.participant.researchCode} ـ {programLabel} ـ جلسه {assignment.sessionNo ?? "—"}
            </p>
          </div>
          <div className="text-left text-xs text-slate-400">
            <p>{TRAINING_EXERCISES.length} تمرین در ۳ بلوک</p>
          </div>
        </div>
      </div>

      <TrainingRunner
        assignmentId={assignment.id}
        sessionNo={assignment.sessionNo ?? 0}
        programLabel={programLabel}
      />

      <p className="text-center text-xs text-slate-500">
        در صورت بستن یا ترک این صفحه، جلسه «ناتمام» ثبت می‌شود و می‌توانید آن را دوباره شروع کنید.
      </p>
      <div className="text-center">
        <Link href="/research" className="text-xs text-slate-500 underline">
          بازگشت بدون ادامه
        </Link>
      </div>
    </div>
  );
}
