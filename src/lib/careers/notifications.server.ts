import "server-only";
import { db } from "@/lib/db";
import { sendTextSms } from "@/lib/sms";
import {
  renderNotification,
  type CareerNotificationTemplate,
  type NotificationPayload,
} from "./templates";

export { renderNotification };
export type { CareerNotificationTemplate, NotificationPayload };
export async function enqueueCareerNotification(input: {
  applicationId?: string | null;
  userId?: string | null;
  templateKey: CareerNotificationTemplate;
  dedupeKey: string;
  recipientPhone?: string | null;
  payload?: NotificationPayload;
  channel?: "SMS" | "IN_APP";
  scheduledAt?: Date;
}): Promise<{ id: string } | null> {
  try {
    const existing = await db.careerNotification.findUnique({ where: { dedupeKey: input.dedupeKey }, select: { id: true } });
    if (existing) return existing;
    const created = await db.careerNotification.create({
      data: {
        applicationId: input.applicationId ?? null,
        userId: input.userId ?? null,
        channel: input.channel ?? "SMS",
        templateKey: input.templateKey,
        recipientPhone: input.recipientPhone ?? null,
        payloadJson: JSON.stringify(input.payload ?? {}),
        dedupeKey: input.dedupeKey,
        status: "QUEUED",
        scheduledAt: input.scheduledAt ?? new Date(),
      },
      select: { id: true },
    });
    return created;
  } catch (error) {
    // نقص یکتایی dedupeKey یعنی همان اعلان قبلاً ثبت شده است
    console.error("enqueueCareerNotification failed", error);
    return null;
  }
}

/** پیام درون‌سایتی اختیاری در صندوق اعلان‌های کاربر (بدون متن پیامکی) */
export async function enqueueInAppNotification(input: {
  userId: string;
  applicationId?: string | null;
  dedupeKey: string;
  payload: NotificationPayload;
}): Promise<void> {
  await enqueueCareerNotification({
    applicationId: input.applicationId ?? null,
    userId: input.userId,
    templateKey: "STATUS_CHANGE",
    dedupeKey: input.dedupeKey,
    channel: "IN_APP",
    payload: input.payload,
  });
}

export type DispatchResult = { enabled: boolean; sent: number; failed: number; skipped: number };

/**
 * ارسال نوبتی اعلان‌های QUEUED.
 * تا زمانی که متغیر محیطی CAREERS_SMS_SEND="true" توسط مالک تأیید نشود، هیچ پیامکی ارسال نمی‌شود
 * و اعلان‌ها در صف می‌مانند (بدون تماس با کاوه‌نگار).
 */
export async function dispatchCareerNotifications(limit = 20): Promise<DispatchResult> {
  if (process.env.CAREERS_SMS_SEND !== "true") {
    return { enabled: false, sent: 0, failed: 0, skipped: 0 };
  }
  const due = await db.careerNotification.findMany({
    where: { status: "QUEUED", scheduledAt: { lte: new Date() } },
    orderBy: { scheduledAt: "asc" },
    take: limit,
  });
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const n of due) {
    const claimed = await db.careerNotification.updateMany({ where: { id: n.id, status: "QUEUED" }, data: { status: "SENDING", attempts: { increment: 1 } } });
    if (claimed.count === 0) continue;
    try {
      if (n.channel === "IN_APP") {
        if (n.userId) {
          try {
            await db.notification.create({
              data: {
                userId: n.userId,
                title: "به‌روزرسانی درخواست همکاری",
                body: "وضعیت یکی از درخواست‌های همکاری شما به‌روزرسانی شد. جزئیات را در پرتال همکاری ببینید.",
                url: "/careers/my",
              },
            });
          } catch {
            // جدول اعلان‌های عمومی ممکن است در محیط تست وجود نداشته باشد
          }
        }
        await db.careerNotification.update({ where: { id: n.id }, data: { status: "SENT", sentAt: new Date(), lastError: null } });
        sent++;
        continue;
      }
      const phone = n.recipientPhone;
      if (!phone) {
        await db.careerNotification.update({ where: { id: n.id }, data: { status: "SKIPPED", lastError: "شماره گیرنده موجود نیست." } });
        skipped++;
        continue;
      }
      if (n.userId) {
        const u = await db.user.findUnique({ where: { id: n.userId }, select: { smsReminders: true } });
        if (u && u.smsReminders === false) {
          await db.careerNotification.update({ where: { id: n.id }, data: { status: "SKIPPED", lastError: "کاربر دریافت پیامک را غیرفعال کرده است." } });
          skipped++;
          continue;
        }
      }
      const payloadParse = (): NotificationPayload => {
        try {
          return JSON.parse(n.payloadJson) as NotificationPayload;
        } catch {
          return {};
        }
      };
      const text = renderNotification(n.templateKey as CareerNotificationTemplate, payloadParse());
      const ok = await sendTextSms(phone, text, { sensitive: true });
      if (ok) {
        await db.careerNotification.update({ where: { id: n.id }, data: { status: "SENT", sentAt: new Date(), lastError: null } });
        sent++;
      } else {
        await db.careerNotification.update({ where: { id: n.id }, data: { status: "FAILED", lastError: "ارسال پیامک ناموفق بود." } });
        failed++;
      }
    } catch (error) {
      await db.careerNotification.update({ where: { id: n.id }, data: { status: "FAILED", lastError: "خطای داخلی ارسال." } }).catch(() => {});
      failed++;
      console.error("dispatchCareerNotifications item failed", error);
    }
  }
  return { enabled: true, sent, failed, skipped };
}
