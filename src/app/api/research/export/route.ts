import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { apiStudyAccess } from "@/lib/research-access";
import {
  buildComparisonCsv,
  buildDictionaryCsv,
  buildRawCsv,
  buildSummaryCsv,
  type ResearchComparisonRow,
  type ResearchMetricValue,
  type ResearchRawRow,
  type ResearchSummaryRow,
} from "@/lib/research-export";

function parseMetrics(json: string): Record<string, ResearchMetricValue> {
  try {
    const value = JSON.parse(json) as Record<string, unknown>;
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const out: Record<string, ResearchMetricValue> = {};
    for (const [key, item] of Object.entries(value)) {
      if (typeof item === "number" || typeof item === "string" || typeof item === "boolean" || item === null) out[key] = item;
    }
    return out;
  } catch {
    return {};
  }
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "unauthenticated" }, { status: 401 });
  const kind = req.nextUrl.searchParams.get("kind") ?? "summary";
  const studyId = req.nextUrl.searchParams.get("studyId") ?? "";

  if (kind === "dictionary") {
    const allowed =
      user.role === "ADMIN" ||
      Boolean(await db.researchMember.findFirst({ where: { userId: user.id }, select: { id: true } }));
    if (!allowed) return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
    await audit(user.id, "research.export", { meta: { kind } });
    return new NextResponse(buildDictionaryCsv(), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="research-dictionary.csv"',
        "Cache-Control": "no-store",
      },
    });
  }

  if (!studyId) return NextResponse.json({ ok: false, error: "study-required" }, { status: 400 });
  const access = await apiStudyAccess(studyId);
  if (!access.ok) {
    return NextResponse.json({ ok: false, error: access.error }, { status: access.error === "forbidden" ? 403 : 404 });
  }

  const code = access.study.code.replace(/[^A-Za-z0-9_-]/g, "") || "study";
  const stamp = new Date().toISOString().slice(0, 10);
  let csv = "";
  let filename = "";

  if (kind === "raw") {
    const events = await db.researchEvent.findMany({
      where: { run: { studyId } },
      include: {
        run: {
          include: {
            study: { select: { code: true } },
            participant: { select: { researchCode: true } },
            session: { select: { label: true } },
            protocolVersion: { select: { version: true } },
          },
        },
      },
      orderBy: [{ runId: "asc" }, { sequence: "asc" }],
    });
    const rows: ResearchRawRow[] = events.map((event) => ({
      runId: event.runId,
      studyCode: event.run.study.code,
      researchCode: event.run.participant.researchCode,
      sessionLabel: event.run.session?.label ?? "",
      taskKey: event.run.taskKey,
      protocolVersion: event.run.protocolVersion.version,
      scoringVersion: event.run.scoringVersion,
      clientEventId: event.clientEventId,
      kind: event.kind,
      practice: event.practice,
      blockIndex: event.blockIndex,
      sequence: event.sequence,
      stimulus: event.stimulus,
      isTarget: event.isTarget,
      position: event.position,
      round: event.round,
      response: event.response,
      outcome: event.outcome,
      onsetMs: event.onsetMs,
      rtMs: event.rtMs,
      flags: (() => {
        try {
          const value = JSON.parse(event.flags);
          return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
        } catch {
          return [];
        }
      })(),
      extra: (() => {
        try {
          const value = JSON.parse(event.extra);
          return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
        } catch {
          return {};
        }
      })(),
    }));
    csv = buildRawCsv(rows);
    filename = `research-raw-${code}-${stamp}.csv`;
  } else {
    const runs = await db.researchRun.findMany({
      where: { studyId },
      include: {
        study: { select: { code: true, title: true } },
        participant: { select: { researchCode: true } },
        session: { select: { label: true, sequence: true, interventionGapDays: true } },
        protocolVersion: { select: { version: true } },
      },
      orderBy: [{ startedAt: "asc" }],
    });
    const rows: ResearchSummaryRow[] = runs.map((run) => ({
      studyCode: run.study.code,
      studyTitle: run.study.title,
      researchCode: run.participant.researchCode,
      sessionLabel: run.session?.label ?? "",
      sessionSequence: run.session?.sequence ?? null,
      taskKey: run.taskKey,
      runId: run.id,
      protocolVersion: run.protocolVersion.version,
      scoringVersion: run.scoringVersion,
      runStatus: run.status,
      qualityStatus: run.qualityStatus,
      qualityReason: run.qualityReason,
      scoreMain: run.scoreMain,
      validEvents: run.validEvents,
      selectedForAnalysis: run.selectedForAnalysis,
      startedAt: run.startedAt.toISOString(),
      completedAt: run.completedAt?.toISOString() ?? null,
      deviceType: run.deviceType,
      inputType: run.inputType,
      interventionGapDays: run.session?.interventionGapDays ?? null,
      metrics: parseMetrics(run.metricsJson),
    }));
    if (kind === "comparison") {
      const grouped = new Map<string, { studyCode: string; researchCode: string; taskKey: string; pre?: ResearchSummaryRow; post?: ResearchSummaryRow }>();
      for (const row of rows) {
        if (!row.selectedForAnalysis || row.runStatus !== "COMPLETED") continue;
        const key = `${row.studyCode}|${row.researchCode}|${row.taskKey}`;
        const entry = grouped.get(key) ?? { studyCode: row.studyCode, researchCode: row.researchCode, taskKey: row.taskKey };
        if (row.sessionLabel === "PRE" && (!entry.pre || (row.sessionSequence ?? 0) < (entry.pre.sessionSequence ?? 0))) entry.pre = row;
        if (row.sessionLabel === "POST" && (!entry.post || (row.sessionSequence ?? 0) < (entry.post.sessionSequence ?? 0))) entry.post = row;
        grouped.set(key, entry);
      }
      const comparison: ResearchComparisonRow[] = [...grouped.values()].map((entry) => {
        let status = "complete";
        if (!entry.pre) status = "missing_pre";
        else if (!entry.post) status = "missing_post";
        else if (entry.pre.qualityStatus === "INVALID" || entry.pre.scoreMain == null) status = "invalid_pre";
        else if (entry.post.qualityStatus === "INVALID" || entry.post.scoreMain == null) status = "invalid_post";
        const change =
          status === "complete" && entry.pre?.scoreMain != null && entry.post?.scoreMain != null
            ? Math.round((entry.post.scoreMain - entry.pre.scoreMain) * 10000) / 10000
            : null;
        return {
          studyCode: entry.studyCode,
          researchCode: entry.researchCode,
          taskKey: entry.taskKey,
          preRunId: entry.pre?.runId ?? null,
          postRunId: entry.post?.runId ?? null,
          preScore: entry.pre?.scoreMain ?? null,
          postScore: entry.post?.scoreMain ?? null,
          changePostMinusPre: change,
          preQuality: entry.pre?.qualityStatus ?? null,
          postQuality: entry.post?.qualityStatus ?? null,
          status,
        };
      });
      csv = buildComparisonCsv(comparison);
      filename = `research-comparison-${code}-${stamp}.csv`;
    } else {
      csv = buildSummaryCsv(rows);
      filename = `research-summary-${code}-${stamp}.csv`;
    }
  }

  await audit(user.id, "research.export", { targetType: "ResearchStudy", targetId: studyId, meta: { kind } });
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
