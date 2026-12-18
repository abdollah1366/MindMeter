import "server-only";
import { db } from "@/lib/db";
import { scoreApplication, type CareerScoringResult } from "./engine";
import { loadPublishedVersionById } from "./forms.server";
import type { CareerAnswers, CareerAnswerValue } from "./types";

/** بازسازی پاسخ‌های ذخیره‌شده‌ی درخواست از CareerAnswer */
export async function loadApplicationAnswers(applicationId: string): Promise<CareerAnswers> {
  const rows = await db.careerAnswer.findMany({ where: { applicationId }, select: { questionKey: true, valueJson: true } });
  const out: CareerAnswers = {};
  for (const row of rows) {
    try {
      out[row.questionKey] = JSON.parse(row.valueJson) as CareerAnswerValue;
    } catch {
      // مقدار خراب نادیده گرفته می‌شود تا پاسخ‌های معتبر آسیب نبینند
    }
  }
  return out;
}

export type RecomputeResult = {
  assessmentId: string;
  revision: number;
  ruleVersion: string;
  result: CareerScoringResult;
};

/**
 * محاسبه‌ی مجدد نسخه‌ی جدیدی از ارزیابی (revision افزایشی) با نسخه‌ی فرم زمان ثبت.
 * نسخه‌های قبلی ارزیابی حفظ می‌شوند و فقط یکی isCurrent می‌ماند.
 */
export async function recomputeAssessment(
  applicationId: string,
  opts: { openScoresOverride?: Record<string, number>; ruleVersion?: string } = {},
): Promise<RecomputeResult | null> {
  const app = await db.jobApplication.findUnique({
    where: { id: applicationId },
    select: { id: true, formVersionId: true },
  });
  if (!app?.formVersionId) return null;
  const version = await loadPublishedVersionById(app.formVersionId);
  if (!version) return null;

  const answers = await loadApplicationAnswers(applicationId);
  const analyses = await db.careerAIAnalysis.findMany({
    where: { applicationId, kind: "OPEN_ANSWER" },
    select: { questionKey: true, status: true, suggestedScore: true, finalScore: true },
  });
  const openScores: Record<string, number> = {};
  for (const a of analyses) {
    if (a.finalScore !== null && a.finalScore !== undefined && Number.isFinite(a.finalScore)) {
      openScores[a.questionKey] = a.finalScore;
    } else if (a.status === "COMPLETED" && a.suggestedScore !== null && Number.isFinite(a.suggestedScore)) {
      openScores[a.questionKey] = a.suggestedScore;
    }
  }
  // امتیاز دستی مدیر اولویت دارد
  Object.assign(openScores, opts.openScoresOverride ?? {});

  const result = scoreApplication(version.definition, version.scoring, answers, { openScores });
  const last = await db.careerAssessment.findFirst({ where: { applicationId }, orderBy: { revision: "desc" }, select: { revision: true } });
  const revision = (last?.revision ?? 0) + 1;

  const created = await db.$transaction(async (tx) => {
    await tx.careerAssessment.updateMany({ where: { applicationId, isCurrent: true }, data: { isCurrent: false } });
    const assessment = await tx.careerAssessment.create({
      data: {
        applicationId,
        revision,
        isCurrent: true,
        ruleVersion: opts.ruleVersion ?? version.scoring.ruleVersion,
        status: result.status,
        totalScore: result.totalScore,
        bandKey: result.bandKey,
        completedWeightPct: result.completedWeightPct,
        componentsJson: JSON.stringify({
          components: result.components,
          bandLabel: result.bandLabel,
          bandAction: result.bandAction,
          pendingOpenQuestionKeys: result.pendingOpenQuestionKeys,
          formVersion: version.version,
          formVersionId: version.id,
        }),
      },
    });
    for (let i = 0; i < result.components.length; i++) {
      const c = result.components[i];
      await tx.careerAssessmentResult.create({
        data: {
          assessmentId: assessment.id,
          componentKey: c.key,
          label: c.label,
          weightPct: c.weightPct,
          rawScore: c.rawScore,
          minScore: c.minScore,
          maxScore: c.maxScore,
          normalizedScore: c.normalizedScore,
          weightedContribution: c.weightedContribution,
          complete: c.complete,
          detailsJson: JSON.stringify(c),
          sortOrder: i,
        },
      });
    }
    return assessment;
  });

  return { assessmentId: created.id, revision, ruleVersion: created.ruleVersion, result };
}
