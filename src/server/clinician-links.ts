"use server";

import { createHmac } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { issueOtp, verifyOtp } from "@/lib/auth/otp";
import { db } from "@/lib/db";
import { workflowTransaction } from "@/lib/workflow-transaction";
import { normalizeIranMobile, toEnglishDigits } from "@/lib/validation";
import { absoluteUrl } from "@/lib/site";
import { sendOtpSms, sendTextSms } from "@/lib/sms";
import { workflowToken } from "@/lib/workflow-token";
import { findInvitation, findRemoteRun } from "@/lib/clinician-links";
import { activeRunGrant, completeClinicianRun, isRemoteTest } from "@/lib/clinician-run";
import { getVisibleTest } from "@/lib/tests-service";
import { planUsable } from "@/lib/clinician-plans";
import type { Answers } from "@/lib/scoring";
import type { ClinicianSaveResult } from "@/server/clinician-tests";

export type LinkFormState = { error?: string; notice?: string; url?: string; otp?: boolean; accepted?: boolean };

const DAY = 86_400_000;
const INVALID = "این لینک معتبر نیست یا اعتبار آن پایان یافته است.";
const TRY_AGAIN = "ثبت درخواست ممکن نشد. لطفاً دوباره تلاش کنید.";

export async function invitePatient(_: LinkFormState, form: FormData): Promise<LinkFormState> {
  const user = await getCurrentUser();
  const clinician = user && await db.clinicianProfile.findUnique({ where: { userId: user.id } });
  if (!clinician || clinician.status !== "APPROVED") return { error: "دسترسی ندارید." };
  const raw = String(form.get("phone") ?? "");
  const phone = raw.length <= 30 ? normalizeIranMobile(raw) : null;
  if (!phone) return { error: "شماره موبایل معتبر وارد کنید." };
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) return { error: "ارسال دعوت پیامکی در دسترس نیست." };
  if (!process.env.KAVENEGAR_API_KEY || !process.env.KAVENEGAR_SENDER || !process.env.KAVENEGAR_OTP_TEMPLATE) {
    return { error: "ارسال دعوت پیامکی در دسترس نیست." };
  }

  const phoneHash = createHmac("sha256", secret).update(`patient-invitation:${phone}`).digest("hex");
  const { token, tokenHash } = workflowToken();
  const now = new Date();
  const recent = { gt: new Date(now.getTime() - DAY) };
  try {
    const invitation = await workflowTransaction(async (tx) => {
      // پاک کردن شماره‌های منقضی و سریال کردن بررسی سقف ارسال و صدور دعوت.
      await tx.patientInvitation.updateMany({ where: { expiresAt: { lte: now }, phone: { not: null } }, data: { phone: null } });
      await tx.patientInvitation.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - 7 * DAY) } } });
      if (!await tx.clinicianProfile.findFirst({ where: { id: clinician.id, status: "APPROVED" }, select: { id: true } })) return null;
      const sent = await tx.patientInvitation.count({ where: { clinicianId: clinician.id, createdAt: recent } });
      const received = await tx.patientInvitation.count({ where: { phoneHash, createdAt: recent } });
      if (sent >= 15 || received >= 3) return null;
      return tx.patientInvitation.create({
        data: { clinicianId: clinician.id, tokenHash, phone, phoneHash, expiresAt: new Date(now.getTime() + DAY) },
        select: { id: true },
      });
    });
    if (!invitation) return { error: "سقف ارسال دعوت رسیده است. فردا دوباره تلاش کنید." };
    const sent = await sendTextSms(phone, `مایندمتر | برای بررسی درخواست اشتراک پرونده، این لینک را باز کنید. اعتبار: ۲۴ ساعت.\n${absoluteUrl(`/care/invite/${token}`)}`, { sensitive: true });
    if (!sent) {
      await db.patientInvitation.update({ where: { id: invitation.id }, data: { expiresAt: new Date(), phone: null } });
      return { error: "ارسال پیامک انجام نشد." };
    }
    return { notice: "دعوت پیامکی ارسال شد. دسترسی پس از تأیید مراجع فعال می‌شود." };
  } catch {
    return { error: TRY_AGAIN };
  }
}

export async function respondToInvitation(token: string, _: LinkFormState, form: FormData): Promise<LinkFormState> {
  const user = await getCurrentUser();
  const invitation = user && await findInvitation(token);
  if (!user || !invitation?.phone || invitation.clinician.userId === user.id) return { error: INVALID };
  const phone = invitation.phone;
  const owner = await db.user.findUnique({ where: { phone }, select: { id: true } });
  if ((owner && owner.id !== user.id) || (user.phone && user.phone !== phone)) {
    return { error: "برای پذیرش دعوت، با حساب مربوط به شمارهٔ دعوت‌شده وارد شوید." };
  }

  try {
    if (form.get("intent") === "otp") {
      const issued = await issueOtp(phone, "invitation");
      if (!issued.ok) return { otp: Boolean(issued.retryAfter), error: issued.error };
      await sendOtpSms(phone, issued.code);
      return { otp: true, notice: "کد تأیید به شمارهٔ دعوت‌شده پیامک شد." };
    }
    if (form.get("consent") !== "yes") return { otp: true, error: "برای پذیرش دعوت، رضایت خود را تأیید کنید." };
    const code = toEnglishDigits(String(form.get("code") ?? "")).trim();
    if (!/^\d{4,6}$/.test(code)) return { otp: true, error: "کد تأیید را وارد کنید." };
    const verified = await verifyOtp(phone, code, "invitation");
    if (!verified.ok) return { otp: true, error: verified.error };
    const accepted = await workflowTransaction(async (tx) => {
      const now = new Date();
      const claim = await tx.patientInvitation.updateMany({
        where: { id: invitation.id, phone, acceptedAt: null, expiresAt: { gt: now }, clinician: { status: "APPROVED" } },
        data: { acceptedAt: now, phone: null },
      });
      if (!claim.count) return false;

      const bound = await tx.user.updateMany({
        where: { id: user.id, OR: [{ phone }, { phone: null }] },
        data: { phone },
      });
      if (!bound.count) throw new Error("phone-changed");
      const clinicianId = invitation.clinicianId;
      await tx.accessGrant.upsert({
        where: { patientId_clinicianId: { patientId: user.id, clinicianId } },
        create: { patientId: user.id, clinicianId, createdAt: now },
        update: {},
      });
      await tx.accessGrant.updateMany({
        where: { patientId: user.id, clinicianId, revokedAt: { not: null } },
        data: { revokedAt: null, createdAt: now },
      });
      await tx.auditLog.create({
        data: {
          actorId: user.id, action: "access.invitation.accept", targetType: "ClinicianProfile",
          targetId: clinicianId, patientId: user.id, meta: JSON.stringify({ consentVersion: 1 }),
        },
      });
      return true;
    });
    if (!accepted) return { error: INVALID };
    revalidatePath("/my-results");
    revalidatePath("/panel");
    return { accepted: true, notice: "رضایت شما ثبت شد و دسترسی متخصص به پرونده فعال است." };
  } catch {
    return { otp: true, error: TRY_AGAIN };
  }
}

export async function createRemoteTest(_: LinkFormState, form: FormData): Promise<LinkFormState> {
  const user = await getCurrentUser();
  const profile = user && await db.clinicianProfile.findUnique({ where: { userId: user.id } });
  if (!profile || profile.status !== "APPROVED") return { error: "دسترسی ندارید." };
  const patientId = String(form.get("patientId") ?? "");
  const test = await getVisibleTest(String(form.get("testSlug") ?? ""));
  if (!test || !isRemoteTest(test)) return { error: "این آزمون برای ارسال از راه دور در دسترس نیست." };
  const hours = Number(form.get("hours"));
  if (![24, 72, 168].includes(hours)) return { error: "مدت اعتبار لینک را انتخاب کنید." };
  const grant = await db.accessGrant.findUnique({ where: { patientId_clinicianId: { patientId, clinicianId: profile.id } } });
  if (!grant || grant.revokedAt) return { error: "دسترسی به پروندهٔ مراجع فعال نیست." };
  const plans = await db.clinicianTestPlan.findMany({ where: { clinicianId: profile.id, status: "ACTIVE" } });
  if (!plans.some((plan) => planUsable(plan))) return { error: "اعتبار کافی برای اجرای آزمون ندارید." };
  const { token, tokenHash } = workflowToken();
  const expiresAt = new Date(Date.now() + hours * 3_600_000);
  const sendSms = form.get("sms") === "yes";
  const created = await workflowTransaction(async (tx) => {
    const run = await tx.clinicianTestRun.create({
      data: {
        clinicianId: profile.id, patientId, testSlug: test.slug, remoteTokenHash: tokenHash,
        remoteExpiresAt: expiresAt, remoteGrantAt: grant.createdAt,
      },
      select: { id: true },
    });
    const stillGranted = await tx.accessGrant.findFirst({
      where: { id: grant.id, createdAt: grant.createdAt, revokedAt: null, clinician: { status: "APPROVED" } },
      select: { patient: { select: { phone: true } } },
    });
    if (!stillGranted) {
      await tx.clinicianTestRun.delete({ where: { id: run.id } });
      return null;
    }
    const dailyRuns = sendSms && await tx.clinicianTestRun.count({
      where: { patientId, remoteTokenHash: { not: null }, createdAt: { gt: new Date(Date.now() - DAY) } },
    });
    return { phone: sendSms && dailyRuns && dailyRuns <= 3 ? stillGranted.patient.phone : null };
  }).catch(() => null);
  if (!created) return { error: TRY_AGAIN };
  revalidatePath(`/panel/patients/${patientId}`);
  const url = absoluteUrl(`/care/test/${token}`);
  if (sendSms) {
    const sent = created.phone && await sendTextSms(created.phone, `مایندمتر | پیام جدیدی در حساب شماست. برای مشاهده وارد شوید.\n${url}`, { sensitive: true });
    if (sent) return { url, notice: "لینک برای مراجع پیامک شد." };
    return { url, error: "پیامک ارسال نشد. می‌توانید لینک را کپی کنید و برای مراجع بفرستید." };
  }
  return { url, notice: "لینک آمادهٔ ارسال به مراجع است." };
}

export async function cancelRemoteTest(form: FormData) {
  const user = await getCurrentUser();
  if (!user) return;
  const run = await db.clinicianTestRun.findFirst({
    where: {
      id: String(form.get("runId") ?? ""), remoteTokenHash: { not: null }, status: "PENDING",
      clinician: { userId: user.id, status: "APPROVED" },
    },
  });
  if (!run) return;
  await db.clinicianTestRun.updateMany({
    where: { id: run.id, status: "PENDING" },
    data: { status: "CANCELLED" },
  });
  revalidatePath(`/panel/patients/${run.patientId}`);
}

export async function submitRemoteTest(token: string, answers: Answers): Promise<ClinicianSaveResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, reason: "auth" };
  const run = await findRemoteRun(token, user.id);
  if (!run) return { ok: false, reason: "invalid" };
  if (run.status === "DONE" && run.resultId) return { ok: true, id: run.resultId };
  if (run.status !== "PENDING") return { ok: false, reason: "invalid" };
  const grant = await activeRunGrant(run);
  if (!grant || grant.revokedAt || grant.createdAt.getTime() !== run.remoteGrantAt?.getTime()) {
    return { ok: false, reason: "access" };
  }
  const test = await getVisibleTest(run.testSlug);
  if (!test || !isRemoteTest(test)) return { ok: false, reason: "invalid" };
  const saved = await completeClinicianRun(run, test, answers);
  if (saved.ok) {
    revalidatePath("/my-results");
    revalidatePath("/panel/tests");
    revalidatePath(`/panel/patients/${run.patientId}`);
  } else {
    const completed = await findRemoteRun(token, user.id);
    if (completed?.status === "DONE" && completed.resultId) return { ok: true, id: completed.resultId };
  }
  return saved;
}
