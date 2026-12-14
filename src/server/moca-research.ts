"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { saveMocaAudio, readUploadFile } from "@/lib/uploads";
import { createMocaSttProviderFromEnv } from "@/lib/moca/stt.server";
import { normalizeTranscription } from "@/lib/moca/stt";
import { detectTranscriptionFlags } from "@/lib/moca/transcription-quality";
import { nextPseudonymCode } from "@/lib/moca/research-analytics";

function trimmed(form: FormData, key: string, max = 500) {
  return String(form.get(key) ?? "").trim().slice(0, max);
}

function back(params: Record<string, string> = {}): never {
  const query = new URLSearchParams(params).toString();
  redirect(query ? `/speech/moca/research?${query}` : "/speech/moca/research");
}

async function requireResearchActor() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/speech/moca/research");
  if (user.role === "ADMIN") return user;
  const profile = await db.clinicianProfile.findUnique({ where: { userId: user.id }, select: { status: true } });
  if (profile?.status !== "APPROVED") redirect("/speech/moca/research?error=" + encodeURIComponent("دسترسی پژوهشی برای متخصص تأییدشده یا مدیر است."));
  return user;
}

function intOrNull(form: FormData, key: string, min: number, max: number): number | null {
  const raw = trimmed(form, key, 12);
  if (!raw) return null;
  const v = Number(raw);
  return Number.isInteger(v) && v >= min && v <= max ? v : null;
}

/** ثبت مطالعه‌ی پژوهشی (پیش‌فرض DRAFT؛ مشارکت تا ACTIVE شدن با اخلاق+پروتکل غیرفعال است). */
export async function createMocaStudyAction(form: FormData) {
  const user = await requireResearchActor();
  const titleFa = trimmed(form, "titleFa", 200);
  if (!titleFa) back({ error: "عنوان مطالعه الزامی است." });
  const targetSampleSize = intOrNull(form, "targetSampleSize", 1, 100000);
  const study = await db.mocaResearchStudy.create({
    data: {
      titleFa,
      principalInvestigatorId: user.id,
      createdById: user.id,
      ethicsRef: trimmed(form, "ethicsRef", 200),
      protocolVersion: trimmed(form, "protocolVersion", 80),
      targetSampleSize,
      inclusionCriteria: trimmed(form, "inclusionCriteria", 2000),
      exclusionCriteria: trimmed(form, "exclusionCriteria", 2000),
      retentionPolicy: trimmed(form, "retentionPolicy", 1000),
      collaboratorsJson: JSON.stringify(trimmed(form, "collaborators", 500).split(",").map((s) => s.trim()).filter(Boolean)),
    },
    select: { id: true },
  });
  await audit(user.id, "moca.study.create", { targetType: "MocaResearchStudy", targetId: study.id, meta: { titleFa } });
  revalidatePath("/speech/moca/research");
  back({ ok: "مطالعه ثبت شد (پیش‌نویس). برای فعال‌سازی، ارجاع اخلاق و نسخه پروتکل لازم است." });
}

/** تغییر وضعیت مطالعه؛ ACTIVE فقط با مرجع اخلاق و نسخه پروتکل ثبت‌شده. */
export async function setMocaStudyStatusAction(form: FormData) {
  const user = await requireResearchActor();
  const studyId = trimmed(form, "studyId", 80);
  const statusRaw = trimmed(form, "status", 20);
  const status = ["ACTIVE", "PAUSED", "COMPLETED", "CLOSED", "DRAFT"].includes(statusRaw) ? statusRaw : "DRAFT";
  const study = await db.mocaResearchStudy.findUnique({ where: { id: studyId }, select: { id: true, ethicsRef: true, protocolVersion: true } });
  if (!study) back({ error: "مطالعه یافت نشد." });
  if (status === "ACTIVE" && (!study.ethicsRef.trim() || !study.protocolVersion.trim())) {
    back({ error: "فعال‌سازی مطالعه بدون ارجاع اخلاق و نسخه پروتکل ممکن نیست؛ مشارکت پژوهشی غیرفعال می‌ماند." });
  }
  await db.mocaResearchStudy.update({ where: { id: studyId }, data: { status } });
  await audit(user.id, "moca.study.status", { targetType: "MocaResearchStudy", targetId: studyId, meta: { status } });
  revalidatePath("/speech/moca/research");
  back({ ok: `وضعیت مطالعه: ${status}` });
}

/** ثبت شرکت‌کننده با شناسه‌ی شبه‌نام متوالی؛ نگاشت هویت (linkedUser) جدا و هرگز در خروجی نیست. */
export async function registerMocaParticipantAction(form: FormData) {
  const user = await requireResearchActor();
  const studyId = trimmed(form, "studyId", 80);
  const study = await db.mocaResearchStudy.findUnique({ where: { id: studyId }, select: { id: true, status: true } });
  if (!study) back({ error: "مطالعه یافت نشد." });
  const linkedUsername = trimmed(form, "linkedUsername", 80);
  let linkedUserId: string | null = null;
  if (linkedUsername) {
    const linked = await db.user.findUnique({ where: { username: linkedUsername }, select: { id: true } });
    if (!linked) back({ error: "کاربر نگاشت هویت یافت نشد." });
    linkedUserId = linked.id;
  }
  const existing = await db.mocaResearchParticipant.findMany({
    where: { studyId },
    select: { pseudonymCode: true },
  });
  const pseudonymCode = nextPseudonymCode(existing.map((p) => p.pseudonymCode));
  const participant = await db.mocaResearchParticipant.create({
    data: {
      studyId,
      pseudonymCode,
      linkedUserId,
      age: intOrNull(form, "age", 0, 120),
      sex: trimmed(form, "sex", 30) || null,
      educationYears: intOrNull(form, "educationYears", 0, 60),
      educationLevel: trimmed(form, "educationLevel", 80) || null,
      primaryLanguage: trimmed(form, "primaryLanguage", 20) || "fa-IR",
      accent: trimmed(form, "accent", 80) || null,
      clinicalHistory: trimmed(form, "clinicalHistory", 1000),
      hearingLimitation: form.get("hearingLimitation") === "on",
      visualLimitation: form.get("visualLimitation") === "on",
      motorLimitation: form.get("motorLimitation") === "on",
      speechLimitation: form.get("speechLimitation") === "on",
      digitalLiteracy: trimmed(form, "digitalLiteracy", 40) || null,
      deviceType: trimmed(form, "deviceType", 40) || null,
    },
    select: { id: true, pseudonymCode: true },
  });
  await audit(user.id, "moca.participant.register", {
    targetType: "MocaResearchParticipant",
    targetId: participant.id,
    meta: { pseudonymCode: participant.pseudonymCode, studyStatus: study.status },
  });
  revalidatePath("/speech/moca/research");
  back({ ok: `شرکت‌کننده با کد ${participant.pseudonymCode} ثبت شد.` });
}

const CONSENT_TYPES = ["RESEARCH", "AUDIO_RECORDING", "DRAWING_DATA", "AI_PROCESSING", "SECONDARY_RESEARCH", "FOLLOWUP"] as const;

/** ثبت رضایت نسخه‌دار جدا برای هر هدف. */
export async function recordMocaConsentAction(form: FormData) {
  const user = await requireResearchActor();
  const participantId = trimmed(form, "participantId", 80);
  const consentTypeRaw = trimmed(form, "consentType", 30);
  if (!(CONSENT_TYPES as readonly string[]).includes(consentTypeRaw)) back({ error: "نوع رضایت نامعتبر است." });
  const version = trimmed(form, "consentVersion", 40) || "1.0";
  const participant = await db.mocaResearchParticipant.findUnique({ where: { id: participantId }, select: { id: true } });
  if (!participant) back({ error: "شرکت‌کننده یافت نشد." });
  await db.mocaResearchConsent.upsert({
    where: { participantId_consentType_version: { participantId, consentType: consentTypeRaw, version } },
    create: { participantId, consentType: consentTypeRaw, version, recordedById: user.id },
    update: { withdrawnAt: null, consentedAt: new Date() },
  });
  await audit(user.id, "moca.consent.record", { targetType: "MocaResearchParticipant", targetId: participantId, meta: { consentType: consentTypeRaw, version } });
  revalidatePath("/speech/moca/research");
  back({ ok: "رضایت ثبت شد." });
}

/** پس‌گرفتن رضایت طبق پروتکل: ثبت‌های موجود حذف نمی‌شوند مگر پروتکل مطالعه صریحاً بگوید. */
export async function withdrawMocaConsentAction(form: FormData) {
  const user = await requireResearchActor();
  const consentId = trimmed(form, "consentId", 80);
  const updated = await db.mocaResearchConsent.updateMany({
    where: { id: consentId, withdrawnAt: null },
    data: { withdrawnAt: new Date() },
  });
  if (!updated.count) back({ error: "رضایت فعال یافت نشد." });
  await audit(user.id, "moca.consent.withdraw", { targetType: "MocaResearchConsent", targetId: consentId, meta: {} });
  revalidatePath("/speech/moca/research");
  back({ ok: "رضایت پس گرفته شد؛ جمع‌آوری جدید برای این هدف متوقف می‌شود." });
}

/** آپلود نمونه‌ی گفتار غیربالینی (فایل خصوصی؛ رضایت صوت باید تأیید شده باشد). */
export async function createMocaSpeechSampleAction(form: FormData) {
  const user = await requireResearchActor();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) back({ error: "فایل صوتی انتخاب نشده است." });
  const category = trimmed(form, "category", 40) || "short-sentence";
  const created = await db.mocaSpeechSample.create({
    data: {
      studyId: trimmed(form, "studyId", 80) || null,
      category,
      promptText: trimmed(form, "promptText", 500),
      ageGroup: trimmed(form, "ageGroup", 40) || null,
      accent: trimmed(form, "accent", 80) || null,
      deviceType: trimmed(form, "deviceType", 40) || null,
      speechRate: trimmed(form, "speechRate", 30) || null,
      datasetSplit: trimmed(form, "datasetSplit", 20) === "heldout" ? "heldout" : "dev",
      consentVerified: form.get("consentVerified") === "on",
      durationMs: intOrNull(form, "durationMs", 0, 3_600_000),
      createdById: user.id,
    },
    select: { id: true },
  });
  const saved = await saveMocaAudio({ ownerId: user.id, sessionId: created.id, file });
  if ("error" in saved) {
    await db.mocaSpeechSample.delete({ where: { id: created.id } });
    back({ error: `فایل صوتی پذیرفته نشد: ${saved.error}` });
  }
  await db.mocaSpeechSample.update({ where: { id: created.id }, data: { uploadId: saved.upload.id } });
  await audit(user.id, "moca.speech.sample.create", { targetType: "MocaSpeechSample", targetId: created.id, meta: { category, uploadId: saved.upload.id } });
  revalidatePath("/speech/moca/research");
  back({ ok: "نمونه‌ی گفتار ثبت شد." });
}

/** ثبت/بازبینی رونویسی انسانی (نسخه‌ی جدید؛ خروجی AI به ارزیاب کور نشان داده نمی‌شود). */
export async function submitHumanTranscriptAction(form: FormData) {
  const user = await requireResearchActor();
  const sampleId = trimmed(form, "sampleId", 80);
  const text = trimmed(form, "text", 5000);
  if (!text) back({ error: "متن رونویسی خالی است." });
  const sample = await db.mocaSpeechSample.findUnique({ where: { id: sampleId }, select: { id: true } });
  if (!sample) back({ error: "نمونه یافت نشد." });
  const latest = await db.mocaHumanTranscript.findFirst({
    where: { sampleId, raterId: user.id },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  const marks = {
    unintelligible: trimmed(form, "markUnintelligible", 500).split(",").map((s) => s.trim()).filter(Boolean),
    pauses: trimmed(form, "markPauses", 500).split(",").map((s) => s.trim()).filter(Boolean),
    repetitions: trimmed(form, "markRepetitions", 500).split(",").map((s) => s.trim()).filter(Boolean),
    uncertain: trimmed(form, "markUncertain", 500).split(",").map((s) => s.trim()).filter(Boolean),
  };
  const row = await db.mocaHumanTranscript.create({
    data: { sampleId, raterId: user.id, version: (latest?.version ?? 0) + 1, text, marksJson: JSON.stringify(marks) },
    select: { id: true, version: true },
  });
  await audit(user.id, "moca.transcript.human.submit", { targetType: "MocaHumanTranscript", targetId: row.id, meta: { sampleId, version: row.version } });
  revalidatePath("/speech/moca/research");
  back({ ok: `رونویسی انسانی نسخه‌ی ${row.version} ثبت شد.` });
}

/** داوری نهایی بین رونویسی‌ها (یک رکورد adjudicated برای تحلیل). */
export async function adjudicateHumanTranscriptAction(form: FormData) {
  const user = await requireResearchActor();
  const transcriptId = trimmed(form, "transcriptId", 80);
  const transcript = await db.mocaHumanTranscript.findUnique({ where: { id: transcriptId }, select: { id: true, sampleId: true } });
  if (!transcript) back({ error: "رونویسی یافت نشد." });
  await db.$transaction([
    db.mocaHumanTranscript.updateMany({ where: { sampleId: transcript.sampleId, isAdjudicated: true }, data: { isAdjudicated: false } }),
    db.mocaHumanTranscript.update({ where: { id: transcriptId }, data: { isAdjudicated: true, adjudicatedById: user.id } }),
  ]);
  await audit(user.id, "moca.transcript.adjudicate", { targetType: "MocaHumanTranscript", targetId: transcriptId, meta: { sampleId: transcript.sampleId } });
  revalidatePath("/speech/moca/research");
  back({ ok: "رونویسی داوری‌شده به‌عنوان مرجع تحلیل ثبت شد." });
}

/** اجرای واقعی STT روی نمونه و ذخیره‌ی خروجی خام+نرمال‌شده+پرچم‌ها (بدون تغییر فایل اصلی). */
export async function runSpeechBenchmarkAction(form: FormData) {
  const user = await requireResearchActor();
  const sampleId = trimmed(form, "sampleId", 80);
  const sample = await db.mocaSpeechSample.findUnique({
    where: { id: sampleId },
    include: { upload: { select: { storedAs: true, mime: true } } },
  });
  if (!sample?.upload) back({ error: "فایل صوتی نمونه یافت نشد." });
  const started = performance.now();
  let result;
  try {
    const buffer = await readUploadFile(sample.upload.storedAs);
    result = await createMocaSttProviderFromEnv().transcribe({
      audio: new Blob([new Uint8Array(buffer)], { type: sample.upload.mime }),
      mimeType: sample.upload.mime,
      language: "fa-IR",
    });
  } catch {
    back({ error: "رونویسی ناموفق بود (سرویس STT در دسترس نیست یا فایل معتبر نیست)؛ نمونه دست‌نخورده ماند." });
  }
  const normalized = normalizeTranscription(result);
  const flags = [
    ...(result.qualityFlags ?? []),
    ...detectTranscriptionFlags({
      text: result.text,
      durationMs: result.durationMs,
      wordConfidences: result.words.map((w) => w.confidence),
      detectedLanguage: result.detectedLanguage,
      vadSpeechMs: result.vad?.speechMs ?? null,
    }),
  ];
  const run = await db.mocaSpeechBenchmarkRun.create({
    data: {
      sampleId,
      modelId: `${result.provider}:${result.model ?? process.env.MOCA_STT_MODEL ?? "whisper"}`,
      paramsJson: JSON.stringify({ language: "fa", task: "transcribe", vad: result.vad ?? null, secondary: result.secondary ?? null }),
      rawTranscript: result.text,
      normalizedTranscript: normalized.normalizedText,
      qualityFlagsJson: JSON.stringify([...new Set(flags)]),
      processingMs: Math.round(performance.now() - started),
      createdById: user.id,
    },
    select: { id: true, modelId: true },
  });
  await audit(user.id, "moca.speech.benchmark.run", { targetType: "MocaSpeechBenchmarkRun", targetId: run.id, meta: { sampleId, modelId: run.modelId } });
  revalidatePath("/speech/moca/research");
  back({ ok: "بنچمارک اجرا و خروجی خام ذخیره شد." });
}

/** ثبت ارزیابی قابلیت استفاده جدا از عملکرد شناختی. */
export async function createUsabilityAssessmentAction(form: FormData) {
  const user = await requireResearchActor();
  const row = await db.mocaUsabilityAssessment.create({
    data: {
      participantId: trimmed(form, "participantId", 80) || null,
      susScore: (() => { const v = Number(trimmed(form, "susScore", 12)); return Number.isFinite(v) && v >= 0 && v <= 100 ? v : null; })(),
      completed: form.get("completed") === "on",
      abandoned: form.get("abandoned") === "on",
      assistanceCount: intOrNull(form, "assistanceCount", 0, 1000) ?? 0,
      micFailures: intOrNull(form, "micFailures", 0, 1000) ?? 0,
      playbackFailures: intOrNull(form, "playbackFailures", 0, 1000) ?? 0,
      drawingProblems: intOrNull(form, "drawingProblems", 0, 1000) ?? 0,
      participantSatisfaction: intOrNull(form, "participantSatisfaction", 1, 5),
      specialistSatisfaction: intOrNull(form, "specialistSatisfaction", 1, 5),
      deviceType: trimmed(form, "deviceType", 40) || null,
      recordedById: user.id,
    },
    select: { id: true },
  });
  await audit(user.id, "moca.usability.assessment", { targetType: "MocaUsabilityAssessment", targetId: row.id, meta: {} });
  revalidatePath("/speech/moca/research");
  back({ ok: "ارزیابی قابلیت استفاده ثبت شد." });
}

/** ثبت/به‌روزرسانی نتیجه‌ی آزمون سازگاری یک ترکیب دستگاه+مرورگر (فقط نتایج واقعی). */
export async function upsertDeviceTestAction(form: FormData) {
  const user = await requireResearchActor();
  const deviceClass = trimmed(form, "deviceClass", 30);
  const browser = trimmed(form, "browser", 20);
  if (!deviceClass || !browser) back({ error: "دستگاه و مرورگر لازم است." });
  const status = (key: string) => {
    const v = trimmed(form, key, 15);
    return v === "PASS" || v === "FAIL" ? v : "NOT_TESTED";
  };
  await db.mocaDeviceTest.upsert({
    where: { deviceClass_browser: { deviceClass, browser } },
    create: {
      deviceClass, browser,
      micStatus: status("micStatus"), playbackStatus: status("playbackStatus"),
      touchStatus: status("touchStatus"), canvasStatus: status("canvasStatus"),
      networkRecoveryStatus: status("networkRecoveryStatus"), rtlStatus: status("rtlStatus"),
      notes: trimmed(form, "notes", 1000), testedById: user.id, testedAt: new Date(),
    },
    update: {
      micStatus: status("micStatus"), playbackStatus: status("playbackStatus"),
      touchStatus: status("touchStatus"), canvasStatus: status("canvasStatus"),
      networkRecoveryStatus: status("networkRecoveryStatus"), rtlStatus: status("rtlStatus"),
      notes: trimmed(form, "notes", 1000), testedById: user.id, testedAt: new Date(),
    },
  });
  await audit(user.id, "moca.device.test", { targetType: "MocaDeviceTest", targetId: `${deviceClass}/${browser}`, meta: {} });
  revalidatePath("/speech/moca/research");
  back({ ok: "نتیجه‌ی آزمون دستگاه ثبت شد." });
}
