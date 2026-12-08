import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/guards";
import { findRemoteRun } from "@/lib/clinician-links";
import { activeRunGrant, isRemoteTest } from "@/lib/clinician-run";
import { getVisibleTest } from "@/lib/tests-service";
import { workflowTokenHash } from "@/lib/workflow-token";
import TestRunner from "@/components/TestRunner";

export const metadata: Metadata = {
  title: "آزمون ارسالی متخصص",
  robots: { index: false, follow: false },
};

export default async function RemoteTestPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!workflowTokenHash(token)) notFound();
  const user = await requireUser(`/care/test/${token}`);
  const run = await findRemoteRun(token, user.id);
  if (!run) notFound();
  if (run.status === "DONE" && run.resultId) redirect(`/reports/${run.resultId}`);
  if (run.status !== "PENDING" || !run.remoteExpiresAt) notFound();
  const grant = await activeRunGrant(run);
  if (!grant || grant.revokedAt || grant.createdAt.getTime() !== run.remoteGrantAt?.getTime()) notFound();
  const test = await getVisibleTest(run.testSlug);
  if (!test || !isRemoteTest(test)) notFound();

  return (
    <section className="mx-auto max-w-3xl">
      <h1 className="text-xl font-extrabold">{test.title}</h1>
      <p className="mb-4 mt-2 text-sm leading-7 text-slate-600">
        نتیجه در پروندهٔ شما ثبت می‌شود و متخصص فرستنده، تا زمانی که دسترسی دارد، می‌تواند آن را ببیند.
        اعتبار لینک تا {run.remoteExpiresAt.toLocaleString("fa-IR", {
          timeZone: "Asia/Tehran", dateStyle: "long", timeStyle: "short",
        })} به وقت تهران است.
      </p>
      <TestRunner test={test} remoteToken={token} />
      <Link href="/my-results" className="mt-4 inline-block text-sm text-brand-700 underline">پروندهٔ من</Link>
    </section>
  );
}
