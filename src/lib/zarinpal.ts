import "server-only";
import { canPayWithProvider, resolvePaymentProvider, type PaymentProvider } from "@/lib/payment-provider";

/**
 * درگاه پرداخت زرین‌پال (API نسخه‌ی ۴).
 * اگر ZARINPAL_MERCHANT_ID تنظیم نشده باشد، در حالت توسعه «پرداخت آزمایشی» و در تولید
 * «پرداخت دستی (کارت به کارت)» استفاده می‌شود.
 * با ZARINPAL_SANDBOX=true از محیط تست زرین‌پال استفاده می‌شود.
 */
const merchant = () => process.env.ZARINPAL_MERCHANT_ID?.trim();
const base = () =>
  process.env.ZARINPAL_SANDBOX === "true" ? "https://sandbox.zarinpal.com" : "https://payment.zarinpal.com";

function paymentEnv() {
  return {
    merchantId: process.env.ZARINPAL_MERCHANT_ID,
    nodeEnv: process.env.NODE_ENV,
    paymentProvider: process.env.PAYMENT_PROVIDER,
  };
}

/** انتخاب امن درگاه برای ساخت پرداخت جدید (در تولید بدون مرچنت: MANUAL) */
export function activePaymentProvider(): PaymentProvider {
  return resolvePaymentProvider(paymentEnv());
}

/** آیا این پرداخت در محیط فعلی واقعاً قابل شروع است؟ */
export function paymentProviderAvailable(provider: string): boolean {
  return canPayWithProvider(provider, paymentEnv());
}

/** سازگاری با مسیرهایی که فقط درگاه آنلاین/آزمایشی می‌خواهند */
export function paymentProvider(): "ZARINPAL" | "DEV" {
  if (merchant()) return "ZARINPAL";
  if (process.env.NODE_ENV === "production") throw new Error("ZARINPAL_MERCHANT_ID is not set");
  return "DEV";
}

/** مبلغ به تومان؛ زرین‌پال با currency=IRT تومان می‌گیرد */
export async function zarinpalRequest(amount: number, description: string, callbackUrl: string, mobile?: string) {
  if (!merchant()) throw new Error("ZARINPAL_MERCHANT_ID is not set");
  const res = await fetch(`${base()}/pg/v4/payment/request.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      merchant_id: merchant(),
      amount,
      currency: "IRT",
      description,
      callback_url: callbackUrl,
      metadata: mobile ? { mobile } : undefined,
    }),
    cache: "no-store",
  });
  const json = await res.json();
  if (json?.data?.code !== 100) throw new Error(`Zarinpal request failed: ${JSON.stringify(json?.errors ?? json)}`);
  const authority: string = json.data.authority;
  return { authority, url: `${base()}/pg/StartPay/${authority}` };
}

export async function zarinpalVerify(amount: number, authority: string) {
  if (!merchant()) return { ok: false as const };
  const res = await fetch(`${base()}/pg/v4/payment/verify.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ merchant_id: merchant(), amount, authority, currency: "IRT" }),
    cache: "no-store",
  });
  const json = await res.json();
  const code = json?.data?.code;
  // ۱۰۰ = موفق، ۱۰۱ = قبلاً تأیید شده
  if (code === 100 || code === 101) return { ok: true as const, refId: String(json.data.ref_id) };
  return { ok: false as const };
}
