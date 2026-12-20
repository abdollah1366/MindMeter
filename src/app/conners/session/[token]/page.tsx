import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { workflowTokenHash } from "@/lib/workflow-token";
import { loadConnersRunnerSession } from "@/lib/conners/conners.server";
import ConnersRunner from "@/components/conners/ConnersRunner";

export const metadata: Metadata = { title: "پاسخ به آزمون کانرز" };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

export default async function ConnersTokenSessionPage({ params }: Props) {
  const { token } = await params;
  const hash = workflowTokenHash(token);
  if (!hash) notFound();
  const user = await getCurrentUser();
  const data = await loadConnersRunnerSession({
    tokenHash: hash,
    userId: user?.id ?? null,
    userRole: user?.role ?? null,
  });
  if (!data) notFound();

  if (data.session.status === "CANCELLED") {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center">
          <h1 className="text-lg font-extrabold text-slate-900">این جلسه لغو شده است</h1>
          <p className="mt-2 text-sm leading-7 text-slate-600">برای دریافت لینک جدید با متخصص خود در تماس باشید.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <ConnersRunner data={data} accessToken={token} />
    </div>
  );
}
