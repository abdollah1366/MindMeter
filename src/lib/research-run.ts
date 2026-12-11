import "server-only";

import { db } from "@/lib/db";
import { generateResearchPlan, type ResearchPlan } from "@/lib/research-plan";
import { scoreResearchRun, type ResearchRawEvent, type ResearchScore } from "@/lib/research-scoring";
import { normalizeProtocolConfig, type ResearchProtocolConfig, type ResearchTaskKey } from "@/lib/research-types";

export type RunMeta = { deviceType: string; inputType: string };

export function sanitizeRunMeta(input: unknown): RunMeta {
  const raw = (input ?? {}) as Record<string, unknown>;
  const allowedDevice = ["desktop", "tablet", "mobile", "unknown"];
  const allowedInput = ["keyboard", "touch", "mouse", "unknown"];
  return {
    deviceType: allowedDevice.includes(String(raw.deviceType)) ? String(raw.deviceType) : "unknown",
    inputType: allowedInput.includes(String(raw.inputType)) ? String(raw.inputType) : "unknown",
  };
}

export function parseProtocolSnapshot(json: string): ResearchProtocolConfig {
  try {
    return normalizeProtocolConfig(JSON.parse(json));
  } catch {
    return normalizeProtocolConfig(null);
  }
}

export function parseResearchPlan(json: string, taskKey: ResearchTaskKey, config: ResearchProtocolConfig, seed: string): ResearchPlan {
  try {
    const parsed = JSON.parse(json) as ResearchPlan;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.blocks)) return parsed;
  } catch {
    // اگر planJson آسیب دیده باشد، با همان seed بازسازی می‌شود.
  }
  return generateResearchPlan(taskKey, config, seed);
}

export function rawEventFromDb(row: {
  kind: string;
  practice: boolean;
  blockIndex: number;
  sequence: number;
  stimulus: string;
  isTarget: boolean | null;
  position: number | null;
  round: number | null;
  response: string;
  outcome: string;
  onsetMs: number;
  rtMs: number | null;
  flags: string;
  extra: string;
}): ResearchRawEvent {
  let flags: string[] = [];
  let extra: Record<string, unknown> = {};
  try {
    const value = JSON.parse(row.flags);
    if (Array.isArray(value)) flags = value.filter((item): item is string => typeof item === "string");
  } catch {
    flags = [];
  }
  try {
    const value = JSON.parse(row.extra);
    if (value && typeof value === "object" && !Array.isArray(value)) extra = value as Record<string, unknown>;
  } catch {
    extra = {};
  }
  return { ...row, flags, extra };
}

export type FinalizeRunResult =
  | { ok: true; score: ResearchScore; runId: string }
  | { ok: false; error: "not-found" | "not-running" | "failed" };

export async function finalizeResearchRun(runId: string, meta: RunMeta): Promise<FinalizeRunResult> {
  const run = await db.researchRun.findUnique({
    where: { id: runId },
    include: { participant: true, session: true },
  });
  if (!run) return { ok: false, error: "not-found" };
  if (run.status !== "RUNNING") return { ok: false, error: "not-running" };

  const taskKey = run.taskKey as ResearchTaskKey;
  const config = parseProtocolSnapshot(run.protocolSnapshot);
  const plan = parseResearchPlan(run.planJson, taskKey, config, run.seed);
  const rows = await db.researchEvent.findMany({ where: { runId }, orderBy: [{ sequence: "asc" }, { createdAt: "asc" }] });
  const rawEvents = rows.map(rawEventFromDb);
  const score = scoreResearchRun(taskKey, rawEvents, config, plan);
  const completedAt = new Date();
  const gapDays = run.participant.lastInterventionAt
    ? Math.max(0, Math.floor((completedAt.getTime() - run.participant.lastInterventionAt.getTime()) / 86400_000))
    : null;

  try {
    await db.$transaction(async (tx) => {
      await tx.researchRun.update({
        where: { id: runId },
        data: {
          status: "COMPLETED",
          qualityStatus: score.qualityStatus,
          qualityReason: score.qualityReason,
          scoreMain: score.scoreMain,
          validEvents: score.validEvents,
          metricsJson: JSON.stringify(score.metrics),
          deviceType: meta.deviceType,
          inputType: meta.inputType,
          completedAt,
        },
      });
      await tx.researchAssignment.update({
        where: { id: run.assignmentId },
        data: { status: "COMPLETED", completedAt },
      });
      if (run.sessionId) {
        const remaining = await tx.researchAssignment.count({
          where: { sessionId: run.sessionId, kind: "ASSESSMENT", status: { notIn: ["COMPLETED", "INCOMPLETE"] } },
        });
        if (remaining === 0) {
          await tx.researchSession.update({
            where: { id: run.sessionId },
            data: { status: "COMPLETED", completedAt, interventionGapDays: gapDays },
          });
        }
      }
    });
  } catch (error) {
    console.error("research run finalize failed", error);
    return { ok: false, error: "failed" };
  }
  return { ok: true, score, runId };
}

export async function abandonResearchRun(runId: string, reason: string) {
  const run = await db.researchRun.findUnique({ where: { id: runId }, include: { session: true } });
  if (!run || run.status !== "RUNNING") return { ok: false as const };
  const cleanReason = reason.slice(0, 400) || "اجرا بدون تکمیل رها شد";
  try {
    await db.$transaction([
      db.researchRun.update({
        where: { id: runId },
        data: { status: "INCOMPLETE", abandonReason: cleanReason, completedAt: new Date() },
      }),
      db.researchAssignment.update({ where: { id: run.assignmentId }, data: { status: "INCOMPLETE" } }),
    ]);
  } catch (error) {
    console.error("research run abandon failed", error);
    return { ok: false as const };
  }
  return { ok: true as const };
}

export async function recomputeResearchRun(runId: string) {
  const run = await db.researchRun.findUnique({
    where: { id: runId },
    include: { participant: true, session: true },
  });
  if (!run) return { ok: false as const, error: "not-found" as const };
  const taskKey = run.taskKey as ResearchTaskKey;
  const config = parseProtocolSnapshot(run.protocolSnapshot);
  const plan = parseResearchPlan(run.planJson, taskKey, config, run.seed);
  const rows = await db.researchEvent.findMany({ where: { runId }, orderBy: [{ sequence: "asc" }, { createdAt: "asc" }] });
  const score = scoreResearchRun(taskKey, rows.map(rawEventFromDb), config, plan);
  await db.researchRun.update({
    where: { id: runId },
    data: {
      qualityStatus: score.qualityStatus,
      qualityReason: score.qualityReason,
      scoreMain: score.scoreMain,
      validEvents: score.validEvents,
      metricsJson: JSON.stringify(score.metrics),
    },
  });
  return { ok: true as const, score };
}
