"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { canReviewMocaSession } from "@/lib/moca/access";
import { validateMocaDrawingCapture, type MocaStroke } from "@/lib/moca/drawing";
import { computeMocaResult, validateMocaScoringConfig, DEFAULT_MOCHA_SCORING_CONFIG } from "@/lib/moca/scoring";
import { assertMocaTransition } from "@/lib/moca/state-machine";
import { evaluateItem, aggregateApprovedScores } from "@/lib/moca/ai/pipeline";
import { toAiEvaluationJson, AI_MODEL_VERSION, type AiEvaluationResult } from "@/lib/moca/ai/types";
import { DEMO_MOKA_RUBRIC } from "@/lib/moca/ai/rubric";
import type { MocaCueLevel } from "@/lib/moca/verbal-tasks";

function trimmed(form: FormData, key: string, max = 500) {
  return String(form.get(key) ?? "").trim().slice(0, max);
}

function back(sessionId: string, params: Record<string, string> = {}): never {
  const query = new URLSearchParams({ session: sessionId, ...params }).toString();
  redirect(`/speech/moca/review?${query}`);
}

function parseJsonObject(value: string | null | undefined): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function loadSessionForReview(sessionId: string) {
  const session = await db.mocaSession.findUnique({
    where: { id: sessionId },
    include: { version: { select: { id: true, contentVersion: true, scoringJson: true } } },
  });
  return session;
}

async function requireReviewer(session: NonNullable<Awaited<ReturnType<typeof loadSessionForReview>>>) {
  const user = await requireUser("/speech/moca/review");
  const allowed = canReviewMocaSession({ userId: user.id, role: user.role }, session);
  if (!allowed) {
    back(session.id, { error: "برای بازبینی این جلسه دسترسی متخصص لازم است." });
  }
  return user;
}

/** اجرای خط لوله‌ی AI روی یک پاسخ و ذخیره‌ی پیشنهاد (بدون اثر خودکار بر نمره). */
export async function evaluateMocaResponseAction(form: FormData) {
  const sessionId = trimmed(form, "sessionId", 80);
  const itemKey = trimmed(form, "itemKey", 80);
  const session = await loadSessionForReview(sessionId);
  if (!session) redirect("/speech/moca/review?error=" + encodeURIComponent("جلسه‌ی MoCA یافت نشد."));
  await requireReviewer(session);

  const item = await db.mocaAssessmentItem.findFirst({
    where: { versionId: session.versionId, key: itemKey },
  });
  if (!item) back(sessionId, { error: "قلم در نسخه‌ی این جلسه یافت نشد." });

  const response = await db.mocaResponse.findUnique({
    where: { sessionId_itemKey: { sessionId, itemKey } },
  });
  const raw = parseJsonObject(response?.rawResponseJson);
  const transcriptOriginal = typeof raw.transcriptOriginal === "string" ? raw.transcriptOriginal : null;
  const transcriptNormalized = typeof raw.transcriptNormalized === "string" ? raw.transcriptNormalized : null;

  const drawingRecord = item.kind === "drawing"
    ? await db.mocaDrawingRecord.findFirst({
        where: { sessionId, itemKey },
        orderBy: { createdAt: "desc" },
      })
    : null;
  let drawingStrokes: MocaStroke[] | null = null;
  if (drawingRecord) {
    let parsedStrokes: unknown = [];
    try {
      const parsed = JSON.parse(drawingRecord.strokesJson) as unknown;
      parsedStrokes = Array.isArray(parsed) ? parsed : ((parsed as { strokes?: unknown })?.strokes ?? []);
    } catch {
      parsedStrokes = [];
    }
    const validated = validateMocaDrawingCapture({
      strokes: parsedStrokes,
      widthPx: 1000,
      heightPx: 1000,
      durationMs: 0,
    });
    if (validated.ok) drawingStrokes = validated.value.strokes;
  }

  const recording = await db.mocaAudioRecording.findFirst({
    where: { sessionId, itemKey },
    orderBy: { createdAt: "desc" },
    select: { durationMs: true },
  });

  const cueLevel: MocaCueLevel | null =
    response?.cueLevel === "spontaneous" || response?.cueLevel === "category" || response?.cueLevel === "multiple-choice"
      ? response.cueLevel
      : null;

  const result: AiEvaluationResult = evaluateItem(
    {
      itemKey,
      domain: item.domain as AiEvaluationResult["domain"],
      maximumScore: item.maxScore,
      missing: !response || response.missing,
      drawingStrokes,
      transcriptOriginal,
      transcriptNormalized,
      audioDurationMs: recording?.durationMs ?? null,
      cueLevel,
      evaluatedAt: new Date(),
    },
    DEMO_MOKA_RUBRIC,
  );

  const evaluation = await db.mocaAiEvaluation.create({
    data: {
      sessionId,
      responseId: response?.id ?? null,
      domain: item.domain,
      suggestedScore: result.suggestedScore,
      confidence: result.confidence,
      provider: "rule-engine",
      model: AI_MODEL_VERSION,
      status: "PENDING",
      rationaleJson: JSON.stringify({ json: toAiEvaluationJson(result), result }),
    },
    select: { id: true },
  });

  const user = await requireUser("/speech/moca/review");
  await audit(user.id, "moca.ai.evaluate", {
    targetType: "MocaSession",
    targetId: sessionId,
    meta: { itemKey, evaluationId: evaluation.id, suggestedScore: result.suggestedScore, confidence: result.confidence },
  });
  revalidatePath("/speech/moca/review");
  back(sessionId, {
    ok: result.suggestedScore === null
      ? `ارزیابی قلم ${itemKey} انجام شد؛ پیشنهاد نمره‌ای صادر نشد و بازبینی متخصص لازم است.`
      : `پیشنهاد AI برای قلم ${itemKey} ثبت شد و در انتظار بازبینی متخصص است.`,
  });
}

/**
 * بازبینی متخصص: تأیید/اصلاح/رد پیشنهاد AI.
 * هر تغییر نمره در AuditLog و MocaReviewLog با مقدار قبلی ثبت می‌شود.
 */
export async function reviewMocaAiEvaluationAction(form: FormData) {
  const evaluationId = trimmed(form, "evaluationId", 80);
  const decision = trimmed(form, "decision", 20);
  const note = trimmed(form, "note", 1000);
  const scoreRaw = trimmed(form, "specialistScore", 20);

  const evaluation = await db.mocaAiEvaluation.findUnique({
    where: { id: evaluationId },
    include: { session: { select: { id: true, patientId: true, specialistId: true, status: true } } },
  });
  if (!evaluation) redirect("/speech/moca/review?error=" + encodeURIComponent("ارزیابی یافت نشد."));
  const session = await loadSessionForReview(evaluation.sessionId);
  if (!session) back(evaluation.sessionId, { error: "جلسه‌ی ارزیابی یافت نشد." });
  const user = await requireReviewer(session);

  if (evaluation.status !== "PENDING") {
    back(evaluation.sessionId, { error: "این ارزیابی قبلاً بازبینی شده است." });
  }

  const rationale = parseJsonObject(evaluation.rationaleJson);
  const result = (rationale.result && typeof rationale.result === "object" ? rationale.result : {}) as { maximumScore?: number; itemId?: string };
  const maximumScore = typeof result.maximumScore === "number" ? result.maximumScore : null;

  let finalScore: number | null = null;
  let status: string;
  if (decision === "approve") {
    const provided = scoreRaw === "" ? null : Number(scoreRaw);
    finalScore = provided !== null && Number.isFinite(provided) ? provided : evaluation.suggestedScore;
    if (finalScore === null) {
      back(evaluation.sessionId, { error: "برای تأیید، نمره‌ی متخصص را وارد کنید؛ پیشنهاد AI وجود ندارد." });
    }
    if (!Number.isInteger(finalScore) || finalScore < 0 || (maximumScore !== null && finalScore > maximumScore)) {
      back(evaluation.sessionId, { error: "نمره‌ی متخصص باید عدد صحیح در بازه‌ی مجاز قلم باشد." });
    }
    status = "APPROVED";
  } else if (decision === "reject") {
    status = "REJECTED";
  } else {
    back(evaluation.sessionId, { error: "تصمیم بازبینی نامعتبر است." });
  }

  const previousSuggested = evaluation.suggestedScore;
  await db.$transaction([
    db.mocaAiEvaluation.update({
      where: { id: evaluationId },
      data: { status, specialistScore: finalScore, reviewedById: user.id, reviewedAt: new Date() },
    }),
    db.mocaReviewLog.create({
      data: {
        sessionId: evaluation.sessionId,
        actorId: user.id,
        action: "AI_SCORE_REVIEW",
        fromStatus: session.status,
        toStatus: session.status,
        note: `item=${result.itemId ?? ""} decision=${decision} suggested=${previousSuggested ?? "null"} specialist=${finalScore ?? "null"}${note ? ` note=${note}` : ""}`.slice(0, 900),
      },
    }),
  ]);
  await audit(user.id, "moca.ai.review", {
    targetType: "MocaAiEvaluation",
    targetId: evaluationId,
    meta: { sessionId: evaluation.sessionId, itemId: result.itemId ?? null, decision, previousSuggestedScore: previousSuggested, specialistScore: finalScore, note: note || null },
  });
  revalidatePath("/speech/moca/review");
  back(evaluation.sessionId, { ok: "بازبینی ثبت شد." });
}

/**
 * نهایی‌سازی: فقط با نمرات تأییدشده‌ی متخصص (یا نمره‌ی ثبت‌شده‌ی پاسخ)،
 * از مسیر موتور استاندارد فاز ۱. بدون تأیید متخصص هیچ نتیجه‌ای نهایی نمی‌شود.
 */
export async function finalizeMocaResultAction(form: FormData) {
  const sessionId = trimmed(form, "sessionId", 80);
  const session = await loadSessionForReview(sessionId);
  if (!session) redirect("/speech/moca/review?error=" + encodeURIComponent("جلسه‌ی MoCA یافت نشد."));
  const user = await requireReviewer(session);

  let scoringConfig = DEFAULT_MOCHA_SCORING_CONFIG;
  const parsedScoring = parseJsonObject(session.version.scoringJson);
  const parsedCheck = validateMocaScoringConfig(parsedScoring as never);
  if (parsedCheck.ok) scoringConfig = parsedCheck.value;

  const [items, responses, evaluations] = await Promise.all([
    db.mocaAssessmentItem.findMany({
      where: { versionId: session.versionId, maxScore: { gt: 0 } },
      orderBy: { order: "asc" },
      select: { key: true, domain: true, maxScore: true },
    }),
    db.mocaResponse.findMany({ where: { sessionId }, select: { id: true, itemKey: true, score: true, missing: true } }),
    db.mocaAiEvaluation.findMany({
      where: { sessionId, status: "APPROVED" },
      orderBy: { reviewedAt: "desc" },
      select: { responseId: true, specialistScore: true, rationaleJson: true },
    }),
  ]);

  const responseByItem = new Map(responses.map((response) => [response.itemKey, response]));
  const approvedByItem = new Map<string, number>();
  for (const evaluation of evaluations) {
    if (evaluation.specialistScore === null) continue;
    const response = evaluation.responseId ? responses.find((candidate) => candidate.id === evaluation.responseId) : undefined;
    const itemKey = response?.itemKey ?? (parseJsonObject(evaluation.rationaleJson).result as { itemId?: string } | undefined)?.itemId;
    if (itemKey && !approvedByItem.has(itemKey)) approvedByItem.set(itemKey, evaluation.specialistScore);
  }

  const aggregated = aggregateApprovedScores(
    items.map((item) => ({
      itemKey: item.key,
      domain: item.domain as AiEvaluationResult["domain"],
      maxScore: item.maxScore,
      score: approvedByItem.get(item.key) ?? responseByItem.get(item.key)?.score ?? null,
    })),
  );

  const computed = computeMocaResult({
    domains: Object.fromEntries(
      Object.entries(aggregated.domains).map(([domain, value]) => [domain, { score: value.score, missingCount: value.missingCount }]),
    ) as never,
    educationYears: session.educationYears,
    config: scoringConfig,
  });
  if (!computed.ok) {
    back(sessionId, { error: `محاسبه‌ی نهایی ممکن نیست: ${computed.errors.join(" ")}` });
  }
  if (computed.value.rawTotalScore === null) {
    back(sessionId, {
      error: `نتیجه ناقص است؛ قلم‌های بدون نمره‌ی تأییدشده: ${aggregated.missingItems.join("، ") || "—"}`,
    });
  }

  try {
    assertMocaTransition(session.status as never, "FINALIZED");
  } catch {
    back(sessionId, { error: `وضعیت فعلی جلسه (${session.status}) اجازه‌ی نهایی‌سازی نمی‌دهد؛ ابتدا باید در انتظار بازبینی متخصص باشد.` });
  }

  const existingFinal = await db.mocaFinalResult.findUnique({ where: { sessionId }, select: { id: true } });
  if (existingFinal) back(sessionId, { error: "برای این جلسه قبلاً نتیجه‌ی نهایی ثبت شده است." });

  await db.$transaction(async (tx) => {
    for (const domain of computed.value.domains) {
      await tx.mocaDomainScore.upsert({
        where: { sessionId_domain: { sessionId, domain: domain.domain } },
        update: { score: domain.score, maxScore: domain.maxScore, missingCount: domain.missingCount, cueAssistedCount: domain.cueAssistedCount },
        create: { sessionId, domain: domain.domain, score: domain.score, maxScore: domain.maxScore, missingCount: domain.missingCount, cueAssistedCount: domain.cueAssistedCount },
      });
    }
    await tx.mocaFinalResult.create({
      data: {
        sessionId,
        rawTotalScore: computed.value.rawTotalScore as number,
        educationAdjustment: computed.value.educationAdjustment,
        adjustedTotalScore: computed.value.adjustedTotalScore as number,
        scoringVersion: scoringConfig.version,
        contentVersion: session.version.contentVersion,
        finalizedById: user.id,
        finalizedAt: new Date(),
      },
    });
    await tx.mocaSession.update({
      where: { id: sessionId },
      data: {
        status: "FINALIZED",
        rawTotalScore: computed.value.rawTotalScore,
        educationAdjustment: computed.value.educationAdjustment,
        adjustedTotalScore: computed.value.adjustedTotalScore,
        completionStatus: computed.value.completionStatus,
        completedAt: session.completedAt ?? new Date(),
      },
    });
    await tx.mocaReviewLog.create({
      data: {
        sessionId,
        actorId: user.id,
        action: "FINALIZE",
        fromStatus: session.status,
        toStatus: "FINALIZED",
        note: `raw=${computed.value.rawTotalScore} adjustment=${computed.value.educationAdjustment} adjusted=${computed.value.adjustedTotalScore}`,
      },
    });
  });

  await audit(user.id, "moca.result.finalize", {
    targetType: "MocaSession",
    targetId: sessionId,
    meta: {
      rawTotalScore: computed.value.rawTotalScore,
      educationAdjustment: computed.value.educationAdjustment,
      adjustedTotalScore: computed.value.adjustedTotalScore,
    },
  });
  revalidatePath("/speech/moca/review");
  back(sessionId, { ok: "نتیجه‌ی نهایی با تأیید متخصص ثبت شد." });
}
