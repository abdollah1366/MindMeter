/**
 * تست‌های انتخاب روش پرداخت در رزرو ویزیت.
 * منطق خالص انتخاب درگاه + بررسی ساختاری مسیر رزرو/پرداخت.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { canPayWithProvider, resolvePaymentProvider } from "../src/lib/payment-provider";

function readSource(rel: string) {
  return readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
}

describe("انتخاب درگاه پرداخت", () => {
  it("تولید بدون مرچنت به پرداخت دستی برمی‌گردد و خطا نمی‌دهد", () => {
    assert.equal(resolvePaymentProvider({ nodeEnv: "production", merchantId: "" }), "MANUAL");
    assert.equal(resolvePaymentProvider({ nodeEnv: "production", merchantId: "   " }), "MANUAL");
    assert.equal(resolvePaymentProvider({ nodeEnv: "production" }), "MANUAL");
  });

  it("تولید با مرچنت از زرین‌پال استفاده می‌کند", () => {
    assert.equal(resolvePaymentProvider({ nodeEnv: "production", merchantId: "abc-123" }), "ZARINPAL");
  });

  it("توسعه بدون مرچنت پرداخت آزمایشی دارد", () => {
    assert.equal(resolvePaymentProvider({ nodeEnv: "development", merchantId: "" }), "DEV");
    assert.equal(resolvePaymentProvider({ nodeEnv: "test" }), "DEV");
  });

  it("PAYMENT_PROVIDER=MANUAL پرداخت دستی را اجباری می‌کند", () => {
    assert.equal(
      resolvePaymentProvider({ nodeEnv: "production", merchantId: "abc-123", paymentProvider: "manual" }),
      "MANUAL",
    );
    assert.equal(resolvePaymentProvider({ nodeEnv: "development", paymentProvider: "MANUAL" }), "MANUAL");
  });
});

describe("قابلیت شروع پرداخت", () => {
  it("زرین‌پال فقط با مرچنت قابل استفاده است", () => {
    assert.equal(canPayWithProvider("ZARINPAL", { merchantId: "" }), false);
    assert.equal(canPayWithProvider("ZARINPAL", { merchantId: "abc" }), true);
  });

  it("پرداخت آزمایشی در تولید غیرفعال است", () => {
    assert.equal(canPayWithProvider("DEV", { nodeEnv: "production" }), false);
    assert.equal(canPayWithProvider("DEV", { nodeEnv: "development" }), true);
  });

  it("پرداخت دستی از طریق فرم/تیکت انجام می‌شود و دکمه‌ی درگاه ندارد", () => {
    assert.equal(canPayWithProvider("MANUAL", { merchantId: "abc" }), false);
    assert.equal(canPayWithProvider("نامعتبر", { merchantId: "abc" }), false);
  });
});

describe("ساختار مسیر رزرو و پرداخت", () => {
  it("booking نوبت و پرداخت را اتمیک می‌سازد و روش پرداخت را قبل از تراکنش انتخاب می‌کند", () => {
    const booking = readSource("../src/server/booking.ts");
    assert.match(booking, /activePaymentProvider\(\)/);
    assert.doesNotMatch(booking, /paymentProvider\(\)/);
    assert.match(booking, /error=payment/);
    assert.ok(booking.indexOf("tx.payment.create") > booking.indexOf("const provider = free ? null : activePaymentProvider()"));
    assert.ok(booking.indexOf("tx.payment.create") < booking.indexOf("redirect(`/pay/"));
    assert.match(booking, /paymentProviderAvailable\("DEV"\)/);
    assert.match(booking, /payment\.provider !== "ZARINPAL" \|\| !paymentProviderAvailable\("ZARINPAL"\)/);
  });

  it("صفحه‌ی پرداخت دکمه‌ی درگاه را فقط از طریق PaymentActions نمایش می‌دهد", () => {
    const payPage = readSource("../src/app/pay/[id]/page.tsx");
    assert.doesNotMatch(payPage, /ManualPaymentCard/);
    assert.doesNotMatch(payPage, /startPayment/);
    assert.match(payPage, /<PaymentActions/);
    assert.match(payPage, /holdMinutes=\{PAYMENT_HOLD_MIN\}/);

    const actions = readSource("../src/components/PaymentActions.tsx");
    assert.match(actions, /provider === "ZARINPAL" && paymentProviderAvailable\("ZARINPAL"\)/);
    assert.match(actions, /provider === "DEV" && paymentProviderAvailable\("DEV"\)/);
    assert.match(actions, /<ManualPaymentCard/);
  });

  it("زرین‌پال بدون مرچنت درخواست نمی‌زند", () => {
    const zarinpal = readSource("../src/lib/zarinpal.ts");
    assert.match(zarinpal, /if \(!merchant\(\)\) throw new Error\("ZARINPAL_MERCHANT_ID is not set"\)/);
    assert.match(zarinpal, /if \(!merchant\(\)\) return \{ ok: false as const \}/);
  });

  it("تأیید پرداخت دستی نوبت را با بررسی تداخل تأیید و اطلاع‌رسانی می‌کند", () => {
    const manual = readSource("../src/server/manual-payment.ts");
    assert.match(manual, /notifyAppointmentConfirmed/);
    assert.match(manual, /appt\?\.status === "CANCELLED"/);
    assert.match(manual, /cancelReason: "پرداخت پس از پایان مهلت انجام شد/);
  });
});
