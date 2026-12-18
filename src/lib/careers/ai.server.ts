import "server-only";
import { readUploadFile } from "@/lib/uploads";
import { db } from "@/lib/db";
import {
  analyzeTextLocally,
  buildExternalAnalysisPrompt,
  sanitizeFreeText,
  validateAnalysisOutput,
  type AnalysisOutput,
} from "./analysis";
import { usableOpenScore } from "./safety";
import { findQuestion, allQuestions } from "./validation";
import { loadPublishedVersionById } from "./forms.server";
import { recomputeAssessment } from "./assessments.server";
import type { AiCriterion } from "./types";

export { usableOpenScore };

const AUDIO_CRITERIA: AiCriterion[] = [
  { key: "clarity", label: "وضوح بیان و انتقال پیام", keywords: ["سلام", "معرفی", "تجربه", "توضیح", "روشن"] },
  { key: "relevance", label: "ارتباط پاسخ با معرفی و انگیزه‌ی همکاری", keywords: ["همکاری", "پشتیبانی", "تیم", "علاقه", "تجربه", "یادگیری"] },
  { key: "professionalism", label: "لحن حرفه‌ای و محترمانه", keywords: ["احترام", "مسئولیت", "پیگیری", "دقت", "ممنون"] },
];

export const AUDIO_ANALYSIS_NOTE =
  "تحلیل صوت فقط تکمیلی و بر اساس متن پیاده‌شده است؛ در امتیاز اصلی اثری ندارد و هیچ ویژگی صوتی، جنسیتی، لهجه یا وضعیت روانی ارزیابی نمی‌شود.";

function externalEnabled(): boolean {
  return (
    process.env.CAREERS_AI_PROVIDER === "openai" &&
    process.env.CAREERS_AI_APPROVED === "true" &&
    Boolean(process.env.CAREERS_AI_API_KEY) &&
    Boolean(process.env.CAREERS_AI_BASE_URL)
  );
}

async function analyzeWithProvider(input: {
  text: string;
  criteria: AiCriterion[];
  questionText: string;
}): Promise<{ output: AnalysisOutput; provider: string; model: string | null }> {
  if (!externalEnabled()) {
    // پیش‌فرض: تحلیل‌گر محلی قطعی؛ هیچ داده‌ای به سرویس خارجی ارسال نمی‌شود.
    return { output: analyzeTextLocally({ text: input.text, criteria: input.criteria, questionText: input.questionText }), provider: "local-rubric", model: null };
  }
  const baseUrl = (process.env.CAREERS_AI_BASE_URL ?? "").replace(/\/+$/, "");
  const model = process.env.CAREERS_AI_MODEL ?? "gpt-4o-mini";
  const prompt = buildExternalAnalysisPrompt({ questionText: input.questionText, criteria: input.criteria, answerText: input.text });
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.CAREERS_AI_API_KEY}` },
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`AI provider HTTP ${res.status}`);
  const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new Error("AI provider returned empty content");
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error("AI provider returned non-JSON content");
  }
  const valid = validateAnalysisOutput(parsed, input.criteria);
  if (!valid) throw new Error("AI provider output failed schema validation");
  return { output: valid, provider: "openai-compatible", model };
}

async function processOpenAnalysis(analysisId: string): Promise<void> {
  const analysis = await db.careerAIAnalysis.findUnique({ where: { id: analysisId } });
  if (!analysis) return;
  const app = await db.jobApplication.findUnique({ where: { id: analysis.applicationId }, select: { formVersionId: true, status: true } });
  if (!app) {
    await db.careerAIAnalysis.update({ where: { id: analysisId }, data: { status: "FAILED", errorMessage: "درخواست پیدا نشد.", completedAt: new Date() } });
    return;
  }
  const version = app.formVersionId ? await loadPublishedVersionById(app.formVersionId) : null;
  if (!version) {
    await db.careerAIAnalysis.update({ where: { id: analysisId }, data: { status: "FAILED", errorMessage: "نسخه‌ی فرم پیدا نشد.", completedAt: new Date() } });
    return;
  }
  const question = findQuestion(version.definition, analysis.questionKey);
  const criteria = question?.aiCriteria ?? [];
  if (!question || !criteria.length) {
    await db.careerAIAnalysis.update({ where: { id: analysisId }, data: { status: "FAILED", errorMessage: "معیار تحلیل برای این سؤال تعریف نشده است.", completedAt: new Date() } });
    return;
  }
  const answer = await db.careerAnswer.findUnique({
    where: { applicationId_questionKey: { applicationId: analysis.applicationId, questionKey: analysis.questionKey } },
    select: { valueJson: true },
  });
  let text = "";
  try {
    const parsed: unknown = answer ? JSON.parse(answer.valueJson) : "";
    if (typeof parsed === "string") text = sanitizeFreeText(parsed);
  } catch {
    text = "";
  }
  if (!text) {
    await db.careerAIAnalysis.update({ where: { id: analysisId }, data: { status: "FAILED", errorMessage: "پاسخ متنی برای تحلیل موجود نیست.", completedAt: new Date() } });
    return;
  }

  const { output, provider, model } = await analyzeWithProvider({ text, criteria, questionText: question.text });
  // اعتبارسنجی نهایی پیش از ذخیره
  const validated = validateAnalysisOutput(output, criteria);
  if (!validated) throw new Error("analysis output validation failed");
  await db.careerAIAnalysis.update({
    where: { id: analysisId },
    data: {
      status: "COMPLETED",
      provider,
      model,
      resultJson: JSON.stringify(validated),
      suggestedScore: validated.suggestedScore,
      humanReviewRequired: true,
      errorMessage: null,
      startedAt: new Date(),
      completedAt: new Date(),
    },
  });
}

async function processAudioAnalysis(analysisId: string): Promise<void> {
  const analysis = await db.careerAIAnalysis.findUnique({ where: { id: analysisId } });
  if (!analysis) return;
  const sttUrl = process.env.CAREERS_STT_URL;
  if (!sttUrl) {
    await db.careerAIAnalysis.update({
      where: { id: analysisId },
      data: { status: "FAILED", errorMessage: "سرویس تبدیل گفتار به متن پیکربندی نشده است؛ تحلیل تکمیلی صوت انجام نشد.", completedAt: new Date() },
    });
    return;
  }
  const app = await db.jobApplication.findUnique({ where: { id: analysis.applicationId }, select: { audioUploadId: true } });
  if (!app?.audioUploadId) {
    await db.careerAIAnalysis.update({ where: { id: analysisId }, data: { status: "FAILED", errorMessage: "فایل صوتی پیدا نشد.", completedAt: new Date() } });
    return;
  }
  const upload = await db.upload.findUnique({ where: { id: app.audioUploadId }, select: { storedAs: true, name: true, mime: true } });
  if (!upload) {
    await db.careerAIAnalysis.update({ where: { id: analysisId }, data: { status: "FAILED", errorMessage: "فایل صوتی پیدا نشد.", completedAt: new Date() } });
    return;
  }
  const bytes = await readUploadFile(upload.storedAs);
  const form = new FormData();
  form.append("audio", new Blob([new Uint8Array(bytes)], { type: upload.mime }), upload.name || "answer.webm");
  const res = await fetch(sttUrl, { method: "POST", body: form, signal: AbortSignal.timeout(60_000), cache: "no-store" });
  if (!res.ok) throw new Error(`STT HTTP ${res.status}`);
  const body = (await res.json()) as { text?: unknown };
  const transcript = typeof body.text === "string" ? sanitizeFreeText(body.text) : "";
  if (!transcript) {
    await db.careerAIAnalysis.update({ where: { id: analysisId }, data: { status: "FAILED", errorMessage: "متنی از فایل صوتی استخراج نشد.", completedAt: new Date() } });
    return;
  }
  const { output, provider, model } = await analyzeWithProvider({
    text: transcript,
    criteria: AUDIO_CRITERIA,
    questionText: "معرفی صوتی اختیاری متقاضی (تحلیل تکمیلی محتوا، بدون اثر در امتیاز اصلی)",
  });
  await db.careerAIAnalysis.update({
    where: { id: analysisId },
    data: {
      status: "COMPLETED",
      provider,
      model,
      resultJson: JSON.stringify({ ...output, transcript: transcript.slice(0, 3000), note: AUDIO_ANALYSIS_NOTE }),
      suggestedScore: null, // صوت هرگز امتیاز عددی اصلی نمی‌گیرد
      humanReviewRequired: true,
      errorMessage: null,
      startedAt: new Date(),
      completedAt: new Date(),
    },
  });
}

/** یک تحلیل PENDING را با ثبت وضعیت PROCESSING/FAILED پردازش می‌کند؛ خطا هرگز به بیرون پرتاب نمی‌شود. */
export async function processAnalysis(analysisId: string): Promise<boolean> {
  const claimed = await db.careerAIAnalysis.updateMany({
    where: { id: analysisId, status: "PENDING" },
    data: { status: "PROCESSING", startedAt: new Date(), attempts: { increment: 1 }, errorMessage: null },
  });
  if (claimed.count === 0) return false;
  const row = await db.careerAIAnalysis.findUnique({ where: { id: analysisId }, select: { kind: true } });
  try {
    if (row?.kind === "AUDIO_SUPPLEMENTARY") await processAudioAnalysis(analysisId);
    else await processOpenAnalysis(analysisId);
    return true;
  } catch (error) {
    console.error("careers analysis failed", error instanceof Error ? error.message : error);
    await db.careerAIAnalysis
      .update({
        where: { id: analysisId },
        data: { status: "FAILED", errorMessage: "تحلیل هوشمند در این مرحله انجام نشد؛ پاسخ‌ها حفظ شده و بررسی دستی امکان‌پذیر است.", completedAt: new Date() },
      })
      .catch(() => {});
    return false;
  }
}

/**
 * خط لوله‌ی پس‌زمینه‌ی تحلیل یک درخواست:
 * 1) پردازش تحلیل‌های PENDING، 2) محاسبه‌ی مجدد ارزیابی، 3) تغییر وضعیت از «در انتظار تحلیل» به «تحلیل‌شده».
 * هیچ خطایی نباید ثبت درخواست را ناموفق کند.
 */
export async function runApplicationPipeline(applicationId: string): Promise<void> {
  try {
    const pending = await db.careerAIAnalysis.findMany({
      where: { applicationId, status: "PENDING" },
      orderBy: [{ kind: "asc" }, { requestedAt: "asc" }],
      select: { id: true },
    });
    for (const row of pending) {
      await processAnalysis(row.id);
    }
    await recomputeAssessment(applicationId).catch((error) => console.error("recomputeAssessment failed", error));
    const app = await db.jobApplication.findUnique({ where: { id: applicationId }, select: { status: true, positionId: true } });
    if (app && app.status === "AWAITING_ANALYSIS") {
      const stillPending = await db.careerAIAnalysis.count({ where: { applicationId, status: { in: ["PENDING", "PROCESSING"] } } });
      if (stillPending === 0) {
        await db.jobApplication.update({ where: { id: applicationId }, data: { status: "ANALYZED" } });
        await db.careerStatusHistory.create({
          data: {
            applicationId,
            fromStatus: "AWAITING_ANALYSIS",
            toStatus: "ANALYZED",
            changedByName: "سامانه تحلیل هوشمند",
            note: "تحلیل اولیه‌ی پاسخ‌های تشریحی پایان یافت؛ نتیجه پیشنهادی است و نیازمند بازبینی مدیر است.",
            visibleToApplicant: false,
          },
        });
      }
    }
  } catch (error) {
    console.error("runApplicationPipeline failed", error);
  }
}

/** جزئیات معیارهای تحلیل صوت برای مدیر/تست */
export { AUDIO_CRITERIA };

/** بازگرداندن تحلیل ناموفق به صف و اجرای مجدد (برای اکشن مدیر) */
export async function retryAnalysis(applicationId: string, analysisId?: string): Promise<number> {
  const where = analysisId ? { id: analysisId, applicationId } : { applicationId };
  const failed = await db.careerAIAnalysis.findMany({ where: { ...where, status: { in: ["FAILED", "NEEDS_REVIEW"] } }, select: { id: true } });
  for (const row of failed) {
    await db.careerAIAnalysis.update({ where: { id: row.id }, data: { status: "PENDING", errorMessage: null } });
  }
  // اگر تحلیل جدیدی لازم است (مثلاً درخواست قدیمی بدون ردیف تحلیل) بساز
  await ensureAnalysesExist(applicationId);
  await runApplicationPipeline(applicationId);
  return failed.length;
}

/** اطمینان از وجود ردیف تحلیل برای همه‌ی سؤالات تشریحی دارای aiAnalysis در نسخه‌ی فرم درخواست */
export async function ensureAnalysesExist(applicationId: string): Promise<number> {
  const app = await db.jobApplication.findUnique({ where: { id: applicationId }, select: { formVersionId: true } });
  if (!app?.formVersionId) return 0;
  const version = await loadPublishedVersionById(app.formVersionId);
  if (!version) return 0;
  let created = 0;
  for (const q of allQuestions(version.definition)) {
    if (!q.aiAnalysis || !["TEXT", "TEXTAREA"].includes(q.type)) continue;
    const exists = await db.careerAIAnalysis.findUnique({
      where: { applicationId_questionKey_kind: { applicationId, questionKey: q.key, kind: "OPEN_ANSWER" } },
      select: { id: true },
    });
    if (exists) continue;
    await db.careerAIAnalysis
      .create({
        data: {
          applicationId,
          questionKey: q.key,
          kind: "OPEN_ANSWER",
          status: "PENDING",
          criteriaJson: JSON.stringify(q.aiCriteria ?? []),
        },
      })
      .then(() => {
        created++;
      })
      .catch(() => {});
  }
  return created;
}
