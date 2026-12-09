"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { issueOtp, verifyOtp } from "@/lib/auth/otp";
import { sendOtpSms } from "@/lib/sms";
import { audit } from "@/lib/audit";
import { normalizeIranMobile, toEnglishDigits } from "@/lib/validation";

export type PhoneState = {
  step: "phone" | "code";
  phone?: string;
  error?: string;
  info?: string;
  ok?: boolean;
};

/**
 * افزودن/تأیید شماره موبایل برای کاربر واردشده.
 * یک اکشن دو مرحله‌ای است: «send» کد می‌فرستد و «verify» کد را بررسی می‌کند.
 */
export async function phoneOtpStep(prev: PhoneState, form: FormData): Promise<PhoneState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/profile");

  const intent = String(form.get("step") ?? "send");
  const phone = normalizeIranMobile(toEnglishDigits(String(form.get("phone") ?? "")));
  if (!phone) return { step: "phone", error: "شماره موبایل معتبر نیست. نمونه: ۰۹۱۲۱۲۳۴۵۶۷" };

  if (intent !== "verify") {
    if (user.phone === phone && user.phoneVerifiedAt) {
      return { step: "phone", phone, ok: true, info: "این شماره قبلاً تأیید شده است." };
    }

    const owner = await db.user.findUnique({ where: { phone }, select: { id: true } });
    if (owner && owner.id !== user.id) {
      return { step: "phone", phone, error: "این شماره قبلاً برای حساب دیگری ثبت شده است." };
    }

    const issued = await issueOtp(phone);
    if (!issued.ok) {
      // اگر کد قبلی هنوز معتبر است، کاربر را به مرحله‌ی وارد کردن کد می‌بریم
      return issued.retryAfter
        ? { step: "code", phone, error: issued.error }
        : { step: "phone", phone, error: issued.error };
    }

    try {
      await sendOtpSms(phone, issued.code);
    } catch (error) {
      console.error(error);
      return { step: "phone", phone, error: "ارسال پیامک با خطا روبرو شد. لطفاً دوباره تلاش کنید." };
    }
    return { step: "code", phone, info: "کد تأیید برای شما پیامک شد." };
  }

  const code = toEnglishDigits(String(form.get("code") ?? "")).trim();
  if (!/^\d{4,6}$/.test(code)) return { step: "code", phone, error: "کد تأیید را کامل وارد کنید." };

  const result = await verifyOtp(phone, code);
  if (!result.ok) return { step: "code", phone, error: result.error };

  // ممکن است بین ارسال و تأیید، حساب دیگری این شماره را ثبت کرده باشد
  const claimed = await db.user.findUnique({ where: { phone }, select: { id: true } });
  if (claimed && claimed.id !== user.id) {
    return { step: "phone", phone, error: "این شماره هم‌اکنون برای حساب دیگری ثبت شده است." };
  }

  await db.user.update({ where: { id: user.id }, data: { phone, phoneVerifiedAt: new Date() } });
  await audit(user.id, "phone.verify", { targetType: "User", targetId: user.id });
  revalidatePath("/profile");
  revalidatePath("/", "layout");

  const next = String(form.get("next") ?? "");
  if (next.startsWith("/") && !next.startsWith("//")) redirect(next);
  return { step: "phone", phone, ok: true, info: "شماره موبایل شما تأیید شد." };
}
