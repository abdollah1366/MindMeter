import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { saveMocaAudio } from "@/lib/uploads";
import { audit } from "@/lib/audit";
import { canAccessMocaSession } from "@/lib/moca/access";
import { resolveMocaActor } from "@/lib/moca/access.server";
import { enqueueTranscriptionJob } from "@/lib/moca/stt-job.server";
import { BodyTooLargeError, readBodyWithLimit } from "@/lib/moca/upload-guard";

const MAX_BODY = 30 * 1024 * 1024;
const ITEM_KEY = /^[a-z0-9-]{1,80}$/;

/**
 * ذخیره‌ی امن ضبط صوتی قلم کلامی MoCA.
 * دسترسی: بیمار صاحب جلسه، متخصص تعیین‌شده یا مدیر؛ رضایت جلسه باید GRANTED باشد.
 * فایل در Upload (kind=MOCA_AUDIO, scopeId=sessionId) و رکورد در MocaAudioRecording ثبت می‌شود.
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "unauthenticated" }, { status: 401 });

  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_BODY) return NextResponse.json({ ok: false, error: "too-large" }, { status: 413 });

  let form: FormData;
  try {
    // سقف واقعی روی جریان (فاز ۱۳): هدر به‌تنهایی قابل اعتماد نیست.
    const buffered = await readBodyWithLimit(req.body, MAX_BODY);
    form = await new Response(new Uint8Array(buffered)).formData();
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      return NextResponse.json({ ok: false, error: "too-large" }, { status: 413 });
    }
    return NextResponse.json({ ok: false, error: "invalid-form" }, { status: 400 });
  }
  const file = form.get("file");
  const sessionId = String(form.get("sessionId") ?? "");
  const itemKey = String(form.get("itemKey") ?? "");
  const durationMsRaw = Number(form.get("durationMs") ?? NaN);
  if (!(file instanceof File) || !sessionId) {
    return NextResponse.json({ ok: false, error: "missing-fields" }, { status: 400 });
  }
  if (itemKey && !ITEM_KEY.test(itemKey)) {
    return NextResponse.json({ ok: false, error: "invalid-item" }, { status: 400 });
  }
  const durationMs = Number.isInteger(durationMsRaw) && durationMsRaw >= 0 && durationMsRaw <= 30 * 60_000 ? durationMsRaw : null;

  const session = await db.mocaSession.findUnique({
    where: { id: sessionId },
    select: { patientId: true, specialistId: true, consentStatus: true },
  });
  if (!session) return NextResponse.json({ ok: false, error: "not-found" }, { status: 404 });
  if (!canAccessMocaSession(await resolveMocaActor(user), session)) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }
  if (session.consentStatus !== "GRANTED") {
    return NextResponse.json({ ok: false, error: "consent-required" }, { status: 403 });
  }

  const saved = await saveMocaAudio({ ownerId: session.patientId, sessionId, file });
  if ("error" in saved) return NextResponse.json({ ok: false, error: saved.error }, { status: 400 });

  const linkedResponse = itemKey
    ? await db.mocaResponse.findUnique({
        where: { sessionId_itemKey: { sessionId, itemKey } },
        select: { id: true },
      })
    : null;
  const recording = await db.mocaAudioRecording.create({
    data: {
      sessionId,
      responseId: linkedResponse?.id ?? null,
      uploadId: saved.upload.id,
      itemKey: itemKey || null,
      durationMs,
      mime: saved.upload.mime,
      consentVerified: true,
    },
    select: { id: true },
  });
  await audit(user.id, "moca.recording.upload", {
    targetType: "MocaSession",
    targetId: sessionId,
    meta: { itemKey: itemKey || null, uploadId: saved.upload.id, recordingId: recording.id },
  });
  // رونویسی ناهمگن: اگر پاسخ متناظر هست همین حالا صف شود؛ وگرنه هنگام ذخیره‌ی اجرا صف می‌شود (saveMocaExecutionResultsAction).
  if (linkedResponse) enqueueTranscriptionJob(linkedResponse.id);
  return NextResponse.json({ ok: true, recordingId: recording.id, uploadId: saved.upload.id, mime: saved.upload.mime });
}
