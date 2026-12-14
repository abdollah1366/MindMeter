"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { canReviewMocaSession } from "@/lib/moca/access";
import { resolveMocaActor } from "@/lib/moca/access.server";
import { validateMocaDrawingCapture, type MocaStroke } from "@/lib/moca/drawing";
import { validateMocaScoringConfig, DEFAULT_MOCHA_SCORING_CONFIG } from "@/lib/moca/scoring";
import { resolveMocaFeatureFlags } from "@/lib/moca/feature-flags";
import { parseCvClockStrokesResponse } from "@/lib/moca/multimedia";
import { assertMocaTransition } from "@/lib/moca/state-machine";
import { evaluateItem } from "@/lib/moca/ai/pipeline";
import { buildStandardScoringResult } from "@/lib/moca/ai/standard-scoring";
import { validateAiEvaluationResult, validateReviewDecision } from "@/lib/moca/ai/clinical-review";
import { toAiEvaluationJson, AI_MODEL_VERSION, type AiEvaluationInput, type AiEvaluationResult } from "@/lib/moca/ai/types";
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
  const allowed = canReviewMocaSession(await resolveMocaActor(user), session);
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
  if (!resolveMocaFeatureFlags().aiScoringEnabled) {
    back(sessionId, { error: "امتیازدهی AI در این محیط غیرفعال است (MOCA_AI_SCORING_ENABLED)." });
  }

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
    let parsedStrokes: unknown;
    try {
      const parsed = JSON.parse(drawingRecord.strokesJson) as unknown;
      parsedStrokes = Array.isArray(parsed) ? parsed : ((parsed as { strokes?: unknown })?.strokes ?? []);
    } catch {
      back(sessionId, { error: "رکورد نقاشی این قلم خراب است؛ ارزیابی انجام نشد و پاسخ خالی فرض نشد." });
    }
    const strokesArray = Array.isArray(parsedStrokes) ? parsedStrokes : [];
    // ابعاد و مدت واقعی از خودِ نقاط (نه مقادیر ساختگی ثابت).
    let maxX = 0;
    let maxY = 0;
    let maxT = 0;
    for (const stroke of strokesArray) {
      const points = (stroke as { points?: { x?: number; y?: number; t?: number }[] })?.points ?? [];
      for (const point of points) {
        if (typeof point.x === "number") maxX = Math.max(maxX, point.x);
        if (typeof point.y === "number") maxY = Math.max(maxY, point.y);
        if (typeof point.t === "number") maxT = Math.max(maxT, point.t);
      }
    }
    const validated = validateMocaDrawingCapture({
      strokes: parsedStrokes,
      widthPx: Math.max(1, Math.ceil(maxX * 1000)),
      heightPx: Math.max(1, Math.ceil(maxY * 1000)),
      durationMs: Math.round(maxT),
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

  const pointTaps = Array.isArray(raw.pointTaps) ? (raw.pointTaps as AiEvaluationInput["pointTaps"]) : null;
  const attentionTrace = (raw.attentionTrace && typeof raw.attentionTrace === "object" ? raw.attentionTrace : null) as AiEvaluationInput["attentionTrace"];
  const trialTranscripts = Array.isArray(raw.trialTranscripts)
    ? (raw.trialTranscripts as string[]).filter((entry): entry is string => typeof entry === "string")
    : null;

  const startedAt = performance.now();
  let result: AiEvaluationResult;
  try {
    result = evaluateItem(
    {
      itemKey,
      domain: item.domain as AiEvaluationResult["domain"],
      maximumScore: item.maxScore,
      sessionId,
      missing: !response || response.missing,
      drawingStrokes,
      transcriptOriginal,
      transcriptNormalized,
      audioDurationMs: recording?.durationMs ?? null,
      cueLevel,
      evaluatedAt: new Date(),
      pointTaps,
      attentionTrace,
      trialTranscripts,
    },
      DEMO_MOKA_RUBRIC,
    );
  } catch {
    back(sessionId, { error: "خطای داخلی در تحلیل این قلم رخ داد؛ ارزیابی ذخیره نشد." });
  }
  result.processingDurationMs = Math.round(performance.now() - startedAt);
  const validationErrors = validateAiEvaluationResult(result);
  if (validationErrors.length) {
    back(sessionId, { error: `خروجی ارزیابی نامعتبر است و ذخیره نشد: ${validationErrors.join(" ")}` });
  }

  // گذار وضعیت جلسه: COMPLETED → AI_PROCESSING (حسابرسی فاز ۶: قبلاً هیچ کدی جلسه را
  // به PENDING_SPECIALIST_REVIEW نمی‌برد و نهایی‌سازی دست‌نیافتنی بود).
  if (session.status === "COMPLETED") {
    await db.mocaSession.update({ where: { id: sessionId }, data: { status: "AI_PROCESSING" } });
  }

  // تقویت اختیاری CV پایتون برای ساعت (فاز ۷): فقط اگر endpoint تنظیم شده باشد.
  // نتیجه فقط به‌عنوان شاهد ذخیره می‌شود؛ مسیر TS همچنان مرجع است و خطای CV
  // ارزیابی را نامعتبر نمی‌کند (نقاشی نامطمئن هرگز «غلط شناختی» نمی‌شود).
  let cvService: unknown = null;
  const cvEndpoint = process.env.MOCA_CV_ENDPOINT?.trim();
  if (cvEndpoint && itemKey === "clock-drawing" && drawingStrokes?.length) {
    try {
      const cvToken = process.env.MOCA_SERVICE_TOKEN?.trim();
      const cvRes = await fetch(`${cvEndpoint.replace(/\/$/, "")}/analyze/clock-strokes`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(cvToken ? { "x-moca-service-token": cvToken } : {}),
        },
        body: JSON.stringify({ strokes: drawingStrokes }),
        signal: AbortSignal.timeout(10_000),
      });
      const payload: unknown = await cvRes.json().catch(() => null);
      const parsedCv = parseCvClockStrokesResponse(payload);
      cvService = parsedCv.ok ? { circle: parsedCv.circle } : { error: parsedCv.error };
    } catch {
      cvService = { error: "cv-service-unreachable" };
    }
  }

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
      rationaleJson: JSON.stringify({ json: toAiEvaluationJson(result), result, cvService }),
    },
    select: { id: true },
  });

  if (session.status === "COMPLETED") {
    await db.mocaSession.update({ where: { id: sessionId }, data: { status: "PENDING_SPECIALIST_REVIEW" } });
    await db.mocaReviewLog.create({
      data: {
        sessionId,
        actorId: (await requireUser("/speech/moca/review")).id,
        action: "AI_PROCESSING_DONE",
        fromStatus: "AI_PROCESSING",
        toStatus: "PENDING_SPECIALIST_REVIEW",
        note: `firstItem=${itemKey}`.slice(0, 200),
      },
    });
  }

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

  if (maximumScore === null) {
    back(evaluation.sessionId, { error: "سقف نمره‌ی این قلم مشخص نیست و بازبینی ممکن نیست." });
  }
  const decisionTyped = decision === "approve" || decision === "reject" || decision === "unresolved" ? decision : null;
  if (!decisionTyped) {
    back(evaluation.sessionId, { error: "تصمیم بازبینی نامعتبر است." });
  }
  const provided = scoreRaw === "" ? null : Number(scoreRaw);
  const validated = validateReviewDecision({
    decision: decisionTyped,
    suggestedScore: evaluation.suggestedScore,
    specialistScore: provided !== null && Number.isFinite(provided) ? provided : null,
    maximumScore: maximumScore as number,
    note,
  });
  if (!validated.ok) {
    back(evaluation.sessionId, { error: validated.errors.join(" ") });
  }
  const finalScore = validated.finalScore;
  const status = validated.status;
  const deviation = form.get("deviation") === "on";
  const deviationText = deviation
    ?`protocol deviation on ${result.itemId ?? ""}: ${note || "flagged by specialist during AI review"}`.slice(0, 500)
    : null;

  const previousSuggested = evaluation.suggestedScore;
  const ops: unknown[] = [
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
        note: `item=${result.itemId ?? ""} decision=${decision} suggested=${previousSuggested ?? "null"} specialist=${finalScore ?? "null"}${note ? ` note=${note}` : ""}${deviationText ? ` deviation=${deviationText}` : ""}`.slice(0, 900),
      },
    }),
  ];
  if (deviationText) {
    let preserved: string | null = null;
    try {
      const parsed = JSON.parse(session.protocolDeviationsJson ?? "[]") as unknown;
      if (Array.isArray(parsed)) preserved = JSON.stringify([...parsed.filter((e): e is string => typeof e === "string"), deviationText]);
    } catch {
      preserved = null;
    }
    // JSON خراب قبلی را با فهرست جدید بازنویسی نکن: رشته‌ی خام قبلی + ورودی جدید حفظ می‌شود (حسابرسی فاز ۶).
    ops.push(
      db.mocaSession.update({
        where: { id: evaluation.sessionId },
        data: {
          protocolDeviationsJson: preserved ?? `${session.protocolDeviationsJson ?? ""}\n${deviationText}`.slice(0, 4000),
        },
      }),
    );
  }
  await db.$transaction(ops as never);
  await audit(user.id, "moca.ai.review", {
    targetType: "MocaAiEvaluation",
    targetId: evaluationId,
    meta: { sessionId: evaluation.sessionId, itemId: result.itemId ?? null, decision, previousSuggestedScore: previousSuggested, specialistScore: finalScore, deviation: deviationText, note: note || null },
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

  const [items, responses, evaluationsApproved, evaluationsLatest] = await Promise.all([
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
    db.mocaAiEvaluation.findMany({
      where: { sessionId },
      orderBy: { createdAt: "desc" },
      select: { responseId: true, suggestedScore: true, rationaleJson: true },
    }),
  ]);

  const responseByItem = new Map(responses.map((response) => [response.itemKey, response]));
  const itemKeyOf = (evaluation: { responseId: string | null; rationaleJson: string }) => {
    const response = evaluation.responseId ? responses.find((candidate) => candidate.id === evaluation.responseId) : undefined;
    return response?.itemKey ?? (parseJsonObject(evaluation.rationaleJson).result as { itemId?: string } | undefined)?.itemId;
  };
  const approvedByItem = new Map<string, number>();
  for (const evaluation of evaluationsApproved) {
    if (evaluation.specialistScore === null) continue;
    const itemKey = itemKeyOf(evaluation);
    if (itemKey && !approvedByItem.has(itemKey)) approvedByItem.set(itemKey, evaluation.specialistScore);
  }
  const suggestedByItem = new Map<string, number>();
  for (const evaluation of evaluationsLatest) {
    if (evaluation.suggestedScore === null) continue;
    const itemKey = itemKeyOf(evaluation);
    if (itemKey && !suggestedByItem.has(itemKey)) suggestedByItem.set(itemKey, evaluation.suggestedScore);
  }

  const standard = buildStandardScoringResult({
    items: items.map((item) => ({
      itemKey: item.key,
      domain: item.domain as AiEvaluationResult["domain"],
      maxScore: item.maxScore,
      score: approvedByItem.get(item.key) ?? responseByItem.get(item.key)?.score ?? null,
      aiSuggestedScore: suggestedByItem.get(item.key) ?? null,
    })),
    educationYears: session.educationYears,
    config: scoringConfig,
  });
  if ("errors" in standard) {
    back(sessionId, { error: `محاسبه‌ی نهایی ممکن نیست: ${standard.errors.join(" ")}` });
  }
  const computed = { value: standard };
  if (computed.value.rawTotalScore === null) {
    back(sessionId, {
      error: `نتیجه ناقص است؛ قلم‌های بدون نمره‌ی تأییدشده: ${standard.unresolvedItems.join("، ") || "—"}`,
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
        aiSuggestedTotal: standard.aiSuggestedTotal,
        specialistApprovedTotal: standard.specialistApprovedTotal,
        scoringStatus: standard.scoringStatus,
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
        completionStatus: "COMPLETE",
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
      aiSuggestedTotal: standard.aiSuggestedTotal,
      specialistApprovedTotal: standard.specialistApprovedTotal,
      scoringStatus: standard.scoringStatus,
    },
  });
  revalidatePath("/speech/moca/review");
  back(sessionId, { ok: "نتیجه‌ی نهایی با تأیید متخصص ثبت شد." });
}

/** اصلاح رونویسی توسط متخصص: متن اصلی حفظ و نسخه‌ی اصلاح‌شده کنار آن ثبت می‌شود. */
export async function correctMocaTranscriptAction(form: FormData) {
  const responseId = trimmed(form, "responseId", 80);
  const correctedText = trimmed(form, "correctedText", 4000);
  const response = await db.mocaResponse.findUnique({
    where: { id: responseId },
    include: { session: { select: { id: true, patientId: true, specialistId: true } } },
  });
  if (!response) redirect("/speech/moca/review?error=" + encodeURIComponent("پاسخ یافت نشد."));
  const session = await loadSessionForReview(response.sessionId);
  if (!session) back(response.sessionId, { error: "جلسه یافت نشد." });
  const user = await requireReviewer(session);
  if (!correctedText) back(response.sessionId, { error: "متن اصلاح‌شده خالی است." });

  const raw = parseJsonObject(response.rawResponseJson);
  await db.mocaResponse.update({
    where: { id: responseId },
    data: {
      rawResponseJson: JSON.stringify({
        ...raw,
        specialistTranscript: correctedText,
        transcriptCorrectedBy: user.id,
        transcriptCorrectedAt: new Date().toISOString(),
      }),
    },
  });
  await db.mocaReviewLog.create({
    data: {
      sessionId: response.sessionId,
      actorId: user.id,
      action: "TRANSCRIPT_CORRECT",
      fromStatus: session.status,
      toStatus: session.status,
      note: `item=${response.itemKey}`.slice(0, 200),
    },
  });
  await audit(user.id, "moca.transcript.correct", {
    targetType: "MocaResponse",
    targetId: responseId,
    meta: { sessionId: response.sessionId, itemKey: response.itemKey },
  });
  revalidatePath("/speech/moca/review");
  back(response.sessionId, { ok: "رونویسی اصلاح‌شده ثبت شد؛ متن اصلی حفظ شده است." });
}

/** ذخیره‌ی یادداشت/تفسیر بالینی متخصص روی جلسه (در گزارش نمایش داده می‌شود). */
export async function saveMocaClinicalNoteAction(form: FormData) {
  const sessionId = trimmed(form, "sessionId", 80);
  const note = trimmed(form, "clinicalNotes", 5000);
  const session = await loadSessionForReview(sessionId);
  if (!session) redirect("/speech/moca/review?error=" + encodeURIComponent("جلسه یافت نشد."));
  const user = await requireReviewer(session);
  await db.mocaSession.update({ where: { id: sessionId }, data: { clinicalNotes: note } });
  await db.mocaReviewLog.create({
    data: { sessionId, actorId: user.id, action: "CLINICAL_NOTE", fromStatus: session.status, toStatus: session.status, note: note.slice(0, 200) },
  });
  await audit(user.id, "moca.note.save", { targetType: "MocaSession", targetId: sessionId, meta: { length: note.length } });
  revalidatePath("/speech/moca/review");
  back(sessionId, { ok: "یادداشت بالینی ذخیره شد." });
}
