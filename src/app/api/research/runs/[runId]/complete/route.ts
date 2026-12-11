import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { sanitizeEventBatch, researchEventDbData } from "@/lib/research-events";
import { finalizeResearchRun, sanitizeRunMeta } from "@/lib/research-run";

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

  let body: { events?: unknown; meta?: unknown } = {};
  try {
    const text = await req.text();
    if (text) body = JSON.parse(text);
  } catch {
    return NextResponse.json({ ok: false, error: "invalid-json" }, { status: 400 });
  }
  const events = sanitizeEventBatch(body.events ?? []);
  if (!events) return NextResponse.json({ ok: false, error: "invalid-events" }, { status: 400 });
  if (events.length) {
    await db.$transaction(
      events.map((event) => {
        const data = researchEventDbData(event);
        return db.researchEvent.upsert({
          where: { runId_clientEventId: { runId, clientEventId: event.clientEventId } },
          update: data,
          create: { runId, ...data },
        });
      }),
    );
  }
  const meta = sanitizeRunMeta(body.meta);
  const result = await finalizeResearchRun(runId, meta);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.error === "not-running" ? 409 : 500 });
  }
  await audit(user.id, "research.run.complete", { targetType: "ResearchRun", targetId: runId });
  return NextResponse.json({
    ok: true,
    runId,
    scoreMain: result.score.scoreMain,
    qualityStatus: result.score.qualityStatus,
    qualityReason: result.score.qualityReason,
  });
}
