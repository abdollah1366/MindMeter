import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { getTest } from "@/data/tests";
import { clinicianCanAccessConnersSubject, getApprovedClinicianProfile } from "@/lib/conners/conners.server";
import { compareParentTeacher } from "@/lib/conners/compare";
import { connersTimepointLabel } from "@/lib/conners/types";
import type { ConnersScaleScore } from "@/lib/conners/scoring";
import { ageYearsAt } from "@/lib/conners/scoring";
import ConnersReportView, { type ConnersReportData } from "@/components/conners/ConnersReportView";
import MchatReportView from "@/components/conners/MchatReportView";
import MchatFollowUpForm from "@/components/conners/MchatFollowUpForm";
import { mchatAgeMonths, type MchatScoreOutput } from "@/lib/mchat/scoring";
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
            itemRows: canEditInterpretation
              ? mchatScore.itemScores.map((it) => ({
                  itemId: it.itemId,
                  text: mchatDef?.questions.find((q) => q.id === `q${it.itemId}`)?.text ?? "",
                  answerLabel: it.answer === "YES" ? "بله" : "خیر",
                  score: it.score,
                }))
              : null,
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

  // مقایسه والد–معلم فقط روی آخرین نتیجه هر دو نوع برای همین آزمودنی
  let comparisonNotes: string[] | null = null;
  const [latestParent, latestTeacher] = await Promise.all([
    db.connersResult.findFirst({ where: { subjectId: result.subjectId, respondentType: "PARENT" }, orderBy: { completedAt: "desc" } }),
    db.connersResult.findFirst({ where: { subjectId: result.subjectId, respondentType: "TEACHER" }, orderBy: { completedAt: "desc" } }),
  ]);
  if (latestParent && latestTeacher && (result.respondentType === "PARENT" || result.respondentType === "TEACHER")) {
    const rows = compareParentTeacher(parseScores(latestParent.scoresJson), parseScores(latestTeacher.scoresJson));
    comparisonNotes = rows
      .filter((r) => r.parentT !== null && r.teacherT !== null)
      .map((r) => {
        if (r.diffT === null || Math.abs(r.diffT) < 5) return `در شاخص «${r.title}» نمره استاندارد والد و معلم نزدیک به هم است.`;
        return r.diffT > 0
          ? `در شاخص «${r.title}» نمره استاندارد گزارش معلم بالاتر از والد است.`
          : `در شاخص «${r.title}» نمره استاندارد گزارش والد بالاتر از معلم است.`;
      });
  }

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
    comparisonNotes,
  };

  const draftSummary =
    interpretation && interpretation.status === "DRAFT"
      ? ((content as unknown as { summary?: string } | null)?.summary ?? null)
      : null;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href={`/panel/conners/${result.subjectId}`} className="text-xs font-bold text-brand-700 hover:underline">
          → پرونده آزمودنی
        </Link>
        <PrintButton />
      </div>
      <ConnersReportView data={data} />
      {canEditInterpretation && interpretation?.status !== "APPROVED" && (
        <ConnersInterpretationForms
          sessionId={result.sessionId}
          hasDraft={Boolean(interpretation)}
          draftSummary={draftSummary}
          draftNote={interpretation?.specialistNote ?? null}
        />
      )}
      {canEditInterpretation && !interpretation && <ConnersInterpretationForms sessionId={result.sessionId} hasDraft={false} draftSummary={null} draftNote={null} />}
    </div>
  );
}
