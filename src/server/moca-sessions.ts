"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { ageFrom } from "@/lib/jalali";
import { canAccessMocaSession } from "@/lib/moca/access";
import { resolveMocaActor } from "@/lib/moca/access.server";
import { clinicalModeMissingRequirements, resolveMocaFeatureFlags } from "@/lib/moca/feature-flags";
import { assertMocaTransition, type MocaSessionStatus } from "@/lib/moca/state-machine";
import type { MocaAdministrationMode } from "@/lib/moca/types";

function trimmed(form: FormData, key: string, max = 500) {
  return String(form.get(key) ?? "").trim().slice(0, max);
}

function panelBack(params: Record<string, string> = {}): never {
  const query = new URLSearchParams(params).toString();
  redirect(query ? `/panel/moca?${query}` : "/panel/moca");
}

/**
 * ایجاد جلسه‌ی MoCA از پنل متخصص.
 * حالت‌های بالینی پشت پرچم‌های فاز ۵ قفل‌اند؛ حالت نمایشی با نسخه‌ی DEMO_ONLY ساخته می‌شود.
 * بیمار باید برای متخصص دسترسی فعال داشته باشد (یا کاربر مدیر باشد).
 */
export async function createMocaSessionAction(form: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/panel/moca");
  const isAdmin = user.role === "ADMIN";
  const profile = isAdmin
    ? null
    : await db.clinicianProfile.findUnique({ where: { userId: user.id }, select: { id: true, status: true } });
  if (!isAdmin && profile?.status !== "APPROVED") {
    redirect("/panel/moca?error=" + encodeURIComponent("برای ایجاد جلسه‌ی موکا پروفایل متخصص تأییدشده لازم است."));
  }

  const patientId = trimmed(form, "patientId", 80);
  const modeRaw = trimmed(form, "administrationMode", 30);
  const mode: MocaAdministrationMode =
    modeRaw === "SPECIALIST" || modeRaw === "AI_SUPERVISED" ? modeRaw : "RESEARCH_DEMO";
  const consentGranted = form.get("consentGranted") === "on";
  const educationRaw = Number(trimmed(form, "educationYears", 6));
  const educationYears =
    Number.isInteger(educationRaw) && educationRaw >= 0 && educationRaw <= 40 ? educationRaw : null;

  const patient = await db.user.findUnique({
    where: { id: patientId },
    select: { id: true, birthDate: true },
  });
  if (!patient) panelBack({ error: "مراجع یافت نشد." });

  if (!isAdmin && profile) {
    const grant = await db.accessGrant.findFirst({
      where: { clinicianId: profile.id, patientId, revokedAt: null },
      select: { id: true },
    });
    if (!grant) panelBack({ error: "این مراجع به شما دسترسی فعال ندارد." });
  }

  const flags = resolveMocaFeatureFlags();
  const isClinicalMode = mode !== "RESEARCH_DEMO";
  if (isClinicalMode && !flags.clinicalModeEnabled) {
    panelBack({
      error: `حالت بالینی تا احراز الزامات فعال نیست: ${clinicalModeMissingRequirements(flags).join(" ")}`,
    });
  }
  if (isClinicalMode && !consentGranted) {
    panelBack({ error: "برای اجرای بالینی، ثبت رضایت آگاهانه الزامی است." });
  }

  const version = isClinicalMode
    ? await db.mocaAssessmentVersion.findFirst({
        where: { approvedForClinicalUse: true, isActive: true },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      })
    : await db.mocaAssessmentVersion.findFirst({
        where: { licenseStatus: "DEMO_ONLY" },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });
  if (!version) {
    panelBack({ error: "نسخه‌ی محتوای مناسب یافت نشد؛ ابتدا seed موکا را اجرا کنید." });
  }

  const age = patient.birthDate ? ageFrom(patient.birthDate) : null;
  const status = consentGranted ? "READY" : "CONSENT_PENDING";
  const session = await db.mocaSession.create({
    data: {
      patientId,
      specialistId: user.id,
      versionId: version.id,
      age,
      educationYears,
      administrationMode: mode,
      consentStatus: consentGranted ? "GRANTED" : "PENDING",
      consentAt: consentGranted ? new Date() : null,
      status,
    },
    select: { id: true },
  });
  await db.mocaReviewLog.create({
    data: { sessionId: session.id, actorId: user.id, action: "CREATE", fromStatus: "CREATED", toStatus: status, note: `mode=${mode}` },
  });
  await audit(user.id, "moca.session.create", {
    targetType: "MocaSession",
    targetId: session.id,
    meta: { mode, consentGranted },
  });
  revalidatePath("/panel/moca");
  redirect(`/speech/moca/run/${session.id}`);
}

/** لغو رضایت: جلسه لغو و ضبط‌های بعدی مسدود می‌شوند (مسیر /api/moca/recordings رضایت می‌خواهد). */
export async function revokeMocaConsentAction(form: FormData) {
  const sessionId = trimmed(form, "sessionId", 80);
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/moca/history");
  const session = await db.mocaSession.findUnique({
    where: { id: sessionId },
    select: { id: true, patientId: true, specialistId: true, status: true },
  });
  if (!session) redirect("/moca/history?error=" + encodeURIComponent("جلسه یافت نشد."));
  const allowed =
    user.role === "ADMIN" ||
    canAccessMocaSession(await resolveMocaActor(user), session);
  if (!allowed) redirect("/moca/history?error=" + encodeURIComponent("دسترسی به این جلسه ندارید."));
  if (session.status === "FINALIZED") {
    redirect(`/speech/moca/review?session=${sessionId}&error=${encodeURIComponent("جلسه‌ی نهایی‌شده قابل لغو نیست.")}`);
  }
  try {
    assertMocaTransition(session.status as MocaSessionStatus, "CANCELLED");
  } catch {
    redirect(`/speech/moca/review?session=${sessionId}&error=` + encodeURIComponent("این جلسه در وضعیت فعلی قابل لغو نیست."));
  }
  await db.$transaction([
    db.mocaSession.update({ where: { id: sessionId }, data: { consentStatus: "WITHDRAWN", status: "CANCELLED" } }),
    db.mocaReviewLog.create({
      data: { sessionId, actorId: user.id, action: "CONSENT_REVOKE", fromStatus: session.status, toStatus: "CANCELLED" },
    }),
  ]);
  await audit(user.id, "moca.session.revoke", { targetType: "MocaSession", targetId: sessionId });
  revalidatePath("/speech/moca/review");
  revalidatePath("/moca/history");
  redirect("/moca/history?ok=" + encodeURIComponent("رضایت لغو و جلسه بسته شد."));
}

/** نگه‌داری قانونی/پژوهشی: ضبط‌های این جلسه از پاک‌سازی دوره‌ای معاف‌اند. */
export async function setMocaRetentionHoldAction(form: FormData) {
  const sessionId = trimmed(form, "sessionId", 80);
  const hold = form.get("retentionHold") === "true";
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/speech/moca/validation");
  if (user.role !== "ADMIN") {
    redirect("/speech/moca/validation?error=" + encodeURIComponent("فقط مدیر می‌تواند نگه‌داری را تغییر دهد."));
  }
  const existing = await db.mocaSession.findUnique({ where: { id: sessionId }, select: { id: true } });
  if (!existing) {
    redirect("/speech/moca/validation?error=" + encodeURIComponent("جلسه یافت نشد؛ نگه‌داری تغییر نکرد."));
  }
  await db.mocaSession.update({ where: { id: sessionId }, data: { retentionHold: hold } });
  await audit(user.id, "moca.retention.update", { targetType: "MocaSession", targetId: sessionId, meta: { retentionHold: hold } });
  revalidatePath("/speech/moca/validation");
  redirect("/speech/moca/validation?ok=" + encodeURIComponent("وضعیت نگه‌داری به‌روزرسانی شد."));
}
