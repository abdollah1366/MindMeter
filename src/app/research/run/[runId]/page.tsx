import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { isResearchTaskKey, RESEARCH_TASK_LABEL, RESEARCH_TASK_SHORT } from "@/lib/research-types";
import { parseProtocolSnapshot, parseResearchPlan } from "@/lib/research-run";
import ResearchRunner from "@/components/research/ResearchRunner";

export const metadata: Metadata = { title: "اجرای آزمون پژوهش", robots: { index: false, follow: false } };

export default async function ResearchRunPage({ params }: { params: Promise<{ runId: string }> }) {
  const user = await requireUser("/research");
  const { runId } = await params;
  const run = await db.researchRun.findUnique({
    where: { id: runId },
    include: { participant: true, study: true, session: true, protocolVersion: true },
  });
  if (!run) notFound();
  if (run.participant.userId !== user.id && user.role !== "ADMIN") notFound();
  const nextHref = run.sessionId ? `/research/session/${run.sessionId}` : "/research";
  if (run.status !== "RUNNING") redirect(nextHref);
  if (!isResearchTaskKey(run.taskKey)) notFound();

  const config = parseProtocolSnapshot(run.protocolSnapshot);
  const plan = parseResearchPlan(run.planJson, run.taskKey, config, run.seed);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-slate-900 p-5 text-white">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-slate-400">{run.study.title} — کد {run.study.code}</p>
            <h1 className="text-xl font-extrabold">{RESEARCH_TASK_LABEL[run.taskKey]}</h1>
            <p className="mt-1 text-sm text-slate-300">
              کد پژوهشی: {run.participant.researchCode}
              {run.session ? ` — ${run.session.label}` : ""}
            </p>
          </div>
          <div className="text-left text-xs text-slate-400">
            <p>شناسه اجرا: {run.id.slice(-8)}</p>
            <p>نسخه پروتکل: {run.protocolVersion.version}</p>
            <p>نسخه نمره‌دهی: {run.scoringVersion}</p>
            <p>{RESEARCH_TASK_SHORT[run.taskKey]}</p>
          </div>
        </div>
      </div>

      <ResearchRunner runId={run.id} taskKey={run.taskKey} config={config} plan={plan} nextHref={nextHref} />

      <p className="text-center text-xs text-slate-500">
        در صورت بستن یا ترک این صفحه، اجرا «ناتمام» ثبت می‌شود و داده‌های ثبت‌شده محفوظ می‌مانند.
      </p>
      <div className="text-center">
        <Link href={nextHref} className="text-xs text-slate-500 underline">
          بازگشت بدون ادامه
        </Link>
      </div>
    </div>
  );
}
