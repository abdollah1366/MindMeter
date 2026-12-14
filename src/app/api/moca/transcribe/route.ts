import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { canAccessMocaSession } from "@/lib/moca/access";
import { resolveMocaActor } from "@/lib/moca/access.server";
import { runTranscriptionJob } from "@/lib/moca/stt-job.server";

/**
 * اجرای (یا اجرای مجدد) کار رونویسی یک پاسخ — ناهمگن از دید اجرای ارزیابی،
 * ایدمپوتنت بر مبنای (responseId, audioHash). شکست فنی فقط وضعیت پردازش را
 * FAILED می‌کند و پاسخ/نمره را دست نمی‌زند.
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "unauthenticated" }, { status: 401 });

  let body: { responseId?: unknown; force?: unknown } = {};
  try {
    body = (await req.json()) as { responseId?: unknown; force?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: "invalid-json" }, { status: 400 });
  }
  const responseId = typeof body.responseId === "string" ? body.responseId : "";
  if (!responseId) return NextResponse.json({ ok: false, error: "response-required" }, { status: 400 });

  const response = await db.mocaResponse.findUnique({
    where: { id: responseId },
    include: { session: { select: { patientId: true, specialistId: true } } },
  });
  if (!response) return NextResponse.json({ ok: false, error: "not-found" }, { status: 404 });
  if (!canAccessMocaSession(await resolveMocaActor(user), response.session)) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }

  let outcome: Awaited<ReturnType<typeof runTranscriptionJob>>;
  try {
    outcome = await runTranscriptionJob(responseId, { force: body.force === true });
  } catch {
    return NextResponse.json({ ok: false, error: "transcription-job-failed" }, { status: 500 });
  }
  await audit(user.id, "moca.transcription.run", {
    targetType: "MocaResponse",
    targetId: responseId,
    meta: { status: outcome.status, provider: outcome.provider, model: outcome.model },
  });
  return NextResponse.json({
    ok: outcome.status === "COMPLETED" || outcome.status === "SKIPPED_ALREADY_DONE",
    ...outcome,
  });
}
