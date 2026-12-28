import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { workflowTransaction } from "@/lib/workflow-transaction";
import { normalizeIranMobile } from "@/lib/validation";

export const OTP_LENGTH = 6;
const TTL_MS = 10 * 60 * 1000; // اعتبار کد: ۱۰ دقیقه (فرصت کافی برای خواندن پیامک و تکمیل فرم)
const RESEND_MS = 60 * 1000; // فاصله‌ی ارسال مجدد: ۱ دقیقه
const MAX_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;

/** همان قاعده‌ی session.ts: در پروداکشن بدون AUTH_SECRET نباید کد OTP ساخته یا تأیید شود. */
function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) {
    if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET is not set");
    return "dev-only-insecure-secret-change-me";
  }
  return s;
}

function hash(phone: string, code: string) {
  return createHmac("sha256", secret())
    .update(`${phone}:${code}`)
    .digest("hex");
}

/**
 * کد ثابت برای توسعه تا وقتی سرویس پیامک وصل نشده است.
 * فقط وقتی فعال است که کاوهنگار تنظیم نشده و برنامه در حالت production نیست.
 *
 * - DEV_OTP_CODES: نگاشت «شماره:کد» (مثلاً "09141199762:123456")؛ فقط همان شماره را تحت تأثیر قرار میدهد.
 * - DEV_OTP_CODE: کد پیشفرض سایر شمارهها در حالت توسعه.
 */
function devFixedCode(phone: string) {
  if (process.env.NODE_ENV === "production" || process.env.KAVENEGAR_API_KEY) return null;
  const valid = (v?: string) => (v && /^\d{4,6}$/.test(v) ? v : null);

  for (const entry of (process.env.DEV_OTP_CODES ?? "").split(/[,،]/)) {
    const [rawPhone, rawCode] = entry.split(":");
    if (!rawPhone || !rawCode) continue;
    const matched = normalizeIranMobile(rawPhone.replace(/["']/g, "").trim());
    if (matched !== phone) continue;
    const scoped = valid(rawCode.replace(/["']/g, "").trim());
    if (scoped) return scoped;
  }
  return valid(process.env.DEV_OTP_CODE?.trim());
}

export type IssueResult = { ok: true; code: string } | { ok: false; error: string; retryAfter?: number };

export async function issueOtp(phone: string, scope?: "invitation"): Promise<IssueResult> {
  // در حالت کد ثابت توسعه، محدودیت ارسال لازم نیست
  const fixed = devFixedCode(phone);
  if (fixed) return { ok: true, code: fixed };

  const key = scope ? `${scope}:${hash(phone, scope)}` : phone;
  return workflowTransaction(async (tx) => {
    const now = Date.now();
    const cutoff = new Date(now - 60 * 60 * 1000);
    // این نوشتن، صدور هم‌زمان کد برای یک شماره را در SQLite سریال می‌کند.
    await tx.otpCode.deleteMany({ where: { phone: key, createdAt: { lte: cutoff } } });
    const recent = await tx.otpCode.findMany({
      where: { phone: key, createdAt: { gt: cutoff } },
      orderBy: { createdAt: "desc" },
    });
    if (recent[0] && now - recent[0].createdAt.getTime() < RESEND_MS) {
      const retryAfter = Math.ceil((RESEND_MS - (now - recent[0].createdAt.getTime())) / 1000);
      return { ok: false, error: `لطفاً ${retryAfter} ثانیه‌ی دیگر دوباره تلاش کنید.`, retryAfter };
    }
    if (recent.length >= MAX_PER_HOUR) {
      return { ok: false, error: "تعداد درخواست‌ها زیاد است. لطفاً یک ساعت دیگر تلاش کنید." };
    }
    const code = String(randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, "0");
    await tx.otpCode.create({
      data: { phone: key, codeHash: hash(key, code), expiresAt: new Date(now + TTL_MS) },
    });
    return { ok: true, code };
  });
}

export async function verifyOtp(phone: string, code: string, scope?: "invitation"): Promise<{ ok: true } | { ok: false; error: string }> {
  const fixed = devFixedCode(phone);
  if (fixed) return code === fixed ? { ok: true } : { ok: false, error: "کد واردشده درست نیست." };

  const key = scope ? `${scope}:${hash(phone, scope)}` : phone;
  const otp = await db.otpCode.findFirst({
    where: { phone: key },
    orderBy: { createdAt: "desc" },
  });
  if (!otp || otp.consumedAt || otp.expiresAt.getTime() < Date.now()) {
    return { ok: false, error: "کد منقضی شده است. لطفاً کد جدید دریافت کنید." };
  }
  if (otp.attempts >= MAX_ATTEMPTS) {
    return { ok: false, error: "تعداد تلاش‌ها بیش از حد مجاز است. کد جدید دریافت کنید." };
  }
  const a = Buffer.from(otp.codeHash, "hex");
  const b = Buffer.from(hash(key, code), "hex");
  const available = { id: otp.id, consumedAt: null, attempts: { lt: MAX_ATTEMPTS }, expiresAt: { gt: new Date() } };
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    await db.otpCode.updateMany({ where: available, data: { attempts: { increment: 1 } } });
    return { ok: false, error: "کد واردشده درست نیست." };
  }
  const used = await db.otpCode.updateMany({ where: available, data: { consumedAt: new Date() } });
  return used.count ? { ok: true } : { ok: false, error: "کد دیگر معتبر نیست." };
}
