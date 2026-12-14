"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { deleteUpload } from "@/lib/uploads";
import { susScore } from "@/lib/moca/validation-stats";
import { findPurgeCandidates, resolveRetentionDays } from "@/lib/moca/retention";

function trimmed(form: FormData, key: string, max = 500) {
  return String(form.get(key) ?? "").trim().slice(0, max);
}

function back(params: Record<string, string> = {}): never {
  const query = new URLSearchParams(params).toString();
  redirect(query ? `/speech/moca/validation?${query}` : "/speech/moca/validation");
}

async function requireValidationActor() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/speech/moca/validation");
  if (user.role === "ADMIN") return user;
  const profile = await db.clinicianProfile.findUnique({ where: { userId: user.id }, select: { status: true } });
  if (profile?.status !== "APPROVED") {
    redirect("/speech/moca/validation?error=" + encodeURIComponent("برای ابزار اعتبارسنجی، متخصص تأییدشده یا مدیر لازم است."));
  }
  return user;
}

function parseTotal(form: FormData, key: string): number | null {
  const raw = trimmed(form, key, 10);
  if (raw === "") return null;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 && value <= 30 ? value : -1;
}

function parseDomainsJson(form: FormData, key: string): string | null {
  const raw = trimmed(form, key, 4000);
  if (!raw) return "{}";
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const clean: Record<string, number> = {};
    for (const [domain, value] of Object.entries(parsed)) {
      if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 30) clean[domain] = value;
    }
    return JSON.stringify(clean);
  } catch {
    return null;
  }
}

/** ثبت رکورد مقایسه‌ی سه شیوه برای یک آزمودنی با کد ناشناس. */
export async function createMocaValidationRecordAction(form: FormData) {
  const user = await requireValidationActor();
  const subjectCode = trimmed(form, "subjectCode", 40);
  if (!/^[A-Za-z0-9-]{2,40}$/.test(subjectCode)) {
    back({ error: "کد آزمودنی باید ۲ تا ۴۰ نویسه (لاتین/عدد/خط تیره) باشد." });
  }
  const paperTotal = parseTotal(form, "paperTotal");
  const digitalTotal = parseTotal(form, "digitalTotal");
  const aiAssistedTotal = parseTotal(form, "aiAssistedTotal");
  if (paperTotal === -1 || digitalTotal === -1 || aiAssistedTotal === -1) {
    back({ error: "نمره‌های کل باید عدد صحیح بین ۰ تا ۳۰ باشند." });
  }
  if (paperTotal === null && digitalTotal === null && aiAssistedTotal === null) {
    back({ error: "دست‌کم یکی از نمره‌های کل را وارد کنید." });
  }
  const timepoint = trimmed(form, "timepoint", 20) === "retest" ? "retest" : "baseline";
  const contentVersion = trimmed(form, "contentVersion", 80) || null;
  const orderRaw = Number(trimmed(form, "assessmentOrder", 6));
  const assessmentOrder = Number.isInteger(orderRaw) && orderRaw >= 1 && orderRaw <= 20 ? orderRaw : null;
  const intervalRaw = Number(trimmed(form, "intervalDays", 8));
  const intervalDays = Number.isInteger(intervalRaw) && intervalRaw >= 0 && intervalRaw <= 3650 ? intervalRaw : null;
  const observationStatusRaw = trimmed(form, "observationStatus", 20);
  const observationStatus =
    observationStatusRaw === "missing" || observationStatusRaw === "excluded" ? observationStatusRaw : "included";
  const paperDomainsJson = parseDomainsJson(form, "paperDomains");
  const digitalDomainsJson = parseDomainsJson(form, "digitalDomains");
  const aiDomainsJson = parseDomainsJson(form, "aiDomains");
  if (paperDomainsJson === null || digitalDomainsJson === null || aiDomainsJson === null) {
    back({ error: "JSON حوزه‌ها نامعتبر است؛ رکورد ثبت نشد." });
  }
  const sequenceRaw = trimmed(form, "sequence", 5);
  const sequence = sequenceRaw === "A" || sequenceRaw === "B" ? sequenceRaw : null;
  const adjudicatedRaw = Number(trimmed(form, "adjudicatedTotal", 8));
  const adjudicatedTotal =
    Number.isInteger(adjudicatedRaw) && adjudicatedRaw >= 0 && adjudicatedRaw <= 30 ? adjudicatedRaw : null;
  const referenceRaw = trimmed(form, "referenceStandard", 10);
  const referenceStandard = referenceRaw === "POS" || referenceRaw === "NEG" ? referenceRaw : null;
  const studyIdRaw = trimmed(form, "studyId", 80) || null;
  const study = studyIdRaw
    ? await db.mocaResearchStudy.findUnique({ where: { id: studyIdRaw }, select: { id: true } })
    : null;
  if (studyIdRaw && !study) back({ error: "مطالعه‌ی انتخاب‌شده یافت نشد." });
  await db.mocaValidationRecord.create({
    data: {
      subjectCode,
      timepoint,
      raterId: user.id,
      paperTotal,
      digitalTotal,
      aiAssistedTotal,
      contentVersion,
      assessmentOrder,
      intervalDays,
      inclusionCriteria: trimmed(form, "inclusionCriteria", 1000),
      exclusionCriteria: trimmed(form, "exclusionCriteria", 1000),
      blinded: form.get("blinded") === "on",
      observationStatus,
      sequence,
      paperForm: trimmed(form, "paperForm", 80) || null,
      digitalForm: trimmed(form, "digitalForm", 80) || null,
      adjudicatedTotal,
      referenceStandard,
      studyId: study?.id ?? null,
      paperDomainsJson: paperDomainsJson as string,
      digitalDomainsJson: digitalDomainsJson as string,
      aiDomainsJson: aiDomainsJson as string,
      notes: trimmed(form, "notes", 1000),
    },
  });
  await audit(user.id, "moca.validation.create", { targetType: "MocaValidationRecord", meta: { subjectCode, timepoint } });
  revalidatePath("/speech/moca/validation");
  back({ ok: "رکورد اعتبارسنجی ثبت شد." });
}

/** پاسخنامه‌ی قابلیت استفاده (SUS). */
export async function createMocaUsabilityAction(form: FormData) {
  const user = await requireValidationActor();
  const answers = Array.from({ length: 10 }, (_, i) => Number(trimmed(form, `sus${i + 1}`, 4)));
  const score = susScore(answers);
  if (score === null) {
    back({ error: "پاسخ‌های SUS باید برای هر ۱۰ سؤال عدد ۱ تا ۵ باشند." });
  }
  const sessionRaw = trimmed(form, "sessionId", 80);
  await db.mocaUsabilityResponse.create({
    data: {
      userId: user.id,
      sessionId: sessionRaw || null,
      answersJson: JSON.stringify(answers),
      susScore: score,
    },
  });
  await audit(user.id, "moca.usability.create", { targetType: "MocaUsabilityResponse", meta: { susScore: score } });
  revalidatePath("/speech/moca/validation");
  back({ ok: `پاسخنامه‌ی قابلیت استفاده ثبت شد (SUS: ${score}).` });
}

/** پاک‌سازی دوره‌ای ضبط‌های منقضی (فقط مدیر) — با سیاست نگه‌داری فاز ۵. */
export async function purgeExpiredMocaRecordingsAction() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/speech/moca/validation");
  if (user.role !== "ADMIN") {
    back({ error: "پاک‌سازی فقط توسط مدیر انجام می‌شود." });
  }
  const retentionDays = resolveRetentionDays();
  const recordings = await db.mocaAudioRecording.findMany({
    where: { uploadId: { not: null } },
    select: { id: true, uploadId: true, sessionId: true },
  });
  const sessionIds = [...new Set(recordings.map((recording) => recording.sessionId))];
  const sessions = await db.mocaSession.findMany({
    where: { id: { in: sessionIds } },
    select: { id: true, completedAt: true, createdAt: true, retentionHold: true },
  });
  const byId = new Map(sessions.map((session) => [session.id, session]));
  const candidates = findPurgeCandidates(recordings, byId, new Date(), retentionDays);

  let purged = 0;
  let failed = 0;
  for (const candidate of candidates) {
    try {
      if (candidate.uploadId) await deleteUpload(candidate.uploadId);
      await db.mocaAudioRecording.delete({ where: { id: candidate.recordingId } });
      purged++;
    } catch {
      failed++;
    }
  }
  await audit(user.id, "moca.retention.purge", { meta: { retentionDays, purged, failed } });
  revalidatePath("/speech/moca/validation");
  back({
    ok: `${purged} ضبط منقضی طبق سیاست نگه‌داری (${retentionDays} روز) حذف شد.${failed ? ` ${failed} مورد خطا داشت و باقی ماند.` : ""}`,
  });
}
