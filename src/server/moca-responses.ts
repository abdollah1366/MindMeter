"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { canAccessMocaSession } from "@/lib/moca/access";
import { resolveMocaActor } from "@/lib/moca/access.server";
import { canTransitionMocaSession, type MocaSessionStatus } from "@/lib/moca/state-machine";
import { enqueueTranscriptionJob, recoverStaleTranscriptionJobs } from "@/lib/moca/stt-job.server";

/**
 * ذخیره‌ی نتایج اجرای واقعی روی جلسه (حسابرسی فاز ۶ — مسیر اجرا→ذخیره وجود نداشت).
 * اجرا هرگز نمره نمی‌سازد: score=null می‌ماند تا بازبینی متخصص؛ پاسخ غایب missing=true
 * ثبت می‌شود و هرگز صفر نمی‌شود. نقاشی‌ها در MocaDrawingRecord ذخیره می‌شوند.
 */
type ExecutionResultInput = {
  itemKey?: unknown;
  answered?: unknown;
  verbalRecords?: unknown;
  drawing?: unknown;
  attentionTrace?: unknown;
  pointOrder?: unknown;
  stimulus?: unknown;
  trail?: unknown;
};

function trimmed(form: FormData, key: string, max = 500) {
  return String(form.get(key) ?? "").trim().slice(0, max);
}

function runBack(sessionId: string, params: Record<string, string> = {}): never {
  const query = new URLSearchParams(params).toString();
  redirect(`/speech/moca/run/${sessionId}${query ? `?${query}` : ""}`);
}

function validDrawing(value: unknown): { strokes: unknown[] } | null {
  if (!value || typeof value !== "object") return null;
  const strokes = (value as { strokes?: unknown }).strokes;
  if (!Array.isArray(strokes) || strokes.length > 200) return null;
  for (const stroke of strokes) {
    if (!stroke || typeof stroke !== "object") return null;
    const points = (stroke as { points?: unknown }).points;
    if (!Array.isArray(points) || points.length > 5000) return null;
  }
  return { strokes };
}

export async function saveMocaExecutionResultsAction(form: FormData) {
  const sessionId = trimmed(form, "sessionId", 80);
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/speech/moca/run/${sessionId}`);
  const session = await db.mocaSession.findUnique({
    where: { id: sessionId },
    select: { id: true, patientId: true, specialistId: true, versionId: true, status: true, consentStatus: true },
  });
  if (!session) redirect(`/speech/moca/run/${sessionId}?error=` + encodeURIComponent("جلسه یافت نشد."));
  if (!canAccessMocaSession(await resolveMocaActor(user), session)) {
    runBack(sessionId, { error: "برای ذخیره‌ی نتایج این جلسه دسترسی ندارید." });
  }
  if (session.consentStatus !== "GRANTED") {
    runBack(sessionId, { error: "رضایت جلسه معتبر نیست؛ ذخیره انجام نشد." });
  }
  if (session.status === "FINALIZED" || session.status === "CANCELLED") {
    runBack(sessionId, { error: "این جلسه بسته است و نتیجه‌ی جدید نمی‌پذیرد." });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed(form, "resultsJson", 2_000_000));
  } catch {
    runBack(sessionId, { error: "داده‌ی نتایج معتبر نیست؛ ذخیره انجام نشد." });
  }
  if (!Array.isArray(parsed) || !parsed.length || parsed.length > 60) {
    runBack(sessionId, { error: "داده‌ی نتایج معتبر نیست؛ ذخیره انجام نشد." });
  }
  const results = parsed as ExecutionResultInput[];

  const items = await db.mocaAssessmentItem.findMany({
    where: { versionId: session.versionId },
    select: { id: true, key: true, domain: true },
  });
  const itemByKey = new Map(items.map((item) => [item.key, item]));
  const matched = results.filter(
    (r) => typeof r.itemKey === "string" && itemByKey.has(r.itemKey.slice(0, 80)),
  ).length;
  if (!matched) {
    runBack(sessionId, { error: "هیچ‌یک از نتایج با اقلام این نسخه‌ی محتوا منطبق نیست؛ ذخیره انجام نشد." });
  }

  // تأخیر یادآوری از مُهرهای واقعی رویدادها (فاز ۱۱): آخرین تلاش ثبت فوری تا یادآوری خودانگیخته.
  const recordedAtOf = (rec: unknown): number | null => {
    const ts = (rec as { recordedAt?: unknown })?.recordedAt;
    if (typeof ts !== "string") return null;
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) ? parsed : null;
  };
  let registrationCompletedAt: number | null = null;
  for (const r of results) {
    if (typeof r.itemKey === "string" && r.itemKey.startsWith("registration") && Array.isArray(r.verbalRecords)) {
      for (const rec of r.verbalRecords) {
        const ts = recordedAtOf(rec);
        if (ts !== null) registrationCompletedAt = Math.max(registrationCompletedAt ?? 0, ts);
      }
    }
  }

  const savedItemKeys: string[] = [];
  const savedResponseIds: string[] = [];
  let anyMissing = false;
  await db.$transaction(async (tx) => {
    const current = session.status as MocaSessionStatus;
    if (canTransitionMocaSession(current, "IN_PROGRESS")) {
      await tx.mocaSession.update({ where: { id: sessionId }, data: { status: "IN_PROGRESS" } });
    }
    for (const result of results) {
      const itemKey = typeof result.itemKey === "string" ? result.itemKey.slice(0, 80) : "";
      const item = itemByKey.get(itemKey);
      if (!item) continue;
      const answered = result.answered === true;
      if (!answered) anyMissing = true;
      const drawing = validDrawing(result.drawing);
      const raw = {
        verbalRecords: Array.isArray(result.verbalRecords) ? result.verbalRecords : [],
        attentionTrace: result.attentionTrace ?? null,
        pointOrder: Array.isArray(result.pointOrder) ? result.pointOrder : null,
        trail:
          result.trail && typeof result.trail === "object"
            ? {
                sequence: Array.isArray((result.trail as { sequence?: unknown }).sequence)
                  ? (result.trail as { sequence: string[] }).sequence.slice(0, 20)
                  : [],
                selectionTimesMs: (result.trail as { selectionTimesMs?: unknown }).selectionTimesMs ?? null,
                incorrectConnections: (result.trail as { incorrectConnections?: number }).incorrectConnections ?? 0,
                corrections: (result.trail as { corrections?: number }).corrections ?? 0,
                completionMs: (result.trail as { completionMs?: number }).completionMs ?? null,
                pathLength: (result.trail as { pathLength?: number }).pathLength ?? null,
                pointerTypes: (result.trail as { pointerTypes?: unknown }).pointerTypes ?? [],
                geometryVersion: (result.trail as { geometryVersion?: string }).geometryVersion ?? null,
              }
            : null,
        stimulus:
          result.stimulus && typeof result.stimulus === "object"
            ? {
                assetIds: Array.isArray((result.stimulus as { assetIds?: unknown }).assetIds)
                  ? (result.stimulus as { assetIds: string[] }).assetIds.slice(0, 8)
                  : [],
                presentationMode: String((result.stimulus as { presentationMode?: unknown }).presentationMode ?? "").slice(0, 40) || null,
                stimulusVersion: String((result.stimulus as { stimulusVersion?: unknown }).stimulusVersion ?? "").slice(0, 40) || null,
              }
            : null,
        recallDelayMs: (() => {
          if (!itemKey.startsWith("delayed-recall") || registrationCompletedAt === null || !Array.isArray(result.verbalRecords)) return null;
          const spontaneous = result.verbalRecords.find(
            (rec) => (rec as { cueLevel?: unknown })?.cueLevel === "spontaneous",
          );
          const ts = spontaneous ? recordedAtOf(spontaneous) : null;
          return ts !== null && ts >= registrationCompletedAt ? ts - registrationCompletedAt : null;
        })(),
      };
      const upserted = await tx.mocaResponse.upsert({
        where: { sessionId_itemKey: { sessionId, itemKey } },
        create: {
          sessionId,
          itemId: item.id,
          itemKey,
          domain: item.domain,
          rawResponseJson: JSON.stringify(raw),
          missing: !answered,
          score: null,
        },
        update: {
          itemId: item.id,
          domain: item.domain,
          rawResponseJson: JSON.stringify(raw),
          missing: !answered,
        },
      });
      savedItemKeys.push(itemKey);
      savedResponseIds.push(upserted.id);
      // ضبط‌های آپلودشده هنگام اجرا به پاسخ تازه پیوند می‌خورند تا رونویسی خودکار شود.
      await tx.mocaAudioRecording.updateMany({
        where: { sessionId, itemKey, responseId: null },
        data: { responseId: upserted.id },
      });
      if (drawing && drawing.strokes.length) {
        await tx.mocaDrawingRecord.create({
          data: { sessionId, itemKey, strokesJson: JSON.stringify(drawing.strokes) },
        });
      }
    }
    await tx.mocaSession.update({
      where: { id: sessionId },
      data: {
        status: "COMPLETED",
        completionStatus: anyMissing ? "INCOMPLETE" : "COMPLETE",
        completedAt: new Date(),
      },
    });
    await tx.mocaReviewLog.create({
      data: {
        sessionId,
        actorId: user.id,
        action: "EXECUTION_SAVE",
        fromStatus: session.status,
        toStatus: "COMPLETED",
        note: `items=${savedItemKeys.length}`.slice(0, 200),
      },
    });
  });

  // رونویسی خودکار (فاز ۷): پاسخ‌های دارای ضبط وارد صف STT می‌شوند؛ اجرا منتظر نمی‌ماند.
  // idempotent بودن در خود job (jobKey بر اساس هش صوت) از تکرار جلوگیری می‌کند.
  for (const responseId of savedResponseIds) {
    enqueueTranscriptionJob(responseId);
  }
  void recoverStaleTranscriptionJobs().catch(() => undefined);

  await audit(user.id, "moca.execution.save", {
    targetType: "MocaSession",
    targetId: sessionId,
    meta: { items: savedItemKeys.length, missing: anyMissing },
  });
  revalidatePath(`/speech/moca/run/${sessionId}`);
  revalidatePath(`/speech/moca/review?session=${sessionId}`);
  const isPatientOwner = user.id === session.patientId;
  redirect(
    (isPatientOwner ? "/moca/history" : `/speech/moca/review?session=${sessionId}`) +
      `?ok=${encodeURIComponent("نتایج اجرا ذخیره شد و برای بازبینی متخصص آماده است.")}`,
  );
}
