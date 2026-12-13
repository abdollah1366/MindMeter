/**
 * پایش کیفیت AI (فاز ۵ دیجیتال) — تجمیع خالص روی ارزیابی‌های ذخیره‌شده.
 *
 * فقط شاخص‌های توافق توصیف می‌شوند (موافقت دقیق، MAE، نرخ بازنویسی متخصص).
 * هیچ ادعای دقت تشخیصی یا برتری مدل از توافق AI–متخصص استنتاج نمی‌شود.
 */

export type AiMonitorEvaluation = {
  itemKey: string;
  domain: string;
  status: string;
  suggestedScore: number | null;
  specialistScore: number | null;
  confidence: number | null;
  model: string | null;
  rationaleJson?: string | null;
  processingDurationMs?: number | null;
};

export type AiDomainAgreement = {
  domain: string;
  evaluations: number;
  approved: number;
  exactMatches: number;
  exactAgreementRate: number | null;
  meanAbsoluteDifference: number | null;
  overrideRate: number | null;
};

export type AiMonitorSummary = {
  totalEvaluations: number;
  pending: number;
  approved: number;
  rejected: number;
  unresolved: number;
  exactAgreements: number;
  exactAgreementRate: number | null;
  meanAbsoluteDifference: number | null;
  overrideRate: number | null;
  byDomain: AiDomainAgreement[];
  modelVersions: string[];
  rubricVersions: string[];
  averageProcessingMs: number | null;
};

function parseRationale(value: string | null | undefined): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function agreementFor(rows: readonly AiMonitorEvaluation[]) {
  const approved = rows.filter(
    (row) => row.status === "APPROVED" && row.suggestedScore !== null && row.specialistScore !== null,
  );
  const exact = approved.filter((row) => row.suggestedScore === row.specialistScore).length;
  const mae = approved.length
    ? approved.reduce((sum, row) => sum + Math.abs((row.specialistScore as number) - (row.suggestedScore as number)), 0) /
      approved.length
    : null;
  const overrides = approved.filter((row) => row.specialistScore !== row.suggestedScore).length;
  return {
    approved: approved.length,
    exact,
    exactAgreementRate: approved.length ? Math.round((exact / approved.length) * 10000) / 10000 : null,
    meanAbsoluteDifference: mae === null ? null : Math.round(mae * 10000) / 10000,
    overrideRate: approved.length ? Math.round((overrides / approved.length) * 10000) / 10000 : null,
  };
}

export function summarizeAiPerformance(evaluations: readonly AiMonitorEvaluation[]): AiMonitorSummary {
  const durations: number[] = [];
  const models = new Set<string>();
  const rubrics = new Set<string>();
  for (const evaluation of evaluations) {
    if (evaluation.model) models.add(evaluation.model);
    const rationale = parseRationale(evaluation.rationaleJson);
    const result = (rationale.result && typeof rationale.result === "object" ? rationale.result : {}) as {
      processingDurationMs?: number;
      rubricVersion?: string;
    };
    if (typeof result.rubricVersion === "string") rubrics.add(result.rubricVersion);
    const duration = evaluation.processingDurationMs ?? result.processingDurationMs;
    if (typeof duration === "number" && Number.isFinite(duration)) durations.push(duration);
  }

  const domains = [...new Set(evaluations.map((evaluation) => evaluation.domain))].sort();
  const byDomain: AiDomainAgreement[] = domains.map((domain) => {
    const rows = evaluations.filter((evaluation) => evaluation.domain === domain);
    const agreement = agreementFor(rows);
    return {
      domain,
      evaluations: rows.length,
      approved: agreement.approved,
      exactMatches: agreement.exact,
      exactAgreementRate: agreement.exactAgreementRate,
      meanAbsoluteDifference: agreement.meanAbsoluteDifference,
      overrideRate: agreement.overrideRate,
    };
  });

  const overall = agreementFor(evaluations);
  return {
    totalEvaluations: evaluations.length,
    pending: evaluations.filter((row) => row.status === "PENDING").length,
    approved: evaluations.filter((row) => row.status === "APPROVED").length,
    rejected: evaluations.filter((row) => row.status === "REJECTED").length,
    unresolved: evaluations.filter((row) => row.status === "UNRESOLVED").length,
    exactAgreements: overall.exact,
    exactAgreementRate: overall.exactAgreementRate,
    meanAbsoluteDifference: overall.meanAbsoluteDifference,
    overrideRate: overall.overrideRate,
    byDomain,
    modelVersions: [...models].sort(),
    rubricVersions: [...rubrics].sort(),
    averageProcessingMs: durations.length
      ? Math.round((durations.reduce((sum, value) => sum + value, 0) / durations.length) * 10) / 10
      : null,
  };
}

export type AiSubgroupRow = {
  group: string;
  evaluations: number;
  approvedPairs: number;
  exactAgreementRate: number | null;
  meanAbsoluteDifference: number | null;
};

/** توافق بر اساس زیرگروه از پیش تعریف‌شده (سن/تحصیلات/شیوه…)؛ گروه‌های خالی حذف می‌شوند. */
export function summarizeAiSubgroups(
  rows: readonly (AiMonitorEvaluation & { group: string })[],
): AiSubgroupRow[] {
  const groups = [...new Set(rows.map((row) => row.group))].sort();
  return groups.map((group) => {
    const groupRows = rows.filter((row) => row.group === group);
    const agreement = agreementFor(groupRows);
    return {
      group,
      evaluations: groupRows.length,
      approvedPairs: agreement.approved,
      exactAgreementRate: agreement.exactAgreementRate,
      meanAbsoluteDifference: agreement.meanAbsoluteDifference,
    };
  });
}
