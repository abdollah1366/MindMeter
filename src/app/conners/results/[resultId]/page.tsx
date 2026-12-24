import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { getTest } from "@/data/tests";
import { clinicianCanAccessConnersSubject, getApprovedClinicianProfile, loadConnersItemTexts } from "@/lib/conners/conners.server";
import { compareParentTeacher } from "@/lib/conners/compare";
import { CONNERS_COMMON_COMPARE_KEYS, CONNERS_META, connersTimepointLabel } from "@/lib/conners/types";
import type { ConnersScaleScore } from "@/lib/conners/scoring";
import { ageYearsAt } from "@/lib/conners/scoring";
import ConnersReportView, { type ConnersReportData } from "@/components/conners/ConnersReportView";
import MchatReportView from "@/components/conners/MchatReportView";
import MchatFollowUpForm from "@/components/conners/MchatFollowUpForm";
import { mchatAgeMonths, type MchatScoreOutput } from "@/lib/mchat/scoring";
import { buildConnersLongitudinal } from "@/lib/conners/longitudinal";
import { rawPercent } from "@/components/conners/charts";
import ConnersInterpretationForms from "@/components/conners/ConnersInterpretationForms";
import PrintButton from "@/components/PrintButton";

export const metadata: Metadata = { title: "گزارش کانرز" };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ resultId: string }> };

function parseScores(json: string): ConnersScaleScore[] {
  try {
    const v = JSON.parse(json) as unknown;
    return Array.isArray(v) ? (v as ConnersScaleScore[]) : [];
  } catch {
    return [];
  }
}

export default async function ConnersResultPage({ params }: Props) {
  const { resultId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/conners/results/${resultId}`)}`);

  const result = await db.connersResult.findUnique({
    where: { id: resultId },
    include: {
      subject: true,
      session: { include: { interpretation: true, createdBy: { select: { firstName: true, lastName: true, username: true } } } },
      mchatFollowUp: true,
    },
  });
  if (!result) notFound();

  const isAdmin = user.role === "ADMIN";
  const isCreator = result.session.createdById === user.id;
  const isRespondent = result.session.respondentUserId === user.id;
  const isSubjectOwner = result.subject.patientUserId === user.id;
  let clinicianAccess = false;
  if (!isAdmin && !isCreator && !isRespondent && !isSubjectOwner) {
    const profile = await getApprovedClinicianProfile(user.id);
    if (profile?.status === "APPROVED") {
      clinicianAccess = await clinicianCanAccessConnersSubject(profile.id, user.id, result.subject);
    }
  }
  const canView = isAdmin || isCreator || isRespondent || isSubjectOwner || clinicianAccess;
  if (!canView) notFound();
  const canEditInterpretation = isAdmin || isCreator || clinicianAccess;
  const canOpenPanel = isAdmin || clinicianAccess;

  if (!isCreator && !isSubjectOwner && !isRespondent) {
    await audit(user.id, "conners.result.view", { targetType: "ConnersResult", targetId: result.id, patientId: result.subject.patientUserId });
  }

  if (result.testSlug === "m-chat-rf") {
    let mchatScore: MchatScoreOutput | null = null;
    try {
      mchatScore = JSON.parse(result.scoresJson) as MchatScoreOutput;
    } catch {
      mchatScore = null;
    }
    if (!mchatScore) notFound();
    const mchatDef = getTest("m-chat-rf");
    const mchatBirth = result.session.subjectBirthDate ?? result.subject.birthDate;
    const sexCode = result.session.subjectSex ?? result.subject.sex;
    const sexLabel = sexCode === "MALE" ? "پسر/مرد" : sexCode === "FEMALE" ? "دختر/زن" : sexCode === "OTHER" ? "سایر" : null;
    const fu = result.mchatFollowUp;
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-6">
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
          <Link href={`/panel/conners/${result.subjectId}`} className="text-xs font-bold text-brand-700 hover:underline">
            → پرونده آزمودنی
          </Link>
          <PrintButton />
        </div>
        <MchatReportView
          data={{
            id: result.id,
            completedAtISO: result.completedAt.toISOString(),
            subjectName: result.session.subjectNameSnapshot ?? result.subject.displayName,
            birthDateISO: mchatBirth ? mchatBirth.toISOString().slice(0, 10) : null,
            ageMonths: result.session.childAgeMonths ?? (mchatBirth ? mchatAgeMonths(mchatBirth, result.completedAt) : null),
            sexLabel,
            respondentName: result.session.respondentName,
            respondentRelation: result.session.respondentRelation,
            timepointLabel: connersTimepointLabel(result.session.timepoint, result.session.timepointLabel),
            definitionVersion: result.definitionVersion,
            scoringKeyVersion: result.scoringKeyVersion,
            scoringEngineVersion: result.scoringEngineVersion,
            score: mchatScore,
            followUp: fu
              ? { score: fu.score, finalStatus: fu.finalStatus, notes: fu.notes, createdAtISO: fu.createdAt.toISOString() }
              : null,
            itemRows: mchatScore.itemScores.map((it) => ({
              itemId: it.itemId,
              text: mchatDef?.questions.find((q) => q.id === `q${it.itemId}`)?.text ?? "",
              answerLabel: it.answer === "YES" ? "بله" : "خیر",
              score: it.score,
            })),
          }}
        />
        {canEditInterpretation && mchatScore.elevatedItems.length > 0 && (
          <MchatFollowUpForm
            sessionId={result.sessionId}
            elevatedItems={mchatScore.elevatedItems}
            itemTexts={Object.fromEntries((mchatDef?.questions ?? []).map((q) => [q.id.replace("q", ""), q.text]))}
          />
        )}
      </div>
    );
  }

  const scores = parseScores(result.scoresJson);
  const testDef = getTest(result.testSlug);

  // مقایسه والد–معلم روی آخرین نتیجه هر دو نوع (فقط نمره استاندارد)
  let compareRows: ReturnType<typeof compareParentTeacher> | null = null;
  let parentRawPct: Record<string, number | null> = {};
  let teacherRawPct: Record<string, number | null> = {};
  const [latestParent, latestTeacher] = await Promise.all([
    db.connersResult.findFirst({ where: { subjectId: result.subjectId, respondentType: "PARENT" }, orderBy: { completedAt: "desc" } }),
    db.connersResult.findFirst({ where: { subjectId: result.subjectId, respondentType: "TEACHER" }, orderBy: { completedAt: "desc" } }),
  ]);
  if (latestParent && latestTeacher && (result.respondentType === "PARENT" || result.respondentType === "TEACHER")) {
    const pScores = parseScores(latestParent.scoresJson);
    const tScores = parseScores(latestTeacher.scoresJson);
    // مقایسه فقط وقتی کلیدهای مشترک فرم‌ها وجود دارند (فرم بلند معلم CTRS کلیدهای متفاوتی دارد و مقایسه مستقیم معتبر نیست)
    const commonOk = CONNERS_COMMON_COMPARE_KEYS.every(
      (k) => pScores.some((s) => s.key === k) && tScores.some((s) => s.key === k),
    );
    if (commonOk) {
      compareRows = compareParentTeacher(pScores, tScores);
      parentRawPct = Object.fromEntries(pScores.map((s) => [s.key, rawPercent(s.raw, s.maxRaw)]));
      teacherRawPct = Object.fromEntries(tScores.map((s) => [s.key, rawPercent(s.raw, s.maxRaw)]));
    }
  }

  // اجرای قبلی هم‌گروه و همه اجراهای هم‌گروه (روند طولی)
  const previousResult = await db.connersResult.findFirst({
    where: {
      subjectId: result.subjectId,
      testSlug: result.testSlug,
      respondentType: result.respondentType,
      completedAt: { lt: result.completedAt },
    },
    orderBy: { completedAt: "desc" },
  });
  const previousScores = previousResult
    ? parseScores(previousResult.scoresJson).map((s) => ({ key: s.key, raw: s.raw, tScore: s.tScore }))
    : null;
  const longitudinalResults = await db.connersResult.findMany({
    where: { subjectId: result.subjectId, testSlug: result.testSlug, respondentType: result.respondentType },
    orderBy: { completedAt: "asc" },
    include: { session: { select: { timepoint: true } } },
  });
  const longitudinalGroups = longitudinalResults.length
    ? buildConnersLongitudinal(
        longitudinalResults.map((r) => ({
          resultId: r.id,
          sessionId: r.sessionId,
          testSlug: r.testSlug,
          respondentType: r.respondentType,
          timepoint: r.session.timepoint,
          definitionVersion: r.definitionVersion,
          normSource: r.normSource,
          completedAt: r.completedAt,
          scales: parseScores(r.scoresJson),
        })),
      ).groups
    : null;

  // رویدادهای درمانی ثبت‌شده روی جلسات این آزمودنی
  const eventSessions = await db.connersSession.findMany({
    where: { subjectId: result.subjectId, OR: [{ interventionStartDate: { not: null } }, { medicationNote: { not: null } }] },
    select: { interventionStartDate: true, medicationNote: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  const events = eventSessions
    .flatMap((s) => {
      const out: { dateISO: string; label: string; detail: string | null }[] = [];
      if (s.interventionStartDate) out.push({ dateISO: s.interventionStartDate.toISOString(), label: "شروع مداخله", detail: null });
      if (s.medicationNote) out.push({ dateISO: s.createdAt.toISOString(), label: "دارو/مداخله ثبت‌شده", detail: s.medicationNote });
      return out;
    })
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO));

  // پاسخ گویه‌ها، آیتم‌های برجسته و پاسخ‌های قبلی
  const parseAnswers = (json: string): Record<string, number> => {
    try {
      const v = JSON.parse(json) as unknown;
      return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, number>) : {};
    } catch {
      return {};
    }
  };
  const answersMap = parseAnswers(result.answersJson);
  const prevAnswersMap = previousResult ? parseAnswers(previousResult.answersJson) : {};
  const metaForItems = (CONNERS_META as Record<string, { scales: { key: string; title: string; itemIds: string[] }[] } | undefined>)[
    result.testSlug
  ];
  const scaleTitleOf = (itemId: string): string =>
    metaForItems?.scales.find((p) => p.itemIds.includes(itemId))?.title ?? "";
  const scaleKeyOf = (itemId: string): string =>
    metaForItems?.scales.find((p) => p.itemIds.includes(itemId))?.key ?? "";
  const answerLabelOf = (qid: string, val: number): string => {
    const q = testDef?.questions.find((x) => x.id === qid);
    return q?.options?.find((o) => o.value === val)?.label ?? testDef?.options.find((o) => o.value === val)?.label ?? String(val);
  };
  // متن واقعی گویه‌ها از فایل دارای مجوز روی سرور خوانده می‌شود؛ متن تعریف پایه فقط جای‌نگهدار («گویهٔ شمارهٔ X») است
  const licensedItemTexts = loadConnersItemTexts(result.testSlug)?.items ?? null;
  const itemRowsAll = (testDef?.questions ?? []).map((q) => {
    const v = answersMap[q.id];
    return {
      itemId: Number(q.id.replace("q", "")),
      text: licensedItemTexts?.[q.id] ?? q.text,
      answerLabel: typeof v === "number" ? answerLabelOf(q.id, v) : "—",
      score: typeof v === "number" ? v : 0,
      scaleKey: scaleKeyOf(q.id),
      scaleTitle: scaleTitleOf(q.id),
    };
  });
  const topItems = itemRowsAll
    .filter((i) => i.score >= 2)
    .sort((a, b) => b.score - a.score || a.itemId - b.itemId)
    .slice(0, 8)
    .map((i) => ({ itemId: i.itemId, text: i.text, score: i.score }));
  const previousAnswers = previousResult
    ? Object.fromEntries(
        Object.entries(prevAnswersMap)
          .filter(([, v]) => typeof v === "number")
          .map(([k, v]) => [k, { answerLabel: answerLabelOf(k, v), score: v }]),
      )
    : null;
  const itemScoreValues = Object.values(answersMap).filter((v) => typeof v === "number");
  const normCurves =
    result.licenseStatus === "AUTHORIZED"
      ? scores
          .filter((s) => s.tScore !== null)
          .map((s) => ({ key: s.key, title: s.title, tScore: s.tScore!, groupLabel: s.normGroupLabel ?? "گروه مرجع" }))
      : null;
  const longitudinalHeatmap =
    longitudinalResults.length >= 2
      ? {
          sessions: longitudinalResults.map((r) => ({
            resultId: r.id,
            label: connersTimepointLabel(r.session.timepoint),
            dateISO: r.completedAt.toISOString(),
            answers: parseAnswers(r.answersJson),
          })),
          items: (testDef?.questions ?? []).map((q) => ({
            itemId: Number(q.id.replace("q", "")),
            scaleTitle: scaleTitleOf(q.id),
          })),
        }
      : null;
  const viewerMode = canEditInterpretation ? ("specialist" as const) : ("parent" as const);

  const interpretation = result.session.interpretation;
  let approvedByName: string | null = null;
  if (interpretation?.approvedById) {
    const approver = await db.user.findUnique({
      where: { id: interpretation.approvedById },
      select: { firstName: true, lastName: true, username: true },
    });
    approvedByName = approver ? `${approver.firstName ?? ""} ${approver.lastName ?? ""}`.trim() || approver.username : null;
  }
  let content: ConnersReportData["interpretation"] extends { content: infer C } | null ? C : never = null;
  if (interpretation) {
    try {
      content = JSON.parse(interpretation.contentJson || "{}") as never;
    } catch {
      content = null;
    }
  }

  const draftSummary =
    interpretation && interpretation.status === "DRAFT"
      ? ((content as unknown as { summary?: string } | null)?.summary ?? null)
      : null;

  const birthDate = result.session.subjectBirthDate ?? result.subject.birthDate;
  const data: ConnersReportData = {
    id: result.id,
    testTitle: testDef?.title ?? result.testSlug,
    testCode: testDef?.code ?? "",
    respondentType: result.respondentType,
    licenseStatus: result.licenseStatus,
    definitionVersion: result.definitionVersion,
    scoringKeyVersion: result.scoringKeyVersion,
    scoringEngineVersion: result.scoringEngineVersion,
    normSource: result.normSource,
    completedAtISO: result.completedAt.toISOString(),
    subject: {
      displayName: result.session.subjectNameSnapshot ?? result.subject.displayName,
      birthDateISO: birthDate ? birthDate.toISOString().slice(0, 10) : null,
      sex: result.session.subjectSex ?? result.subject.sex,
      ageYears: result.session.subjectAgeYears ?? (birthDate ? ageYearsAt(birthDate, result.completedAt) : null),
      grade: result.session.gradeSnapshot ?? result.subject.grade,
    },
    snapshot: {
      respondentName: result.session.respondentName,
      respondentRelation: result.session.respondentRelation,
      teacherAcquaintance: result.session.teacherAcquaintance,
      observationConditions: result.session.observationConditions,
      adultEducation: result.session.adultEducation,
      adultEmployment: result.session.adultEmployment,
      maritalStatus: result.session.maritalStatus,
      fieldOfStudy: result.session.fieldOfStudy,
      priorDiagnosis: result.session.priorDiagnosis,
      medicationStatus: result.session.medicationStatus,
      timepointLabel: connersTimepointLabel(result.session.timepoint, result.session.timepointLabel),
      administrationMode: result.session.administrationMode,
    },
    scores,
    complete: scores.every((s) => s.raw !== null),
    interpretation: interpretation
      ? {
          status: interpretation.status,
          content,
          specialistNote: interpretation.specialistNote,
          approvedByName,
          approvedAtISO: interpretation.approvedAt ? interpretation.approvedAt.toISOString() : null,
        }
      : null,
    viewerMode,
    previousScores,
    compareRows,
    parentRawPct,
    teacherRawPct,
    longitudinalGroups,
    longitudinalHeatmap,
    events,
    itemRows: itemRowsAll,
    topItems,
    previousAnswers,
    itemScoreValues,
    normCurves,
    interpretationSlot:
      canEditInterpretation && interpretation?.status !== "APPROVED" ? (
        <ConnersInterpretationForms
          sessionId={result.sessionId}
          hasDraft={Boolean(interpretation)}
          draftSummary={draftSummary}
          draftNote={interpretation?.specialistNote ?? null}
        />
      ) : undefined,
    exportHref: `/api/conners/export?subjectId=${result.subjectId}`,
    isChildForm: result.testSlug === "conners-parent" || result.testSlug === "conners-teacher",
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        {canOpenPanel && (
          <Link href={`/panel/conners/${result.subjectId}`} className="text-xs font-bold text-brand-700 hover:underline">
            → پرونده آزمودنی
          </Link>
        )}
        <PrintButton />
      </div>
      <ConnersReportView data={data} />
    </div>
  );
}
