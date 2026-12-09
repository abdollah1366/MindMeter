import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { workflowTransaction } from "@/lib/workflow-transaction";
import { planUsable, sortPlansForUse } from "@/lib/clinician-plans";
import { alertsFor, isComplete, scoreTest, type Answers } from "@/lib/scoring";
import type { PsychTest } from "@/lib/types";

export function isRemoteTest(test: PsychTest) {
  return !test.restricted && test.report !== "stroop" && test.report !== "d2" && test.questions.length > 0;
}

type Run = { id: string; clinicianId: string; patientId: string; remoteTokenHash: string | null };
type SaveResult = { ok: true; id: string } | { ok: false; reason: "invalid" | "access" | "credit" };

export async function activeRunGrant(run: Run, tx: Prisma.TransactionClient = db) {
  return tx.accessGrant.findUnique({
    where: { patientId_clinicianId: { patientId: run.patientId, clinicianId: run.clinicianId } },
  });
}

export async function completeClinicianRun(run: Run, test: PsychTest, answers: Answers): Promise<SaveResult> {
  if (!answers || typeof answers !== "object" || Array.isArray(answers) || !isComplete(test, answers)) {
    return { ok: false, reason: "invalid" };
  }

  const clean: Answers = {};
  for (const q of test.questions) {
    clean[q.id] = answers[q.id];
    const rt = answers[`rt_${q.id}`];
    if (Number.isFinite(rt) && !run.remoteTokenHash) clean[`rt_${q.id}`] = rt;
  }
  if (!run.remoteTokenHash) {
    for (const [key, value] of Object.entries(answers)) {
      if (/^d2_(seed|click_\d{1,2})$/.test(key) && Number.isFinite(value)) clean[key] = value;
    }
  }
  const scores = JSON.stringify(scoreTest(test, clean));
  const alerts = JSON.stringify(alertsFor(test, clean));
  const noCredit = new Error("no-credit");
  const noAccess = new Error("no-access");

  try {
    return await workflowTransaction(async (tx) => {
      // نخستین عملیات، اجرای مشخص را قفل می‌کند. کسر اعتبار و ثبت نتیجه با هم commit می‌شوند.
      const now = new Date();
      const claimed = await tx.clinicianTestRun.updateMany({
        where: {
          id: run.id, clinicianId: run.clinicianId, patientId: run.patientId, testSlug: test.slug,
          resultId: null, status: "PENDING", remoteTokenHash: run.remoteTokenHash,
          clinician: { status: "APPROVED" },
          ...(run.remoteTokenHash ? { remoteExpiresAt: { gt: now } } : {}),
        },
        data: { completedAt: now },
      });
      if (!claimed.count) return { ok: false, reason: "invalid" };

      const grant = await activeRunGrant(run, tx);
      const current = await tx.clinicianTestRun.findUniqueOrThrow({ where: { id: run.id } });
      if (!grant || grant.revokedAt || (run.remoteTokenHash && (
        current.remoteGrantAt?.getTime() !== grant.createdAt.getTime() ||
        !current.remoteExpiresAt || current.remoteExpiresAt <= new Date()
      ))) throw noAccess;
      if ((await tx.testSetting.findUnique({ where: { slug: test.slug } }))?.enabled === false) throw noAccess;

      const planTime = new Date();
      await tx.clinicianTestPlan.updateMany({
        where: { clinicianId: run.clinicianId, status: "ACTIVE", expiresAt: { lte: planTime } },
        data: { status: "EXPIRED" },
      });

      // ۱) ابتدا سهمیه‌ی تست اشتراک فعال مصرف می‌شود (پیش از بسته‌های خریداری‌شده).
      let coveredBySubscription = false;
      const subscriptions = await tx.clinicianSubscription.findMany({
        where: { clinicianId: run.clinicianId, status: "ACTIVE", endsAt: { gt: planTime }, testQuota: { gt: 0 } },
        orderBy: { endsAt: "asc" },
      });
      for (const sub of subscriptions) {
        if (sub.usedTests >= sub.testQuota) continue;
        const consumed = await tx.clinicianSubscription.updateMany({
          where: { id: sub.id, status: "ACTIVE", usedTests: sub.usedTests, endsAt: { gt: planTime } },
          data: { usedTests: { increment: 1 } },
        });
        if (consumed.count) {
          coveredBySubscription = true;
          break;
        }
      }

      // ۲) اگر سهمیه‌ی اشتراک تمام شده باشد، بسته‌های اعتبار تست مصرف می‌شوند.
      let planId: string | null = null;
      if (!coveredBySubscription) {
        const plans = sortPlansForUse(await tx.clinicianTestPlan.findMany({
          where: { clinicianId: run.clinicianId, status: "ACTIVE" },
        }));
        for (const plan of plans) {
          if (!planUsable(plan, planTime)) continue;
          const consumed = await tx.clinicianTestPlan.updateMany({
            where: {
              id: plan.id, status: "ACTIVE", usedTests: plan.usedTests,
              expiresAt: plan.expiresAt,
            },
            data: {
              usedTests: { increment: 1 },
              ...(plan.totalTests !== null && plan.usedTests + 1 >= plan.totalTests ? { status: "EXHAUSTED" } : {}),
            },
          });
          if (consumed.count) {
            planId = plan.id;
            break;
          }
        }
        if (!planId) throw noCredit;
      }

      const result = await tx.testResult.create({
        data: { userId: run.patientId, testSlug: test.slug, answers: JSON.stringify(clean), scores, alerts },
      });
      await tx.clinicianTestRun.update({
        where: { id: run.id },
        data: { resultId: result.id, planId: planId ?? null, status: "DONE", completedAt: planTime },
      });
      await tx.auditLog.create({
        data: {
          actorId: run.remoteTokenHash ? run.patientId : (await tx.clinicianProfile.findUniqueOrThrow({
            where: { id: run.clinicianId }, select: { userId: true },
          })).userId,
          action: run.remoteTokenHash ? "test.remote.complete" : "test.run",
          targetType: "TestResult", targetId: result.id, patientId: run.patientId,
          meta: JSON.stringify({ test: test.slug }),
        },
      });
      return { ok: true, id: result.id };
    });
  } catch (error) {
    if (error === noCredit) return { ok: false, reason: "credit" };
    return { ok: false, reason: error === noAccess ? "access" : "invalid" };
  }
}
