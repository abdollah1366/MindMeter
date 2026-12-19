"use server";

/**
 * اکشن‌های سروری پنل مدیریت همکاری — بانک استعدادها و درخواست‌های داده.
 * هیچ اکشنی بدون مجوز ماژول careers اجرا نمی‌شود و همه در حسابرسی ثبت می‌شوند.
 */

import { db } from "@/lib/db";
import { requireAdminModule } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { isPositionAccepting } from "@/lib/careers/status";
import type { AdminActionState } from "@/lib/careers/admin";
import { adminDisplayName, eraseApplicantData } from "@/lib/careers/admin.server";
import { AdminActionError, actionError, revalidateCareersAdmin, str } from "@/lib/careers/admin-transitions.server";
import { careerAudit } from "@/lib/careers/server";
import { enqueueCareerNotification } from "@/lib/careers/notifications.server";

const CONTACT_CHANNELS = ["SMS", "PHONE", "EMAIL", "IN_PERSON", "OTHER"];

// ───────────────────────────── بانک استعدادها ─────────────────────────────

/** ثبت برچسب‌های مهارتی/تخصصی برای یک رکورد بانک استعدادها (حداکثر ۲۰ برچسب، هر کدام ≤۴۰ نویسه). */
export async function updateTalentPoolTagsAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const poolId = str(form, "poolId");
    const pool = await db.careerTalentPool.findUnique({ where: { id: poolId }, select: { id: true } });
    if (!pool) throw new AdminActionError("رکورد بانک استعدادها پیدا نشد.");
    const tags = Array.from(
      new Set(
        str(form, "tags")
          .split(/[,،\n]/)
          .map((t) => t.trim().slice(0, 40))
          .filter(Boolean),
      ),
    ).slice(0, 20);
    await db.careerTalentPool.update({ where: { id: poolId }, data: { tagsJson: JSON.stringify(tags) } });
    await audit(admin.id, "career.talent.tags", { targetType: "CareerTalentPool", targetId: poolId, meta: { count: tags.length } });
    revalidateCareersAdmin();
    return { ok: true, message: `برچسب‌ها ذخیره شد (${tags.length} برچسب).` };
  } catch (error) {
    return actionError(error, "ذخیره‌ی برچسب‌ها ناموفق بود.");
  }
}

/** ثبت تاریخچه‌ی تماس/ارتباط با متقاضی در بانک استعدادها */
export async function logTalentContactAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const poolId = str(form, "poolId");
    const pool = await db.careerTalentPool.findUnique({ where: { id: poolId }, select: { id: true } });
    if (!pool) throw new AdminActionError("رکورد بانک استعدادها پیدا نشد.");
    const channelRaw = str(form, "channel");
    const channel = CONTACT_CHANNELS.includes(channelRaw) ? channelRaw : "OTHER";
    const subject = str(form, "subject");
    if (subject.length < 2 || subject.length > 160) throw new AdminActionError("موضوع تماس باید بین ۲ تا ۱۶۰ نویسه باشد.");
    const note = str(form, "note").slice(0, 1000);
    const adminName = adminDisplayName(admin);
    const created = await db.careerTalentContact.create({
      data: { poolId, adminId: admin.id, adminName, channel, subject, note },
      select: { id: true },
    });
    await audit(admin.id, "career.talent.contact", { targetType: "CareerTalentContact", targetId: created.id, meta: { poolId, channel } });
    revalidateCareersAdmin();
    return { ok: true, message: "سابقه‌ی تماس ثبت شد." };
  } catch (error) {
    return actionError(error, "ثبت سابقه‌ی تماس ناموفق بود.");
  }
}

/** دعوت از عضو فعال بانک استعدادها برای درخواست در یک موقعیت پذیرای درخواست (با کلید یکتا برای هر روز). */
export async function inviteTalentToApplyAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const poolId = str(form, "poolId");
    const positionId = str(form, "positionId");
    const pool = await db.careerTalentPool.findUnique({
      where: { id: poolId },
      include: { user: { select: { phone: true, firstName: true, lastName: true, username: true } } },
    });
    if (!pool) throw new AdminActionError("رکورد بانک استعدادها پیدا نشد.");
    if (!pool.active || pool.removedAt) throw new AdminActionError("این رکورد در بانک استعدادها فعال نیست.");
    if (pool.retentionExpiresAt.getTime() <= Date.now()) throw new AdminActionError("مدت نگهداری این رکورد به پایان رسیده است؛ ابتدا وضعیت انقضا را بررسی کنید.");
    const consent = await db.careerConsent.findFirst({
      where: { userId: pool.userId, type: "TALENT_POOL", granted: true, revokedAt: null },
      select: { id: true },
    });
    if (!consent) throw new AdminActionError("رضایت فعال بانک استعدادها برای این کاربر وجود ندارد.");
    const position = await db.careerPosition.findUnique({
      where: { id: positionId },
      select: { id: true, slug: true, title: true, status: true, active: true },
    });
    if (!position) throw new AdminActionError("موقعیت انتخاب‌شده پیدا نشد.");
    if (!isPositionAccepting(position)) throw new AdminActionError("این موقعیت در حال حاضر پذیرای درخواست نیست.");
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const dedupeKey = `talent-invite:${pool.id}:${position.id}:${today}`;
    const existing = await db.careerNotification.findUnique({ where: { dedupeKey }, select: { id: true } });
    if (existing) {
      revalidateCareersAdmin();
      return { ok: true, message: "امروز قبلاً برای این موقعیت از این رکورد دعوت ثبت شده است؛ پیام تکراری ساخته نشد." };
    }
    const profile = await db.careerProfile.findUnique({ where: { userId: pool.userId }, select: { fullName: true } });
    const name = (profile?.fullName || `${pool.user.firstName ?? ""} ${pool.user.lastName ?? ""}`.trim() || pool.user.username || "همراه گرامی").slice(0, 80);
    const created = await enqueueCareerNotification({
      userId: pool.userId,
      templateKey: "TALENT_INVITATION",
      dedupeKey,
      recipientPhone: pool.user.phone,
      payload: { name, positionTitle: position.title, link: `/careers/positions/${position.slug}` },
    });
    if (!created) throw new AdminActionError("ثبت دعوت‌نامه در صف اعلان‌ها ناموفق بود.");
    const adminName = adminDisplayName(admin);
    await db.careerTalentContact.create({
      data: {
        poolId: pool.id,
        adminId: admin.id,
        adminName,
        channel: "SMS",
        subject: `دعوت به همکاری: ${position.title}`.slice(0, 160),
        note: "دعوت‌نامه‌ی همکاری از بانک استعدادها در صف ارسال قرار گرفت.",
      },
    });
    await audit(admin.id, "career.talent.invite", { targetType: "CareerTalentPool", targetId: pool.id, meta: { positionId: position.id } });
    await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "talent.invite", entityType: "CareerTalentPool", entityId: pool.id, meta: { positionId: position.id } });
    revalidateCareersAdmin();
    return { ok: true, message: `دعوت‌نامه برای موقعیت «${position.title}» در صف ارسال ثبت و در سابقه‌ی تماس درج شد.` };
  } catch (error) {
    return actionError(error, "ثبت دعوت از بانک استعدادها ناموفق بود.");
  }
}

/** خروج دستی یک رکورد از بانک استعدادها: غیرفعال‌سازی، لغو رضایت TALENT_POOL و ثبت سابقه */
export async function removeTalentPoolAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const poolId = str(form, "poolId");
    const pool = await db.careerTalentPool.findUnique({ where: { id: poolId }, select: { id: true, userId: true, active: true } });
    if (!pool) throw new AdminActionError("رکورد بانک استعدادها پیدا نشد.");
    const note = str(form, "note").slice(0, 500);
    const adminName = adminDisplayName(admin);
    const now = new Date();
    await db.$transaction(async (tx) => {
      await tx.careerTalentPool.update({ where: { id: pool.id }, data: { active: false, removedAt: now } });
      await tx.careerConsent.updateMany({ where: { userId: pool.userId, type: "TALENT_POOL", revokedAt: null }, data: { revokedAt: now } });
      await tx.careerTalentContact.create({
        data: {
          poolId: pool.id,
          adminId: admin.id,
          adminName,
          channel: "OTHER",
          subject: "خروج از بانک استعدادها",
          note: note || "خروج دستی توسط مدیر؛ رضایت بانک استعدادها لغو شد.",
        },
      });
    });
    await audit(admin.id, "career.talent.remove", { targetType: "CareerTalentPool", targetId: pool.id, meta: { wasActive: pool.active } });
    await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "talent.remove", entityType: "CareerTalentPool", entityId: pool.id });
    revalidateCareersAdmin();
    return {
      ok: true,
      message: pool.active
        ? "رکورد غیرفعال شد، رضایت بانک استعدادها لغو شد و سابقه‌ی خروج ثبت گردید."
        : "رکورد از قبل غیرفعال بود؛ رضایت‌های باقی‌مانده لغو و سابقه‌ی خروج ثبت شد.",
    };
  } catch (error) {
    return actionError(error, "خروج از بانک استعدادها ناموفق بود.");
  }
}

/** غیرفعال‌سازی رکوردهای منقضی‌شده‌ی بانک استعدادها و لغو رضایت آن‌ها (بدون ارسال پیامک خودکار) */
export async function expireTalentPoolsAction(_prev: AdminActionState, _form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const now = new Date();
    const expired = await db.careerTalentPool.findMany({
      where: { active: true, retentionExpiresAt: { lte: now } },
      select: { id: true, userId: true },
      take: 500,
    });
    const adminName = adminDisplayName(admin);
    let processed = 0;
    for (const pool of expired) {
      try {
        await db.$transaction(async (tx) => {
          await tx.careerTalentPool.update({ where: { id: pool.id }, data: { active: false, removedAt: now } });
          await tx.careerConsent.updateMany({ where: { userId: pool.userId, type: "TALENT_POOL", revokedAt: null }, data: { revokedAt: now } });
          await tx.careerTalentContact.create({
            data: {
              poolId: pool.id,
              adminId: admin.id,
              adminName,
              channel: "OTHER",
              subject: "انقضای مدت نگهداری",
              note: "مدت نگهداری رضایت‌شده به پایان رسید و رکورد غیرفعال شد.",
            },
          });
        });
        processed++;
      } catch (error) {
        console.error("expireTalentPool item failed", error);
      }
    }
    await audit(admin.id, "career.talent.expire", { targetType: "CareerTalentPool", meta: { expired: expired.length, processed } });
    await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "talent.expire", entityType: "CareerTalentPool", meta: { processed } });
    revalidateCareersAdmin();
    return {
      ok: true,
      message: processed > 0 ? `${processed} رکورد منقضی غیرفعال و رضایت مربوطه لغو شد.` : "رکورد منقضی‌شده‌ی فعالی برای غیرفعال‌سازی پیدا نشد.",
    };
  } catch (error) {
    return actionError(error, "پردازش انقضای بانک استعدادها ناموفق بود.");
  }
}

// ───────────────────────────── درخواست‌های داده‌ی متقاضی ─────────────────────────────

/**
 * بررسی درخواست اصلاح/حذف داده:
 * - IN_REVIEW: فقط علامت‌گذاری در حال بررسی؛
 * - DONE برای DELETION: اجرای واقعی حذف داده (ناشناس‌سازی) و سپس ثبت نتیجه و اطلاع در پرتال؛
 * - DONE برای CORRECTION یا REJECTED: ثبت نتیجه و اطلاع‌رسانی.
 */
export async function handleDataRequestAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdminModule("careers");
  try {
    const requestId = str(form, "requestId");
    const nextStatus = str(form, "status");
    if (!["IN_REVIEW", "DONE", "REJECTED"].includes(nextStatus)) throw new AdminActionError("وضعیت انتخابی برای درخواست داده معتبر نیست.");
    const resolutionNote = str(form, "resolutionNote");
    if (resolutionNote.length < 5 || resolutionNote.length > 2000) throw new AdminActionError("توضیح اقدام باید بین ۵ تا ۲۰۰۰ نویسه باشد.");
    const req = await db.careerDataRequest.findUnique({
      where: { id: requestId },
      include: { user: { select: { id: true, phone: true, firstName: true } } },
    });
    if (!req) throw new AdminActionError("درخواست داده پیدا نشد.");
    if (req.status === "DONE" || req.status === "REJECTED") throw new AdminActionError("این درخواست قبلاً تعیین تکلیف شده است.");

    if (nextStatus === "IN_REVIEW") {
      await db.careerDataRequest.update({
        where: { id: req.id },
        data: { status: "IN_REVIEW", resolutionNote, handledById: admin.id },
      });
      await audit(admin.id, "career.data-request.handle", { targetType: "CareerDataRequest", targetId: req.id, meta: { type: req.type, status: nextStatus } });
      await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "data-request.handle", entityType: "CareerDataRequest", entityId: req.id, meta: { type: req.type, status: nextStatus } });
      revalidateCareersAdmin();
      return { ok: true, message: "درخواست در حال بررسی علامت‌گذاری شد." };
    }

    if (nextStatus === "DONE" && req.type === "DELETION") {
      const erased = await eraseApplicantData(req.userId);
      const finalNote = `${resolutionNote} | اجرای حذف داده: ${erased.applications} درخواست ناشناس‌سازی شد، ${erased.uploads} فایل حذف شد، ${erased.drafts} پیش‌نویس پاک شد${erased.poolDeactivated ? " و رکورد بانک استعدادها غیرفعال شد" : ""}.`.slice(0, 2000);
      await db.careerDataRequest.update({
        where: { id: req.id },
        data: {
          status: "DONE",
          resolutionNote: finalNote,
          details: "[متن درخواست پس از اجرای حذف داده پاک‌سازی شد]",
          handledById: admin.id,
        },
      });
      // اعلان پس از پاک‌سازی ساخته می‌شود تا با پاک‌شدن اعلان‌های کاربر حذف نشود
      await enqueueCareerNotification({
        applicationId: null,
        userId: req.userId,
        templateKey: "STATUS_CHANGE",
        dedupeKey: `data-request:${req.id}:resolution`,
        recipientPhone: req.user.phone,
        payload: {
          name: req.user.firstName ?? "کاربر",
          positionTitle: "درخواست حذف داده",
          statusLabel: "انجام‌شده",
          note: resolutionNote,
          link: "/careers/my",
        },
      });
      await audit(admin.id, "career.data.erased", { targetType: "CareerDataRequest", targetId: req.id, meta: { applicationId: req.applicationId, ...erased } });
      await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "data-request.handle", entityType: "CareerDataRequest", entityId: req.id, meta: { type: req.type, status: nextStatus, erased: true, applications: erased.applications, uploads: erased.uploads } });
      revalidateCareersAdmin();
      return { ok: true, message: `حذف داده انجام شد: ${erased.applications} درخواست ناشناس‌سازی شد، ${erased.uploads} فایل حذف شد، ${erased.drafts} پیش‌نویس پاک شد${erased.poolDeactivated ? " و رکورد بانک استعدادها غیرفعال شد" : ""}.` };
    }

    await db.careerDataRequest.update({
      where: { id: req.id },
      data: { status: nextStatus, resolutionNote, handledById: admin.id },
    });
    await enqueueCareerNotification({
      applicationId: req.applicationId,
      userId: req.userId,
      templateKey: "STATUS_CHANGE",
      dedupeKey: `data-request:${req.id}:resolution`,
      recipientPhone: req.user.phone,
      payload: {
        name: req.user.firstName ?? "کاربر",
        positionTitle: req.type === "DELETION" ? "درخواست حذف داده" : "درخواست اصلاح داده",
        statusLabel: nextStatus === "DONE" ? "انجام‌شده" : "ردشده",
        note: resolutionNote,
        link: "/careers/my",
      },
    });
    await audit(admin.id, "career.data-request.handle", { targetType: "CareerDataRequest", targetId: req.id, meta: { type: req.type, status: nextStatus } });
    await careerAudit({ actorId: admin.id, actorRole: admin.role, action: "data-request.handle", entityType: "CareerDataRequest", entityId: req.id, meta: { type: req.type, status: nextStatus } });
    revalidateCareersAdmin();
    return {
      ok: true,
      message: nextStatus === "DONE" ? "انجام درخواست اصلاح داده ثبت و به متقاضی اطلاع داده شد." : "رد درخواست ثبت و نتیجه به متقاضی اطلاع داده شد.",
    };
  } catch (error) {
    return actionError(error, "رسیدگی به درخواست داده ناموفق بود.");
  }
}
