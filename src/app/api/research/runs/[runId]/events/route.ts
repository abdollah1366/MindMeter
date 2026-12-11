import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { sanitizeEventBatch, researchEventDbData } from "@/lib/research-events";
import { sanitizeRunMeta } from "@/lib/research-run";

const MAX_BODY = 1_500_000;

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
  if (run.status !== "RUNNING") return NextResponse.json({ ok: false, error: "not-running" }, { status: 409 });

  const text = await req.text();
  if (text.length > MAX_BODY) return NextResponse.json({ ok: false, error: "too-large" }, { status: 413 });
  let body: { events?: unknown; meta?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ ok: false, error: "invalid-json" }, { status: 400 });
  }
  const events = sanitizeEventBatch(body.events ?? []);
  if (!events) return NextResponse.json({ ok: false, error: "invalid-events" }, { status: 400 });
  const meta = sanitizeRunMeta(body.meta);
  if (meta.deviceType !== "unknown" || meta.inputType !== "unknown") {
    await db.researchRun.update({ where: { id: runId }, data: meta });
  }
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
  return NextResponse.json({ ok: true, saved: events.length });
}
