import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { parseAnswersJson, safeCareersNext } from "./safety";

export { parseAnswersJson, safeCareersNext };

export async function clientIpHash(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  const ip = (forwarded?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
  const salt = process.env.APPLICATION_IP_SALT ?? process.env.AUTH_SECRET ?? "mindmeter-careers";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

/** کد پیگیری نمایشی یکتا برای رکوردهای جدید */
export function newTrackingCode(): string {
  const raw = randomBytes(5).toString("hex").toUpperCase();
  return `MM-${raw.slice(0, 5)}-${raw.slice(5)}`;
}

/** کد مرجع سازگار با رکوردهای قدیمی (ستون یکتای reference) */
export function newReference(): string {
  return `MM-${randomBytes(6).toString("hex").toUpperCase()}`;
}

/** هش کوتاه متن برای ثبت رضایت‌نامه‌ها */
export function textHash(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

/**
 * محدودسازی نرخ درخواست‌ها با ثبت رکورد در CareerAuditLog (فقط شناسه‌ی هش‌شده‌ی کاربر/آی‌پی).
 * خروجی false یعنی سهمیه‌ی بازه پر شده است.
 */
export async function consumeRateLimit(bucket: string, key: string, limit: number, windowMs: number): Promise<boolean> {
  const action = `rate:${bucket}`;
  const since = new Date(Date.now() - windowMs);
  const count = await db.careerAuditLog.count({ where: { action, entityId: key, createdAt: { gte: since } } });
  if (count >= limit) return false;
  await db.careerAuditLog.create({ data: { action, entityType: "RateLimit", entityId: key, metaJson: "{}" } });
  return true;
}

export type CareerAuditEntry = {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  applicationId?: string | null;
  meta?: Record<string, unknown>;
};

/** ثبت رویداد حساس حوزه‌ی همکاری؛ خطای ثبت هرگز کار اصلی را متوقف نمی‌کند. */
export async function careerAudit(entry: CareerAuditEntry): Promise<void> {
  try {
    const ip = await clientIpHash().catch(() => null);
    await db.careerAuditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        actorRole: entry.actorRole ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        jobApplicationId: entry.applicationId ?? null,
        metaJson: JSON.stringify(entry.meta ?? {}),
        ipHash: ip,
      },
    });
  } catch (error) {
    console.error("careerAudit failed", error);
  }
}

/** تبدیل امن JSON ذخیره‌شده به مقدار */
export function parseStoredJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function faNum(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return String(value).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}
