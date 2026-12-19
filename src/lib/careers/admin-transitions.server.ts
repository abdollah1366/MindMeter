import "server-only";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { toEnglishDigits } from "@/lib/validation";
import {
  APPLICATION_STATUS_LABEL,
  isTerminalApplicationStatus,
  normalizeApplicationStatus,
  publicStatusFor,
  safeJsonList,
  type CareerApplicationStatus,
} from "./status";
import type { AdminActionState } from "./admin";
import { getTalentPoolRetentionDays } from "./admin.server";
import { careerAudit } from "./server";
import { enqueueCareerNotification, type CareerNotificationTemplate } from "./notifications.server";

/** خطای اعتبارسنجی/کنترل قابل نمایش به مدیر (پیام آن مستقیماً به فرم برمی‌گردد). */
export class AdminActionError extends Error {}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const URL_RE = /^https?:\/\/[^\s<>"']+$/i;
export const DAY_MS = 86_400_000;
export const MAX_TEXT_JSON = 600_000;

export type AdminActorFull = {
  id: string;
  role: string;
  firstName?: string | null;
  lastName?: string | null;
  username?: string | null;
};

export function str(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function strList(form: FormData, key: string): string[] {
  return form
    .getAll(key)
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean);
}

export function parseIntInRange(raw: string, fallback: number, label: string, min: number, max: number): number {
  const t = toEnglishDigits(raw).trim();
  if (!t) return fallback;
  if (!/^-?\d+$/.test(t)) throw new AdminActionError(`${label} باید عدد صحیح باشد.`);
  const n = Number(t);
  if (!Number.isInteger(n) || n < min || n > max) throw new AdminActionError(`${label} باید بین ${min} و ${max} باشد.`);
  return n;
}

export function isHttpUrl(value: string): boolean {
  return value.length <= 300 && URL_RE.test(value);
}

export function isNextControlError(error: unknown): boolean {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_NOT_FOUND") || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK"));
}

/** تبدیل خطای اکشن به AdminActionState؛ خطاهای کنترل Next (redirect/notFound) دوباره پرتاب می‌شوند. */
export function actionError(error: unknown, fallback: string): AdminActionState {
  if (error instanceof AdminActionError) return { error: error.message };
  if (isNextControlError(error)) throw error;
  console.error("careers admin action failed", error);
  return { error: fallback };
}

/** تازه‌سازی مسیرهای پنل مدیریت همکاری و صفحات عمومی مرتبط */
export function revalidateCareersAdmin(): void {
  try {
    revalidatePath("/admin/careers", "layout");
    revalidatePath("/careers", "layout");
    revalidatePath("/careers/my");
  } catch {
    // تازه‌سازی مسیر در خارج از درخواست (مثلاً تست) نباید اکشن را متوقف کند
  }
}

export type TransitionApp = {
  id: string;
  status: string;
  userId: string | null;
  positionId: string | null;
  phone: string;
  fullName: string;
  trackingCode: string | null;
  source?: string;
  position?: { title: string } | null;
};

/**
 * تغییر وضعیت درخواست با کنترل کامل:
 * - وضعیت پیش‌نویس یا همان وضعیت فعلی مجاز نیست؛
 * - ثبت تاریخچه (timestamp، مدیر، توضیح) در همان تراکنش؛
 * - برای وضعیت‌های پایانی activeSlot آزاد و برای فعال‌ها دوباره پر می‌شود؛
 * - بانک استعدادها فقط با رضایت فعال TALENT_POOL و به‌همراه ساخت/به‌روزرسانی رکورد بانک؛
 * - هیچ تغییر خودکاری بر اساس امتیاز انجام نمی‌شود.
 */
export async function transitionApplicationCore(input: {
  app: TransitionApp;
  toStatus: CareerApplicationStatus;
  note: string;
  actor: { id: string; name: string; role?: string | null };
  notify: boolean;
  visibleToApplicant: boolean;
  withinTx?: (tx: Prisma.TransactionClient, now: Date) => Promise<void>;
}): Promise<{ historyId: string; fromStatus: CareerApplicationStatus; toStatus: CareerApplicationStatus }> {
  const { app, toStatus } = input;
  const fromStatus = normalizeApplicationStatus(app.status);
  if (toStatus === "DRAFT") throw new AdminActionError("بازگرداندن درخواست به وضعیت پیش‌نویس از پنل مدیریت مجاز نیست.");
  if (fromStatus === toStatus) throw new AdminActionError(`درخواست هم‌اکنون در وضعیت «${APPLICATION_STATUS_LABEL[toStatus]}» است.`);

  let retentionDays = 0;
  if (toStatus === "TALENT_BANK") {
    if (app.source === "LEGACY" || !app.userId) {
      throw new AdminActionError("درخواست‌های فرم قدیمی یا بدون حساب کاربری، رضایت بانک استعدادها ندارند و قابل انتقال به بانک استعدادها نیستند.");
    }
    const consent = await db.careerConsent.findFirst({
      where: { applicationId: app.id, userId: app.userId, type: "TALENT_POOL", granted: true, revokedAt: null },
      select: { id: true },
    });
    if (!consent) {
      throw new AdminActionError("رضایت جداگانه‌ی بانک استعدادها برای این درخواست ثبت نشده است؛ ابتدا رضایت متقاضی را دریافت کنید.");
    }
    retentionDays = await getTalentPoolRetentionDays();
  }

  const terminal = isTerminalApplicationStatus(toStatus);
  const slot = !terminal && app.userId && app.positionId ? `${app.userId}:${app.positionId}` : null;
  const now = new Date();

  let result: { historyId: string };
  try {
    result = await db.$transaction(async (tx) => {
      if (input.withinTx) await input.withinTx(tx, now);
      await tx.jobApplication.update({ where: { id: app.id }, data: { status: toStatus, activeSlot: slot } });
      const history = await tx.careerStatusHistory.create({
        data: {
          applicationId: app.id,
          fromStatus,
          toStatus,
          changedById: input.actor.id,
          changedByName: input.actor.name,
          note: input.note,
          visibleToApplicant: input.visibleToApplicant,
        },
        select: { id: true },
      });
      if (toStatus === "TALENT_BANK" && app.userId) {
        const profile = await tx.careerProfile.findUnique({
          where: { userId: app.userId },
          select: { skillsJson: true, computerSkillsJson: true },
        });
        const skills = Array.from(
          new Set([...safeJsonList(profile?.skillsJson), ...safeJsonList(profile?.computerSkillsJson)].map((s) => s.trim()).filter(Boolean)),
        ).slice(0, 40);
        const expires = new Date(now.getTime() + retentionDays * DAY_MS);
        await tx.careerTalentPool.upsert({
          where: { userId: app.userId },
          create: {
            applicationId: app.id,
            userId: app.userId,
            skillsJson: JSON.stringify(skills),
            tagsJson: "[]",
            consentAt: now,
            retentionExpiresAt: expires,
            active: true,
          },
          update: {
            applicationId: app.id,
            skillsJson: JSON.stringify(skills),
            active: true,
            removedAt: null,
            consentAt: now,
            retentionExpiresAt: expires,
          },
        });
      }
      return { historyId: history.id };
    });
  } catch (error) {
    if (error instanceof AdminActionError) throw error;
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AdminActionError("برای این متقاضی در همین موقعیت یک درخواست فعال دیگر وجود دارد؛ ابتدا وضعیت آن را تعیین تکلیف کنید.");
    }
    console.error("transitionApplicationCore failed", error);
    throw new AdminActionError("تغییر وضعیت انجام نشد. لطفاً دوباره تلاش کنید.");
  }

  const templateKey: CareerNotificationTemplate | undefined = !input.notify
    ? undefined
    : toStatus === "DOCUMENTS_NEEDED"
      ? "DOCUMENTS_NEEDED"
      : toStatus === "TALENT_BANK"
        ? "TALENT_POOL"
        : toStatus === "ACCEPTED" || toStatus === "REJECTED"
          ? "FINAL_OUTCOME"
          : "STATUS_CHANGE";

  if (templateKey) {
    await enqueueCareerNotification({
      applicationId: app.id,
      userId: app.userId,
      templateKey,
      dedupeKey: `status:${app.id}:${result.historyId}`,
      recipientPhone: app.phone,
      payload: {
        name: app.fullName,
        positionTitle: app.position?.title ?? "",
        trackingCode: app.trackingCode ?? undefined,
        statusLabel: publicStatusFor(toStatus).label,
        // برای «بانک استعدادها» متن یادداشت داخلی هرگز برای متقاضی ارسال نمی‌شود
        note: input.visibleToApplicant ? input.note : undefined,
        link: "/careers/my",
      },
    });
  }

  await careerAudit({
    actorId: input.actor.id,
    actorRole: input.actor.role ?? null,
    action: "application.status",
    entityType: "JobApplication",
    entityId: app.id,
    applicationId: app.id,
    meta: { fromStatus, toStatus },
  });
  await audit(input.actor.id, "career.status.change", {
    targetType: "JobApplication",
    targetId: app.id,
    meta: { fromStatus, toStatus },
  });
  revalidateCareersAdmin();
  return { historyId: result.historyId, fromStatus, toStatus };
}
