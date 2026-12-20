import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { loadConnersRunnerSession } from "@/lib/conners/conners.server";
import ConnersRunner from "@/components/conners/ConnersRunner";

export const metadata: Metadata = { title: "اجرای آزمون کانرز" };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ sessionId: string }> };

export default async function ConnersRunPage({ params }: Props) {
  const { sessionId } = await params;
  const user = await requireUser(`/conners/run/${sessionId}`);
  const data = await loadConnersRunnerSession({
    sessionId,
    userId: user.id,
    userRole: user.role,
  });
  if (!data) notFound();

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <ConnersRunner data={data} accessToken={null} />
    </div>
  );
}
