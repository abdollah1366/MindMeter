"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { hasAccess } from "@/lib/auth/guards";
import { getVisibleTest } from "@/lib/tests-service";
import type { Answers } from "@/lib/scoring";
import { completeClinicianRun } from "@/lib/clinician-run";
import { planUsable, sortPlansForUse } from "@/lib/clinician-plans";
import { subscriptionTestCredit } from "@/lib/subscriptions";
import { audit } from "@/lib/audit";
import { notifyLater } from "@/lib/notify";

export type ClinicianSaveResult =
  | { ok: true; id: string }
  | { ok: false; reason: "auth" | "invalid" | "access" | "credit" };

/** متخصص تأییدشده با مراجع و تست مشخص، اجرای یک تست جدید را آغاز می‌کند */
export async function startClinicianTest(form: FormData) {
  const patientId = String(form.get("patientId") ?? "");
  const slug = String(form.get("testSlug") ?? "");
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/panel/tests");

  const profile = await db.clinicianProfile.findUnique({ where: { userId: user.id } });
  if (!profile || profile.status !== "APPROVED") redirect("/clinician/apply");
  if (!(await hasAccess(profile.id, patientId))) redirect("/panel/tests");
  const test = await getVisibleTest(slug);
  if (!test) redirect("/panel/tests");

  const plans = await db.clinicianTestPlan.findMany({ where: { clinicianId: profile.id } });
  const subscriptionCredit = await subscriptionTestCredit(profile.id);
  if (subscriptionCredit.remaining <= 0 && !sortPlansForUse(plans).some((p) => planUsable(p))) {
    redirect("/panel/tests?nocredit=1");
  }

  const run = await db.clinicianTestRun.create({ data: { clinicianId: profile.id, patientId, testSlug: slug } });
  redirect(`/panel/tests/run/${slug}?run=${run.id}`);
}

/**
 * ذخیره‌ی نتیجه در پرونده‌ی مراجع و مصرف اتمیک یک اعتبار.
 * اعتبار تنها زمانی مصرف می‌شود که تست کامل شده و نتیجه ثبت شود؛
 * در صورت هر شکست تراکنش، اعتبار برگردانده می‌شود.
 */
export async function saveClinicianTestResult(runId: string, slug: string, answers: Answers): Promise<ClinicianSaveResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, reason: "auth" };
  const profile = await db.clinicianProfile.findUnique({ where: { userId: user.id } });
  if (!profile || profile.status !== "APPROVED") return { ok: false, reason: "auth" };

  const run = await db.clinicianTestRun.findUnique({ where: { id: runId } });
  if (!run || run.clinicianId !== profile.id || run.testSlug !== slug || run.remoteTokenHash || run.resultId || run.status !== "PENDING") {
    return { ok: false, reason: "invalid" };
  }
  if (!(await hasAccess(profile.id, run.patientId))) return { ok: false, reason: "access" };

  const test = await getVisibleTest(slug);
  if (!test) return { ok: false, reason: "invalid" };
  const saved = await completeClinicianRun(run, test, answers);
  if (!saved.ok) return saved;
  const resultId = saved.id;

  notifyLater(run.patientId, {
    title: "نتیجه‌ی تست در پرونده‌ی شما ثبت شد",
    body: `${test.title} توسط متخصص شما اجرا و نتیجه‌ی آن در پرونده‌ی شما ذخیره شد.`,
    url: `/reports/${resultId}`,
  });
  revalidatePath("/panel/tests");
  revalidatePath(`/panel/patients/${run.patientId}`);
  revalidatePath(`/reports/${resultId}`);
  return { ok: true, id: resultId };
}

/** تفسیر کتبی متخصص بر نتیجه؛ در گزارش رسمی و برای مراجع نمایش داده می‌شود */
export async function saveResultInterpretation(form: FormData) {
  const resultId = String(form.get("resultId") ?? "");
  const body = String(form.get("body") ?? "").trim();
  const user = await getCurrentUser();
  if (!user || body.length < 1 || body.length > 5000) return;

  const profile = await db.clinicianProfile.findUnique({ where: { userId: user.id } });
  if (!profile || profile.status !== "APPROVED") return;
  const result = await db.testResult.findUnique({ where: { id: resultId } });
  if (!result || !(await hasAccess(profile.id, result.userId))) return;

  // تفسیر ثبت‌شده توسط متخصص دیگر بازنویسی نمی‌شود
  const existing = await db.resultInterpretation.findUnique({ where: { resultId } });
  if (existing && existing.clinicianId !== profile.id) return;

  await db.resultInterpretation.upsert({
    where: { resultId },
    create: { resultId, clinicianId: profile.id, body },
    update: { body, clinicianId: profile.id },
  });
  await audit(user.id, "interpretation.save", { targetType: "TestResult", targetId: resultId, patientId: result.userId });
  notifyLater(result.userId, {
    title: "تفسیر متخصص بر نتیجه‌ی تست",
    body: "متخصص شما تفسیر نتیجه‌ی تست را در پرونده‌ی شما ثبت کرد.",
    url: `/reports/${resultId}`,
  });
  revalidatePath(`/reports/${resultId}`);
  revalidatePath(`/panel/patients/${result.userId}`);
}

/** حذف تفسیر توسط همان متخصصی که آن را نوشته است */
export async function removeResultInterpretation(form: FormData) {
  const resultId = String(form.get("resultId") ?? "");
  const user = await getCurrentUser();
  if (!user) return;
  const profile = await db.clinicianProfile.findUnique({ where: { userId: user.id } });
  if (!profile || profile.status !== "APPROVED") return;
  const interpretation = await db.resultInterpretation.findUnique({ where: { resultId } });
  if (!interpretation || interpretation.clinicianId !== profile.id) return;
  await db.resultInterpretation.delete({ where: { resultId } });
  revalidatePath(`/reports/${resultId}`);
}
