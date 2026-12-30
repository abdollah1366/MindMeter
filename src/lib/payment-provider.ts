/**
 * انتخاب درگاه پرداخت بر اساس پیکربندی.
 *
 * - اگر مرچنت زرین‌پال تنظیم شده باشد، پرداخت آنلاین فعال است.
 * - در محیط تولید بدون مرچنت، به‌جای خطا و رها شدن سفارش، پرداخت دستی (کارت به کارت)
 *   انتخاب می‌شود تا کاربر بتواند رسید را ثبت کند.
 * - در محیط توسعه بدون مرچنت، پرداخت آزمایشی (DEV) فعال است.
 * - با PAYMENT_PROVIDER=MANUAL می‌توان پرداخت دستی را حتی با وجود مرچنت اجباری کرد.
 */
export type PaymentProvider = "ZARINPAL" | "DEV" | "MANUAL";

export type PaymentEnvironment = {
  merchantId?: string | null;
  nodeEnv?: string | null;
  paymentProvider?: string | null;
};

export function resolvePaymentProvider(env: PaymentEnvironment): PaymentProvider {
  const forced = env.paymentProvider?.trim().toUpperCase();
  if (forced === "MANUAL") return "MANUAL";
  if (env.merchantId?.trim()) return "ZARINPAL";
  if (env.nodeEnv === "production") return "MANUAL";
  return "DEV";
}

/** آیا این نوع پرداخت در این محیط واقعاً قابل استفاده است؟ (پرداخت دستی از طریق تیکت انجام می‌شود) */
export function canPayWithProvider(provider: string, env: PaymentEnvironment): boolean {
  if (provider === "ZARINPAL") return Boolean(env.merchantId?.trim());
  if (provider === "DEV") return env.nodeEnv !== "production";
  return false;
}
