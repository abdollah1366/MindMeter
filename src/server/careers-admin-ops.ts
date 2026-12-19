"use server";

/**
 * اکشن‌های سروری پنل مدیریت همکاری — مصاحبه، ارزیابی عملی و دوره‌ی آزمایشی.
 * قواعد: زمان آینده، عدم رد خودکار، ثبت تاریخچه‌ی کامل و صف اعلان‌ها.
 */

import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdminModule } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { toEnglishDigits } from "@/lib/validation";
import { isTerminalApplicationStatus, normalizeApplicationStatus } from "@/lib/careers/status";
import {
  INTERVIEW_CRITERIA,
  INTERVIEW_TYPE_LABEL,
  MAX_TRIAL_DAYS,
  MIN_TRIAL_DAYS,
  type AdminActionState,
} from "@/lib/careers/admin";
import { adminDisplayName, getTrialDefaultDays } from "@/lib/careers/admin.server";
import {
  AdminActionError,
  DAY_MS,
  actionError,
  isHttpUrl,
  revalidateCareersAdmin,
  str,
  transitionApplicationCore,
} from "@/lib/careers/admin-transitions.server";
import { careerAudit } from "@/lib/careers/server";
import { enqueueCareerNotification } from "@/lib/careers/notifications.server";

const APP_SELECT = {
  id: true,
  status: true,
  userId: true,
  positionId: true,
  phone: true,
  fullName: true,
  trackingCode: true,
  position: { select: { title: true } },
} as const;

function assertActiveApplication(statusRaw: string, message: string): void {
  const status = normalizeApplicationStatus(statusRaw);
  if (status === "DRAFT" || isTerminalApplicationStatus(status)) throw new AdminActionError(message);
}

// ───────────────────────────── مصاحبه‌ها ─────────────────────────────

export async function scheduleInterviewAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const applicationId = str(form, "applicationId");
    const app = await db.jobApplication.findUnique({ where: { id: applicationId }, select: APP_SELECT });
    if (!app) throw new AdminActionError("درخواست موردنظر پیدا نشد.");
    assertActiveApplication(app.status, "درخواست در وضعیت پایانی یا پیش‌نویس است؛ ابتدا وضعیت آن را به یک مرحله‌ی فعال برگردانید.");
    const fromStatus = normalizeApplicationStatus(app.status);

    const rawAt = str(form, "scheduledAt");
    const scheduledAt = new Date(rawAt);
    if (!rawAt || !rawAt.includes("T") || !Number.isFinite(scheduledAt.getTime())) {
      throw new AdminActionError("تاریخ و ساعت مصاحبه را کامل وارد کنید.");
    }
    const now = new Date();
    if (scheduledAt.getTime() < now.getTime() - 5 * 60_000) throw new AdminActionError("زمان مصاحبه نمی‌تواند در گذشته باشد.");
    if (scheduledAt.getTime() > now.getTime() + 366 * DAY_MS) throw new AdminActionError("زمان مصاحبه بیش از یک سال آینده مجاز نیست.");

    const type = str(form, "type");
    if (!["ONLINE", "PHONE", "IN_PERSON"].includes(type)) throw new AdminActionError("نوع مصاحبه (آنلاین، تلفنی یا حضوری) را انتخاب کنید.");
    const durationRaw = toEnglishDigits(str(form, "durationMin")).trim();
    const durationMin = durationRaw ? Number(durationRaw) : 45;
    if (!Number.isInteger(durationMin) || durationMin < 15 || durationMin > 240) {
      throw new AdminActionError("مدت مصاحبه باید عدد صحیح بین ۱۵ تا ۲۴۰ دقیقه باشد.");
    }
    const interviewerName = str(form, "interviewerName");
    if (interviewerName.length < 2 || interviewerName.length > 100) throw new AdminActionError("نام مصاحبه‌گر باید بین ۲ تا ۱۰۰ نویسه باشد.");
    const interviewerId = str(form, "interviewerId").slice(0, 60) || null;
    const onlineLinkRaw = str(form, "onlineLink");
    const location = str(form, "location").slice(0, 300);
    let onlineLink: string | null = null;
    if (type === "ONLINE") {
      if (!isHttpUrl(onlineLinkRaw)) throw new AdminActionError("برای مصاحبه‌ی آنلاین، پیوند معتبر با http یا https وارد کنید.");
      onlineLink = onlineLinkRaw;
    } else if (type === "IN_PERSON" && location.length < 2) {
      throw new AdminActionError("برای مصاحبه‌ی حضوری، نشانی محل برگزاری را وارد کنید.");
    }
    const questions = str(form, "questions")
      .split(/\r?\n/)
      .map((line) => line.trim().slice(0, 300))
      .filter(Boolean)
      .slice(0, 20);

    const adminName = adminDisplayName(admin);
    let interview: { id: string };
    try {
      interview = await db.$transaction(async (tx) => {
        const row = await tx.careerInterview.create({
          data: {
            applicationId,
            scheduledAt,
            durationMin,
            type,
            interviewerId,
            interviewerName,
            onlineLink,
            location: type === "IN_PERSON" ? location : null,
            status: "SCHEDULED",
            questionsJson: JSON.stringify(questions),
            invitationSentAt: now,
          },
          select: { id: true },
        });
        if (fromStatus !== "AWAITING_INTERVIEW") {
          await tx.jobApplication.update({
            where: { id: applicationId },
            data: {
              status: "AWAITING_INTERVIEW",
              activeSlot: app.userId && app.positionId ? `${app.userId}:${app.positionId}` : null,
            },
          });
          await tx.careerStatusHistory.create({
            data: {
              applicationId,
              fromStatus,
              toStatus: "AWAITING_INTERVIEW",
              changedById: admin.id,
              changedByName: adminName,
              note: `مصاحبه (${INTERVIEW_TYPE_LABEL[type] ?? type}) زمان‌بندی شد و دعوت‌نامه در صف ارسال قرار گرفت.`,
              visibleToApplicant: true,
            },
          });
        }
        return row;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AdminActionError("امکان تغییر وضعیت به «در انتظار مصاحبه» نیست؛ برای این متقاضی در همین موقعیت درخواست فعال دیگری وجود دارد.");
      }
      throw error;
    }

    await enqueueCareerNotification({
      applicationId,
      userId: app.userId,
      templateKey: "INTERVIEW_INVITATION",
      dedupeKey: `interview:${interview.id}:invitation`,
      recipientPhone: app.phone,
      payload: {
        name: app.fullName,
        positionTitle: app.position?.title ?? "",
        trackingCode: app.trackingCode ?? undefined,
        scheduledAt,
        note: `نوع مصاحبه: ${INTERVIEW_TYPE_LABEL[type] ?? type}`,
        link: "/careers/my",
      },
    });
    await audit(admin.id, "career.interview.schedule", {
      targetType: "CareerInterview",
      targetId: interview.id,
      meta: { applicationId, type, durationMin },
    });
    await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "interview.schedule", entityType: "CareerInterview", entityId: interview.id, applicationId, meta: { type } });
    revalidateCareersAdmin();
    return { ok: true, message: "مصاحبه زمان‌بندی شد، وضعیت درخواست به «در انتظار مصاحبه» رفت و دعوت‌نامه در صف ارسال ثبت شد." };
  } catch (error) {
    return actionError(error, "زمان‌بندی مصاحبه ناموفق بود.");
  }
}

export async function sendInterviewReminderAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const interviewId = str(form, "interviewId");
    const applicationId = str(form, "applicationId");
    const interview = await db.careerInterview.findFirst({
      where: { id: interviewId, applicationId },
      include: {
        application: {
          select: { userId: true, phone: true, fullName: true, trackingCode: true, position: { select: { title: true } } },
        },
      },
    });
    if (!interview) throw new AdminActionError("مصاحبه پیدا نشد یا به این درخواست تعلق ندارد.");
    if (interview.status !== "SCHEDULED") throw new AdminActionError("یادآوری فقط برای مصاحبه‌ی زمان‌بندی‌شده (برگزارنشده) ممکن است.");
    if (interview.scheduledAt.getTime() <= Date.now()) throw new AdminActionError("زمان این مصاحبه گذشته است؛ یادآوری ارسال نمی‌شود.");
    const dedupeKey = `interview:${interview.id}:reminder`;
    const existing = await db.careerNotification.findUnique({ where: { dedupeKey }, select: { id: true } });
    if (existing) {
      revalidateCareersAdmin();
      return { ok: true, message: "یادآوری این مصاحبه قبلاً در صف ثبت شده است؛ اعلان تکراری ساخته نشد." };
    }
    const created = await enqueueCareerNotification({
      applicationId,
      userId: interview.application.userId,
      templateKey: "INTERVIEW_REMINDER",
      dedupeKey,
      recipientPhone: interview.application.phone,
      payload: {
        name: interview.application.fullName,
        positionTitle: interview.application.position?.title ?? "",
        trackingCode: interview.application.trackingCode ?? undefined,
        scheduledAt: interview.scheduledAt,
        link: "/careers/my",
      },
    });
    if (!created) throw new AdminActionError("ثبت یادآوری در صف اعلان‌ها ناموفق بود.");
    await db.careerInterview.update({ where: { id: interview.id }, data: { reminderSentAt: new Date() } });
    await audit(admin.id, "career.interview.reminder", { targetType: "CareerInterview", targetId: interview.id, meta: { applicationId } });
    await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "interview.reminder", entityType: "CareerInterview", entityId: interview.id, applicationId });
    revalidateCareersAdmin();
    return { ok: true, message: "یادآوری مصاحبه با کلید یکتا در صف ارسال ثبت شد." };
  } catch (error) {
    return actionError(error, "ثبت یادآوری مصاحبه ناموفق بود.");
  }
}

export async function recordInterviewResultAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const interviewId = str(form, "interviewId");
    const applicationId = str(form, "applicationId");
    const interview = await db.careerInterview.findFirst({
      where: { id: interviewId, applicationId },
      include: { application: { select: APP_SELECT } },
    });
    if (!interview) throw new AdminActionError("مصاحبه پیدا نشد یا به این درخواست تعلق ندارد.");
    if (interview.status === "CANCELLED") throw new AdminActionError("این مصاحبه لغو شده است و ثبت نتیجه برای آن مجاز نیست.");
    const scores: Record<string, number> = {};
    for (const c of INTERVIEW_CRITERIA) {
      const raw = toEnglishDigits(str(form, `score_${c.key}`)).trim();
      const n = Number(raw);
      if (!/^\d+$/.test(raw) || !Number.isInteger(n) || n < 1 || n > 5) {
        throw new AdminActionError(`امتیاز معیار «${c.label}» باید عدد صحیح ۱ تا ۵ باشد.`);
      }
      scores[c.key] = n;
    }
    const outcome = str(form, "outcome");
    if (!["CONTINUE", "HOLD", "NOT_CONTINUE"].includes(outcome)) {
      throw new AdminActionError("نتیجه‌ی مصاحبه را انتخاب کنید (ادامه، نگه‌داشت یا عدم ادامه).");
    }
    const notes = str(form, "notes");
    if (notes.length > 4000) throw new AdminActionError("یادداشت مصاحبه حداکثر ۴۰۰۰ نویسه است.");
    if (outcome === "NOT_CONTINUE" && notes.length < 10) {
      throw new AdminActionError("برای ثبت نتیجه‌ی «عدم ادامه»، توضیح مستند حداقل ۱۰ نویسه‌ای بنویسید.");
    }
    const app = interview.application;
    const fromStatus = normalizeApplicationStatus(app.status);
    if (fromStatus === "DRAFT" || isTerminalApplicationStatus(fromStatus)) {
      throw new AdminActionError("درخواست در وضعیت پایانی یا پیش‌نویس است؛ ثبت نتیجه‌ی مصاحبه برای آن مجاز نیست.");
    }
    const adminName = adminDisplayName(admin);
    const writeResult = async (tx: Prisma.TransactionClient) => {
      for (const c of INTERVIEW_CRITERIA) {
        await tx.careerInterviewEvaluation.upsert({
          where: { interviewId_criterionKey: { interviewId: interview.id, criterionKey: c.key } },
          create: { interviewId: interview.id, criterionKey: c.key, criterionLabel: c.label, score: scores[c.key], maxScore: 5, note: null },
          update: { criterionLabel: c.label, score: scores[c.key], maxScore: 5 },
        });
      }
      await tx.careerInterview.update({
        where: { id: interview.id },
        data: { status: "COMPLETED", outcome, notes: notes || null },
      });
    };
    if (fromStatus === "INTERVIEW_COMPLETED") {
      await db.$transaction(writeResult);
    } else {
      await transitionApplicationCore({
        app,
        toStatus: "INTERVIEW_COMPLETED",
        note: notes || "نتیجه‌ی مصاحبه ثبت شد.",
        actor: { id: admin.id, name: adminName, role: admin.role },
        notify: true,
        visibleToApplicant: true,
        withinTx: writeResult,
      });
    }
    if (fromStatus === "INTERVIEW_COMPLETED") revalidateCareersAdmin();
    await audit(admin.id, "career.interview.result", { targetType: "CareerInterview", targetId: interview.id, meta: { applicationId, outcome } });
    await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "interview.result", entityType: "CareerInterview", entityId: interview.id, applicationId, meta: { outcome } });
    return { ok: true, message: "نتیجه و معیارهای مصاحبه ثبت شد؛ وضعیت درخواست به «مصاحبه انجام‌شده» رفت. هیچ رد خودکاری بر اساس نتیجه انجام نشد." };
  } catch (error) {
    return actionError(error, "ثبت نتیجه‌ی مصاحبه ناموفق بود.");
  }
}

// ───────────────────────────── ارزیابی عملی ─────────────────────────────

export async function schedulePracticalAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const applicationId = str(form, "applicationId");
    const app = await db.jobApplication.findUnique({ where: { id: applicationId }, select: APP_SELECT });
    if (!app) throw new AdminActionError("درخواست موردنظر پیدا نشد.");
    assertActiveApplication(app.status, "درخواست در وضعیت پایانی یا پیش‌نویس است؛ امکان تعریف ارزیابی عملی نیست.");
    const fromStatus = normalizeApplicationStatus(app.status);
    const title = str(form, "title");
    if (title.length < 3 || title.length > 160) throw new AdminActionError("عنوان ارزیابی عملی باید بین ۳ تا ۱۶۰ نویسه باشد.");
    const instructions = str(form, "instructions").slice(0, 3000);
    const rawAt = str(form, "scheduledAt");
    let scheduledAt: Date | null = null;
    if (rawAt) {
      scheduledAt = new Date(rawAt);
      if (!rawAt.includes("T") || !Number.isFinite(scheduledAt.getTime())) throw new AdminActionError("زمان ارزیابی عملی معتبر نیست.");
      const nowMs = Date.now();
      if (scheduledAt.getTime() < nowMs - 5 * 60_000) throw new AdminActionError("زمان ارزیابی عملی نمی‌تواند در گذشته باشد.");
      if (scheduledAt.getTime() > nowMs + 366 * DAY_MS) throw new AdminActionError("زمان ارزیابی عملی بیش از یک سال آینده مجاز نیست.");
    }
    const adminName = adminDisplayName(admin);
    let practical: { id: string };
    try {
      practical = await db.$transaction(async (tx) => {
        const row = await tx.careerPracticalAssessment.create({
          data: {
            applicationId,
            title,
            instructions,
            scheduledAt,
            status: scheduledAt ? "SCHEDULED" : "INVITED",
          },
          select: { id: true },
        });
        if (fromStatus !== "PRACTICAL_INVITED") {
          await tx.jobApplication.update({
            where: { id: applicationId },
            data: {
              status: "PRACTICAL_INVITED",
              activeSlot: app.userId && app.positionId ? `${app.userId}:${app.positionId}` : null,
            },
          });
          await tx.careerStatusHistory.create({
            data: {
              applicationId,
              fromStatus,
              toStatus: "PRACTICAL_INVITED",
              changedById: admin.id,
              changedByName: adminName,
              note: "ارزیابی عملی برای متقاضی تعریف شد و دعوت‌نامه در صف ارسال قرار گرفت.",
              visibleToApplicant: true,
            },
          });
        }
        return row;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AdminActionError("امکان تغییر وضعیت به «دعوت به ارزیابی عملی» نیست؛ برای این متقاضی در همین موقعیت درخواست فعال دیگری وجود دارد.");
      }
      throw error;
    }
    await enqueueCareerNotification({
      applicationId,
      userId: app.userId,
      templateKey: "PRACTICAL_INVITATION",
      dedupeKey: `practical:${practical.id}:invitation`,
      recipientPhone: app.phone,
      payload: {
        name: app.fullName,
        positionTitle: app.position?.title ?? "",
        trackingCode: app.trackingCode ?? undefined,
        scheduledAt: scheduledAt ?? undefined,
        note: `عنوان ارزیابی: ${title}`,
        link: "/careers/my",
      },
    });
    await audit(admin.id, "career.practical.schedule", { targetType: "CareerPracticalAssessment", targetId: practical.id, meta: { applicationId } });
    await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "practical.schedule", entityType: "CareerPracticalAssessment", entityId: practical.id, applicationId });
    revalidateCareersAdmin();
    return { ok: true, message: "ارزیابی عملی ثبت شد، وضعیت درخواست به «دعوت به ارزیابی عملی» رفت و دعوت‌نامه در صف ارسال قرار گرفت." };
  } catch (error) {
    return actionError(error, "ثبت ارزیابی عملی ناموفق بود.");
  }
}

export async function recordPracticalResultAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const practicalId = str(form, "practicalId");
    const applicationId = str(form, "applicationId");
    const practical = await db.careerPracticalAssessment.findFirst({ where: { id: practicalId, applicationId } });
    if (!practical) throw new AdminActionError("ارزیابی عملی پیدا نشد یا به این درخواست تعلق ندارد.");
    if (practical.status === "CANCELLED") throw new AdminActionError("این ارزیابی عملی لغو شده است.");
    const scoreRaw = toEnglishDigits(str(form, "resultScore")).trim();
    const score = Number(scoreRaw);
    if (!/^\d+(?:\.\d+)?$/.test(scoreRaw) || !Number.isFinite(score) || score < 0 || score > 100) {
      throw new AdminActionError("امتیاز ارزیابی عملی باید عددی بین ۰ تا ۱۰۰ باشد.");
    }
    const resultNote = str(form, "resultNote");
    if (resultNote.length < 5 || resultNote.length > 2000) throw new AdminActionError("توضیح نتیجه‌ی ارزیابی عملی باید بین ۵ تا ۲۰۰۰ نویسه باشد.");
    await db.careerPracticalAssessment.update({
      where: { id: practical.id },
      data: {
        resultScore: Math.round(score * 100) / 100,
        resultNote,
        reviewerId: admin.id,
        completedAt: new Date(),
        status: "COMPLETED",
      },
    });
    await audit(admin.id, "career.practical.result", { targetType: "CareerPracticalAssessment", targetId: practical.id, meta: { applicationId } });
    await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "practical.result", entityType: "CareerPracticalAssessment", entityId: practical.id, applicationId });
    revalidateCareersAdmin();
    return { ok: true, message: "نتیجه‌ی ارزیابی عملی ثبت شد؛ وضعیت درخواست به‌صورت خودکار تغییر نکرد و نیازمند تصمیم انسانی است." };
  } catch (error) {
    return actionError(error, "ثبت نتیجه‌ی ارزیابی عملی ناموفق بود.");
  }
}

// ───────────────────────────── دوره‌ی آزمایشی ─────────────────────────────

export async function createTrialAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const applicationId = str(form, "applicationId");
    const app = await db.jobApplication.findUnique({ where: { id: applicationId }, select: APP_SELECT });
    if (!app) throw new AdminActionError("درخواست موردنظر پیدا نشد.");
    assertActiveApplication(app.status, "درخواست در وضعیت پایانی یا پیش‌نویس است؛ امکان تعریف دوره‌ی آزمایشی نیست.");
    const fromStatus = normalizeApplicationStatus(app.status);
    const existingActive = await db.careerTrialPeriod.count({ where: { applicationId, status: { in: ["PLANNED", "ACTIVE"] } } });
    if (existingActive > 0) throw new AdminActionError("برای این درخواست یک دوره‌ی آزمایشی برنامه‌ریزی‌شده یا فعال وجود دارد؛ ابتدا آن را تکمیل کنید.");

    const daysRaw = toEnglishDigits(str(form, "days")).trim();
    let days: number;
    if (!daysRaw) {
      days = await getTrialDefaultDays();
    } else {
      if (!/^\d+$/.test(daysRaw)) throw new AdminActionError("مدت دوره‌ی آزمایشی باید عدد صحیح بین ۱ تا ۳۰ روز باشد.");
      days = Number(daysRaw);
      if (!Number.isInteger(days) || days < MIN_TRIAL_DAYS || days > MAX_TRIAL_DAYS) {
        throw new AdminActionError("مدت دوره‌ی آزمایشی باید بین ۱ تا ۳۰ روز باشد.");
      }
    }
    const rawStart = str(form, "startDate");
    const startDate = new Date(rawStart);
    if (!rawStart || !Number.isFinite(startDate.getTime())) throw new AdminActionError("تاریخ شروع دوره‌ی آزمایشی را وارد کنید.");
    if (startDate.getTime() < Date.now() - DAY_MS) throw new AdminActionError("تاریخ شروع دوره‌ی آزمایشی نمی‌تواند بیش از یک روز در گذشته باشد.");
    const payRaw = toEnglishDigits(str(form, "compensationToman")).replace(/[,٬\s]/g, "");
    if (!/^\d+$/.test(payRaw)) throw new AdminActionError("مبلغ جبران خدمات دوره‌ی آزمایشی باید صریحاً به تومان وارد شود (عدد صحیح صفر یا بیشتر).");
    const compensationToman = Number(payRaw);
    if (!Number.isSafeInteger(compensationToman) || compensationToman < 0 || compensationToman > 1e12) throw new AdminActionError("مبلغ جبران خدمات واردشده معتبر نیست.");
    const terms = str(form, "terms");
    if (terms.length < 20 || terms.length > 3000) throw new AdminActionError("شرایط توافق‌شده‌ی دوره‌ی آزمایشی باید بین ۲۰ تا ۳۰۰۰ نویسه باشد.");
    const duties = str(form, "duties");
    if (duties.length < 3 || duties.length > 2000) throw new AdminActionError("وظایف دوره‌ی آزمایشی باید بین ۳ تا ۲۰۰۰ نویسه باشد.");
    const supervisorName = str(form, "supervisorName");
    if (supervisorName.length < 2 || supervisorName.length > 100) throw new AdminActionError("نام سرپرست دوره‌ی آزمایشی باید بین ۲ تا ۱۰۰ نویسه باشد.");
    if (str(form, "termsAgreed") !== "yes") throw new AdminActionError("برای ثبت دوره‌ی آزمایشی، تأیید توافق صریح متقاضی با شرایط و جبران خدمات لازم است.");

    const endDate = new Date(startDate.getTime() + (days - 1) * DAY_MS);
    const adminName = adminDisplayName(admin);
    let trial: { id: string };
    try {
      trial = await db.$transaction(async (tx) => {
        const row = await tx.careerTrialPeriod.create({
          data: { applicationId, startDate, endDate, compensationToman, terms, duties, supervisorId: null, supervisorName, status: "PLANNED" },
          select: { id: true },
        });
        if (fromStatus !== "TRIAL_PERIOD") {
          await tx.jobApplication.update({
            where: { id: applicationId },
            data: {
              status: "TRIAL_PERIOD",
              activeSlot: app.userId && app.positionId ? `${app.userId}:${app.positionId}` : null,
            },
          });
          await tx.careerStatusHistory.create({
            data: {
              applicationId,
              fromStatus,
              toStatus: "TRIAL_PERIOD",
              changedById: admin.id,
              changedByName: adminName,
              note: `دوره‌ی آزمایشی ${days} روزه با شرایط و جبران خدمات توافق‌شده برنامه‌ریزی شد.`,
              visibleToApplicant: true,
            },
          });
        }
        return row;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AdminActionError("امکان تغییر وضعیت به «دوره‌ی آزمایشی» نیست؛ برای این متقاضی در همین موقعیت درخواست فعال دیگری وجود دارد.");
      }
      throw error;
    }
    await enqueueCareerNotification({
      applicationId,
      userId: app.userId,
      templateKey: "TRIAL_INVITATION",
      dedupeKey: `trial:${trial.id}:invitation`,
      recipientPhone: app.phone,
      payload: {
        name: app.fullName,
        positionTitle: app.position?.title ?? "",
        trackingCode: app.trackingCode ?? undefined,
        scheduledAt: startDate,
        note: `مدت دوره: ${days} روز؛ جبران خدمات توافقی: ${compensationToman} تومان`,
        link: "/careers/my",
      },
    });
    await audit(admin.id, "career.trial.create", { targetType: "CareerTrialPeriod", targetId: trial.id, meta: { applicationId, days } });
    await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "trial.create", entityType: "CareerTrialPeriod", entityId: trial.id, applicationId, meta: { days } });
    revalidateCareersAdmin();
    return { ok: true, message: `دوره‌ی آزمایشی ${days} روزه برنامه‌ریزی شد، وضعیت درخواست به «دوره‌ی آزمایشی» رفت و دعوت‌نامه در صف ارسال ثبت شد.` };
  } catch (error) {
    return actionError(error, "ایجاد دوره‌ی آزمایشی ناموفق بود.");
  }
}

export async function addTrialReportAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const trialId = str(form, "trialId");
    const applicationId = str(form, "applicationId");
    const trial = await db.careerTrialPeriod.findFirst({ where: { id: trialId, applicationId }, select: { id: true, status: true } });
    if (!trial) throw new AdminActionError("دوره‌ی آزمایشی پیدا نشد یا به این درخواست تعلق ندارد.");
    if (!["PLANNED", "ACTIVE"].includes(trial.status)) throw new AdminActionError("ثبت گزارش روزانه فقط برای دوره‌ی برنامه‌ریزی‌شده یا فعال ممکن است.");
    const reportText = str(form, "reportText");
    if (reportText.length < 10 || reportText.length > 3000) throw new AdminActionError("متن گزارش روزانه باید بین ۱۰ تا ۳۰۰۰ نویسه باشد.");
    const qualityRaw = toEnglishDigits(str(form, "qualityScore")).trim();
    const qualityScore = Number(qualityRaw);
    if (!/^\d+$/.test(qualityRaw) || !Number.isInteger(qualityScore) || qualityScore < 1 || qualityScore > 5) {
      throw new AdminActionError("کیفیت عملکرد روزانه باید عدد صحیح ۱ تا ۵ باشد.");
    }
    const supervisorNote = str(form, "supervisorNote");
    if (supervisorNote.length > 1000) throw new AdminActionError("یادداشت سرپرست حداکثر ۱۰۰۰ نویسه است.");
    await db.$transaction([
      db.careerTrialPeriod.update({ where: { id: trial.id }, data: { status: "ACTIVE" } }),
      db.careerTrialTask.create({
        data: { trialPeriodId: trial.id, reportDate: new Date(), reportText, qualityScore, supervisorNote: supervisorNote || null },
      }),
    ]);
    await audit(admin.id, "career.trial.report", { targetType: "CareerTrialPeriod", targetId: trial.id, meta: { applicationId } });
    await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "trial.report", entityType: "CareerTrialPeriod", entityId: trial.id, applicationId, meta: { qualityScore } });
    revalidateCareersAdmin();
    return { ok: true, message: trial.status === "PLANNED" ? "گزارش روزانه ثبت شد و دوره‌ی آزمایشی به وضعیت «در حال انجام» رفت." : "گزارش روزانه ثبت شد." };
  } catch (error) {
    return actionError(error, "ثبت گزارش روزانه ناموفق بود.");
  }
}

export async function finishTrialAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const trialId = str(form, "trialId");
    const applicationId = str(form, "applicationId");
    const trial = await db.careerTrialPeriod.findFirst({
      where: { id: trialId, applicationId },
      include: { application: { select: APP_SELECT } },
    });
    if (!trial) throw new AdminActionError("دوره‌ی آزمایشی پیدا نشد یا به این درخواست تعلق ندارد.");
    if (!["PLANNED", "ACTIVE"].includes(trial.status)) throw new AdminActionError("این دوره‌ی آزمایشی قبلاً بسته شده است.");
    const outcome = str(form, "outcome");
    if (!["PASS", "EXTEND", "END"].includes(outcome)) throw new AdminActionError("نتیجه‌ی دوره‌ی آزمایشی را انتخاب کنید.");
    const resultNote = str(form, "resultNote");
    if (resultNote.length < 5 || resultNote.length > 2000) throw new AdminActionError("توضیح نتیجه‌ی دوره‌ی آزمایشی باید بین ۵ تا ۲۰۰۰ نویسه باشد.");
    const done = { status: "COMPLETED", outcome, resultNote };
    const adminName = adminDisplayName(admin);
    if (outcome === "PASS") {
      const app = trial.application;
      const fromStatus = normalizeApplicationStatus(app.status);
      const updateTrial = async (tx: Prisma.TransactionClient) => {
        await tx.careerTrialPeriod.update({ where: { id: trial.id }, data: done });
      };
      if (fromStatus === "CONTRACT_NEGOTIATION") {
        await db.$transaction(updateTrial);
        revalidateCareersAdmin();
      } else {
        if (fromStatus === "DRAFT" || isTerminalApplicationStatus(fromStatus)) {
          throw new AdminActionError("درخواست در وضعیت پایانی یا پیش‌نویس است؛ برای انتقال به مذاکره‌ی قرارداد ابتدا آن را به وضعیت فعال برگردانید.");
        }
        await transitionApplicationCore({
          app,
          toStatus: "CONTRACT_NEGOTIATION",
          note: `دوره‌ی آزمایشی با موفقیت پایان یافت: ${resultNote}`.slice(0, 1500),
          actor: { id: admin.id, name: adminName, role: admin.role },
          notify: true,
          visibleToApplicant: true,
          withinTx: updateTrial,
        });
      }
    } else {
      await db.careerTrialPeriod.update({ where: { id: trial.id }, data: done });
      revalidateCareersAdmin();
    }
    await audit(admin.id, "career.trial.finish", { targetType: "CareerTrialPeriod", targetId: trial.id, meta: { applicationId, outcome } });
    await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "trial.finish", entityType: "CareerTrialPeriod", entityId: trial.id, applicationId, meta: { outcome } });
    const message =
      outcome === "PASS"
        ? "دوره‌ی آزمایشی با نتیجه‌ی موفق بسته شد و وضعیت درخواست به «مذاکره‌ی قرارداد» رفت."
        : outcome === "EXTEND"
          ? "دوره‌ی آزمایشی با نتیجه‌ی «نیاز به تمدید/بازبینی» بسته شد؛ وضعیت درخواست به‌صورت خودکار تغییر نکرد."
          : "دوره‌ی آزمایشی با نتیجه‌ی «پایان بدون ادامه» بسته شد؛ هیچ رد خودکاری انجام نشد و تصمیم نهایی انسانی است.";
    return { ok: true, message };
  } catch (error) {
    return actionError(error, "ثبت نتیجه‌ی دوره‌ی آزمایشی ناموفق بود.");
  }
}
