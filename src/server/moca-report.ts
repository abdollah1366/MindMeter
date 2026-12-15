"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { canReviewMocaSession } from "@/lib/moca/access";
import { resolveMocaActor } from "@/lib/moca/access.server";
import { generateInterpretationDraft } from "@/lib/moca/interpretation";
import type { InterpretationDomainScore } from "@/lib/moca/interpretation";

function trimmed(form: FormData, key: string, max = 500) {
  return String(form.get(key) ?? "").trim().slice(0, max);
}

function reportBack(sessionId: string, params: Record<string, string> = {}): never {
  const query = new URLSearchParams(params).toString();
  redirect(`/speech/moca/report/${sessionId}${query ? `?${query}` : ""}`);
}

async function loadReviewableSession(sessionId: string) {
  const session = await db.mocaSession.findUnique({
    where: { id: sessionId },
    include: {
      version: { select: { contentVersion: true } },
      finalResult: true,
      domainScores: true,
    },
  });
  return session;
}

async function requireReviewer(session: NonNullable<Awaited<ReturnType<typeof loadReviewableSession>>>) {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/speech/moca/report/${session.id}`);
  if (!canReviewMocaSession(await resolveMocaActor(user), session)) {
    reportBack(session.id, { error: "برای این اقدام دسترسی متخصص لازم است." });
  }
  return user;
}

/** صدور نسخه‌ی گزارش با اسنپ‌شات ثابت (نسخه‌های قبلی هرگز بازنویسی نمی‌شوند). */
export async function createReportRevisionAction(form: FormData) {
  const sessionId = trimmed(form, "sessionId", 80);
  const reportTypeRaw = trimmed(form, "reportType", 20);
  const reportType = reportTypeRaw === "patient" || reportTypeRaw === "research" ? reportTypeRaw : "specialist";
  const session = await loadReviewableSession(sessionId);
  if (!session) redirect("/speech/moca/review?error=" + encodeURIComponent("جلسه یافت نشد."));
  const user = await requireReviewer(session);
  if (!session.finalResult) {
    reportBack(sessionId, { error: "نسخه‌ی گزارش فقط برای نتیجه‌ی نهایی‌شده صادر می‌شود." });
  }
  const count = await db.mocaReportRevision.count({ where: { sessionId } });
  const revisionNo = count + 1;
  const snapshot = {
    sessionId,
    revisionNo,
    reportType,
    contentVersion: session.version.contentVersion,
    rawTotalScore: session.finalResult.rawTotalScore,
    educationAdjustment: session.finalResult.educationAdjustment,
    adjustedTotalScore: session.finalResult.adjustedTotalScore,
    domains: session.domainScores.map((row) => ({ domain: row.domain, score: row.score, maxScore: row.maxScore })),
    clinicalNotes: session.clinicalNotes,
    followUpNotes: session.followUpNotes,
    finalizedAt: session.finalResult.finalizedAt.toISOString(),
  };
  await db.mocaReportRevision.create({
    data: { sessionId, revisionNo, reportType, createdById: user.id, snapshotJson: JSON.stringify(snapshot) },
  });
  await audit(user.id, "moca.report.revision", {
    targetType: "MocaSession",
    targetId: sessionId,
    meta: { revisionNo, reportType },
  });
  revalidatePath(`/speech/moca/report/${sessionId}`);
  reportBack(sessionId, { ok: `نسخه‌ی ${revisionNo} گزارش (${reportType}) صادر شد.` });
}

/** ساخت پیش‌نویس تفسیر کمکی از نمرات تأییدشده — جدا از تفسیر بالینی می‌ماند. */
export async function generateInterpretationDraftAction(form: FormData) {
  const sessionId = trimmed(form, "sessionId", 80);
  const session = await loadReviewableSession(sessionId);
  if (!session) redirect("/speech/moca/review?error=" + encodeURIComponent("جلسه یافت نشد."));
  const user = await requireReviewer(session);
  if (!session.finalResult) {
    reportBack(sessionId, { error: "پیش‌نویس تفسیر فقط برای نتیجه‌ی نهایی‌شده ساخته می‌شود." });
  }
  const previous = await db.mocaSession.findFirst({
    where: {
      patientId: session.patientId,
      id: { not: sessionId },
      finalResult: { isNot: null },
      completedAt: { lt: session.completedAt ?? session.createdAt },
    },
    orderBy: [{ completedAt: "desc" }, { createdAt: "desc" }],
    include: { finalResult: { select: { adjustedTotalScore: true } } },
  });
  const evaluations = await db.mocaAiEvaluation.findMany({
    where: { sessionId },
    select: { rationaleJson: true, status: true },
  });
  const reviewedItems = new Set<string>();
  const unreviewedItems = new Set<string>();
  for (const evaluation of evaluations) {
    try {
      const parsed = JSON.parse(evaluation.rationaleJson) as { result?: { itemId?: string } };
      const key = parsed.result?.itemId;
      if (!key) continue;
      if (evaluation.status === "APPROVED") reviewedItems.add(key);
      else if (evaluation.status === "PENDING" || evaluation.status === "UNRESOLVED") unreviewedItems.add(key);
    } catch {
      // rationale نامعتبر نادیده گرفته می‌شود
    }
  }
  for (const key of reviewedItems) unreviewedItems.delete(key);
  const flags = new Set<string>();
  for (const evaluation of evaluations) {
    try {
      const parsed = JSON.parse(evaluation.rationaleJson) as { result?: { qualityFlags?: string[] } };
      for (const flag of parsed.result?.qualityFlags ?? []) flags.add(flag);
    } catch {
      // rationale نامعتبر نادیده گرفته می‌شود
    }
  }
  let deviations: string[] = [];
  try {
    const parsed = JSON.parse(session.protocolDeviationsJson) as unknown;
    if (Array.isArray(parsed)) deviations = parsed.filter((entry): entry is string => typeof entry === "string");
  } catch {
    deviations = [];
  }
  const content = generateInterpretationDraft({
    domains: session.domainScores.map((row) => ({
      domain: row.domain as InterpretationDomainScore["domain"],
      score: row.score,
      maxScore: row.maxScore,
    })),
    rawTotalScore: session.finalResult.rawTotalScore,
    educationAdjustment: session.finalResult.educationAdjustment,
    adjustedTotalScore: session.finalResult.adjustedTotalScore,
    contentVersion: session.version.contentVersion,
    qualityFlags: [...flags],
    protocolDeviations: deviations,
    interruptionFlagged: session.interruptionFlagged,
    previousAdjustedTotal: previous?.finalResult?.adjustedTotalScore ?? null,
    reviewedItemCount: reviewedItems.size,
    unreviewedItemCount: unreviewedItems.size,
  });
  const draft = await db.mocaInterpretationDraft.create({
    data: { sessionId, status: "DRAFT", contentJson: JSON.stringify(content), createdById: user.id },
    select: { id: true },
  });
  await audit(user.id, "moca.interpretation.generate", {
    targetType: "MocaSession",
    targetId: sessionId,
    meta: { draftId: draft.id },
  });
  revalidatePath(`/speech/moca/report/${sessionId}`);
  reportBack(sessionId, { ok: "پیش‌نویس تفسیر ساخته شد؛ تا تأیید شما در گزارش نمایش داده نمی‌شود." });
}

/** تأیید پیش‌نویس: متن آن به تفسیر بالینی جلسه تبدیل می‌شود (با ثبت ممیزی). */
export async function approveInterpretationDraftAction(form: FormData) {
  const draftId = trimmed(form, "draftId", 80);
  const draft = await db.mocaInterpretationDraft.findUnique({
    where: { id: draftId },
    include: { session: { select: { id: true, patientId: true, specialistId: true, status: true } } },
  });
  if (!draft) redirect("/speech/moca/review?error=" + encodeURIComponent("پیش‌نویس یافت نشد."));
  const session = await loadReviewableSession(draft.sessionId);
  if (!session) reportBack(draft.sessionId, { error: "جلسه یافت نشد." });
  const user = await requireReviewer(session);
  if (draft.status !== "DRAFT") {
    reportBack(draft.sessionId, { error: "این پیش‌نویس قبلاً تعیین تکلیف شده است." });
  }
  let content: { summaryFa?: string; suggestedReviewTopics?: string[] };
  try {
    content = JSON.parse(draft.contentJson) as typeof content;
  } catch {
    reportBack(draft.sessionId, { error: "محتوای این پیش‌نویس خراب است؛ یادداشت‌های جلسه دست‌نخورده ماند و تأیید انجام نشد." });
  }
  const approvedText = [content.summaryFa ?? "", ...(content.suggestedReviewTopics ?? []).map((topic) => `• ${topic}`)]
    .filter(Boolean)
    .join("\n");
  if (!approvedText.trim()) {
    reportBack(draft.sessionId, { error: "این پیش‌نویس متن قابل تأییدی ندارد؛ یادداشت‌های جلسه دست‌نخورده ماند." });
  }
  await db.$transaction([
    db.mocaInterpretationDraft.update({
      where: { id: draftId },
      data: { status: "APPROVED", approvedById: user.id, approvedAt: new Date() },
    }),
    db.mocaSession.update({ where: { id: draft.sessionId }, data: { clinicalNotes: approvedText } }),
    db.mocaReviewLog.create({
      data: {
        sessionId: draft.sessionId,
        actorId: user.id,
        action: "INTERPRETATION_APPROVE",
        fromStatus: session.status,
        toStatus: session.status,
        note: `draft=${draftId}`.slice(0, 200),
      },
    }),
  ]);
  await audit(user.id, "moca.interpretation.approve", {
    targetType: "MocaInterpretationDraft",
    targetId: draftId,
    meta: { sessionId: draft.sessionId },
  });
  revalidatePath(`/speech/moca/report/${draft.sessionId}`);
  reportBack(draft.sessionId, { ok: "پیش‌نویس تفسیر تأیید و در جلسه ثبت شد." });
}

/** ذخیره‌ی توصیه‌های پیگیری برای گزارش بیمارپسند (فقط متخصص). */
export async function saveFollowUpNotesAction(form: FormData) {
  const sessionId = trimmed(form, "sessionId", 80);
  const followUpNotes = trimmed(form, "followUpNotes", 5000);
  const session = await loadReviewableSession(sessionId);
  if (!session) redirect("/speech/moca/review?error=" + encodeURIComponent("جلسه یافت نشد."));
  const user = await requireReviewer(session);
  await db.mocaSession.update({ where: { id: sessionId }, data: { followUpNotes } });
  await audit(user.id, "moca.note.save", {
    targetType: "MocaSession",
    targetId: sessionId,
    meta: { kind: "follow-up", length: followUpNotes.length },
  });
  revalidatePath(`/speech/moca/report/${sessionId}`);
  reportBack(sessionId, { ok: "توصیه‌های پیگیری ذخیره شد." });
}
