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
 * ارسال لینک تست با قالب تأییدشده‌ی کاوه‌نگار (Verify Lookup) در صورت تنظیم KAVENEGAR_TEST_TEMPLATE؛
 * در غیر این صورت یا هنگام خطای قالب، پیامک متنی عادی از خط ارسال فرستاده می‌شود.
 *
 * نگاشت توکن‌ها طبق قواعد کاوه‌نگار (هر توکن حداکثر ۱۰۰ نویسه و بدون آندرلاین):
 * - token: لینک (بدون فاصله)
 * - token10: عنوان تست (حداکثر ۵ فاصله)
 * - token20: نام پزشک (حداکثر ۸ فاصله)
 * قالب پیشنهادی در پنل:
 * «مایندمتر | تست %token10 جهت ارزیابی شما از طرف دکتر %token20 ارسال شد. لطفاً روی لینک زیر بزنید تا وارد صفحه پاسخ‌گویی شوید:\n%token»
 */
export async function sendTestLinkSms(
  phone: string,
  args: { title: string; doctorName: string; url: string },
): Promise<boolean> {
  const key = process.env.KAVENEGAR_API_KEY;
  const template = process.env.KAVENEGAR_TEST_TEMPLATE?.trim();
  const plain = `مایندمتر | تست ${args.title} جهت ارزیابی شما از طرف دکتر ${args.doctorName} ارسال شد. لطفاً روی لینک زیر بزنید تا وارد صفحه پاسخ‌گویی شوید:\n${args.url}`;
  if (!key || !template) return sendTextSms(phone, plain, { sensitive: true });

  const spaces = (s: string) => (s.match(/ /g) ?? []).length;
  const lookupViable =
    args.url.length > 0 &&
    args.url.length <= 100 &&
    !args.url.includes(" ") &&
    !args.url.includes("_") &&
    spaces(args.title) <= 5 &&
    spaces(args.doctorName) <= 8 &&
    !args.doctorName.includes("_");
  if (!lookupViable) return sendTextSms(phone, plain, { sensitive: true });

  try {
    const url = new URL(`https://api.kavenegar.com/v1/${key}/verify/lookup.json`);
    url.searchParams.set("receptor", phone);
    url.searchParams.set("template", template);
    url.searchParams.set("token", args.url);
    url.searchParams.set("token10", args.title);
    url.searchParams.set("token20", args.doctorName);
    const res = await fetch(url, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(10_000) });
    await assertKavenegar(res, "verify/lookup(test)");
    return true;
  } catch (e) {
    console.error("Kavenegar test-template lookup failed, falling back to plain SMS:", e instanceof Error ? e.message : e);
    return sendTextSms(phone, plain, { sensitive: true });
  }
}

/**
 * ارسال لینک معرفی به دوستان با قالب تأییدشده‌ی کاوه‌نگار (KAVENEGAR_REFERRAL_TEMPLATE)
 * یا پیامک متنی عادی در نبود قالب/هنگام خطا.
 * نگاشت: token=لینک ثبت‌نام، token10=نام معرف (حداکثر ۵ فاصله، بدون آندرلاین).
 * متن پیشنهادی قالب:
 * «مایندمتر | %token10 شما را به بازی و تست‌های روان‌شناسی مایندمتر دعوت کرده است. با ورود از لینک زیر ثبت‌نام کنید و هر دو هدیه بگیرید:\n%token»
 */
export async function sendReferralInviteSms(
  phone: string,
  args: { inviterName: string; url: string; code: string },
): Promise<boolean> {
  const key = process.env.KAVENEGAR_API_KEY;
  const template = process.env.KAVENEGAR_REFERRAL_TEMPLATE?.trim();
  const plain = `مایندمتر | ${args.inviterName} شما را به مایندمتر دعوت کرده است. با ثبت‌نام از لینک زیر، هم شما و هم ایشان هدیه می‌گیرید:\n${args.url}\nکد معرف: ${args.code}`;
  if (!key || !template) return sendTextSms(phone, plain, { sensitive: true });

  const spaces = (s: string) => (s.match(/ /g) ?? []).length;
  const lookupViable =
    args.url.length > 0 &&
    args.url.length <= 100 &&
    !args.url.includes(" ") &&
    !args.url.includes("_") &&
    spaces(args.inviterName) <= 5 &&
    !args.inviterName.includes("_");
  if (!lookupViable) return sendTextSms(phone, plain, { sensitive: true });

  try {
    const url = new URL(`https://api.kavenegar.com/v1/${key}/verify/lookup.json`);
    url.searchParams.set("receptor", phone);
    url.searchParams.set("template", template);
    url.searchParams.set("token", args.url);
    url.searchParams.set("token10", args.inviterName);
    const res = await fetch(url, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(10_000) });
    await assertKavenegar(res, "verify/lookup(referral)");
    return true;
  } catch (e) {
    console.error("Kavenegar referral-template lookup failed, falling back to plain SMS:", e instanceof Error ? e.message : e);
    return sendTextSms(phone, plain, { sensitive: true });
  }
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
