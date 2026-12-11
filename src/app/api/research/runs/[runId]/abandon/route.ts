import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { abandonResearchRun } from "@/lib/research-run";

export async function POST(req: NextRequest, ctx: { params: Promise<{ runId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "unauthenticated" }, { status: 401 });
  const { runId } = await ctx.params;
  const run = await db.researchRun.findUnique({
    where: { id: runId },
    select: { id: true, status: true, participant: { select: { userId: true } } },
  });
  if (!run) return NextResponse.json({ ok: false, error: "not-found" }, { status: 404 });
  if (run.participant.userId !== user.id && user.role !== "ADMIN") {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }
  let reason = "اجرا بدون تکمیل رها شد";
  try {
    const text = await req.text();
    if (text) {
      const body = JSON.parse(text) as { reason?: unknown };
      if (typeof body.reason === "string" && body.reason.trim()) reason = body.reason.trim().slice(0, 300);
    }
  } catch {
    // دلیل پیش‌فرض استفاده می‌شود.
  }
  const result = await abandonResearchRun(runId, reason);
  if (!result.ok) return NextResponse.json({ ok: false, error: "not-running" }, { status: 409 });
  await audit(user.id, "research.run.abandon", { targetType: "ResearchRun", targetId: runId, meta: { reason } });
  return NextResponse.json({ ok: true });
}
