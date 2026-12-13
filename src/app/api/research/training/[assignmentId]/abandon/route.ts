import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";

/** رها کردن جلسه‌ی تمرین در حال اجرا؛ شرکت‌کننده می‌تواند جلسه را دوباره شروع کند. */
export async function POST(_req: NextRequest, ctx: { params: Promise<{ assignmentId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "unauthenticated" }, { status: 401 });
  const { assignmentId } = await ctx.params;
  const assignment = await db.researchAssignment.findUnique({
    where: { id: assignmentId },
    include: { participant: { select: { userId: true } } },
  });
  if (!assignment) return NextResponse.json({ ok: false, error: "not-found" }, { status: 404 });
  if (assignment.participant.userId !== user.id && user.role !== "ADMIN") {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }
  if (assignment.kind !== "TRAINING" || assignment.status !== "IN_PROGRESS") {
    return NextResponse.json({ ok: false, error: "not-running" }, { status: 409 });
  }
  await db.researchAssignment.update({
    where: { id: assignmentId },
    data: { status: "INCOMPLETE", scoreMain: null },
  });
  await audit(user.id, "research.training.abandon", { targetType: "ResearchAssignment", targetId: assignmentId });
  return NextResponse.json({ ok: true });
}
