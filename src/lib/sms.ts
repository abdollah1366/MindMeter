import "server-only";

/**
 * ارسال پیامک کد ورود.
 * اگر کلید کاوه‌نگار تنظیم شده باشد از سرویس «Verify Lookup» استفاده می‌شود؛
 * در غیر این صورت (فقط در حالت توسعه) کد در ترمینال چاپ می‌شود.
 * برای سرویس‌دهنده‌ی دیگر (SMS.ir، ملی‌پیامک و…) کافی است همین تابع را تغییر دهید.
 */
type KavenegarEnvelope = { return?: { status?: number; message?: string } };

/**
 * کاوهنگار حتی هنگام خطا هم HTTP 200 برمیگرداند و نتیجه‌ی واقعی در `return.status` است.
 * بنابراین صرف بررسی res.ok کافی نیست و خطاهایی مثل قالب نامعتبر یا اتمام اعتبار پنهان میماند.
 */
async function assertKavenegar(res: Response, action: string) {
  let body: KavenegarEnvelope | null = null;
  try {
    body = (await res.json()) as KavenegarEnvelope;
  } catch {
    // پاسخ غیر JSON (مثلاً صفحه‌ی خطای proxy)
  }
  const status = body?.return?.status;
  if (!res.ok || status !== 200) {
    throw new Error(
      `Kavenegar ${action} failed: HTTP ${res.status}, status=${status ?? "unknown"}, message=${body?.return?.message ?? "-"}`,
    );
  }
}

export async function sendOtpSms(phone: string, code: string) {
  const key = process.env.KAVENEGAR_API_KEY;
  const template = process.env.KAVENEGAR_OTP_TEMPLATE?.trim();

  if (!key) {
    if (process.env.NODE_ENV === "production") throw new Error("SMS provider is not configured");
    console.log(`\n📱 [DEV] کد ورود برای ${phone}: ${code}\n`);
    return;
  }

  if (template) {
    try {
      const url = new URL(`https://api.kavenegar.com/v1/${key}/verify/lookup.json`);
      url.searchParams.set("receptor", phone);
      url.searchParams.set("token", code);
      url.searchParams.set("template", template);
      const res = await fetch(url, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(10_000) });
      await assertKavenegar(res, "verify/lookup");
      return;
    } catch (e) {
      // قالب تأیید نشده/یافت‌نشده نباید ورود با پیامک را از کار بیندازد؛ ارسال متنی عادی جایگزین می‌شود
      console.error("Kavenegar verify/lookup failed, falling back to plain SMS:", e instanceof Error ? e.message : e);
    }
  }

  const sent = await sendTextSms(phone, `کد تأیید مایندمتر: ${code}`, { sensitive: true });
  if (!sent) throw new Error("SMS provider is not configured or delivery failed");
}

/**
 * ارسال پیامک متنی (یادآوری‌ها و لینک آزمون). با کاوه‌نگار از خط KAVENEGAR_SENDER ارسال می‌شود؛
 * اگر SENDER تنظیم نشده باشد، پارامتر sender فرستاده نمی‌شود و کاوه‌نگار از شماره پیش‌فرض حساب استفاده می‌کند.
 * بدون کلید، در حالت توسعه متن در ترمینال چاپ می‌شود و در production ارسال نمی‌شود.
 * خروجی: آیا ارسال شد
 */
export async function sendTextSms(phone: string, message: string, { sensitive = false } = {}) {
  const key = process.env.KAVENEGAR_API_KEY;
  const sender = process.env.KAVENEGAR_SENDER?.trim();
  if (!key) {
    if (!sensitive && process.env.NODE_ENV !== "production") console.log(`\n📱 [DEV] پیامک به ${phone}:\n${message}\n`);
    return false;
  }
  const url = new URL(`https://api.kavenegar.com/v1/${key}/sms/send.json`);
  url.searchParams.set("receptor", phone);
  if (sender) url.searchParams.set("sender", sender);
  url.searchParams.set("message", message);
  try {
    const res = await fetch(url, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(10_000) });
    await assertKavenegar(res, "sms/send");
    return true;
  } catch (e) {
    // خطای کاوه‌نگار فقط کد وضعیت و پیام سرویس را دارد (بدون شماره و متن پیامک) و برای تشخیص علت نگه داشته می‌شود
    console.error("Kavenegar SMS delivery failed:", e instanceof Error ? e.message : e);
    return false;
  }
}
