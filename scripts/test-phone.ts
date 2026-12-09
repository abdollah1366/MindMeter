/**
 * تست‌های واحد تأیید شماره موبایل و مسیرهای امن آن.
 * بدون دیتابیس و مرورگر؛ منطق خالص و بررسی سطح کد.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { maskPhone, normalizeIranMobile } from "../src/lib/validation";

const root = process.cwd();
const read = (relative: string) => readFileSync(join(root, relative), "utf8");

describe("شماره موبایل", () => {
  it("شماره را نرمال‌سازی می‌کند", () => {
    assert.equal(normalizeIranMobile("09121234567"), "09121234567");
    assert.equal(normalizeIranMobile("+989121234567"), "09121234567");
    assert.equal(normalizeIranMobile("912 123 4567"), "09121234567");
    assert.equal(normalizeIranMobile("۰۹۱۲۱۲۳۴۵۶۷"), "09121234567");
    assert.equal(normalizeIranMobile("123"), null);
  });

  it("برای نمایش، وسط شماره را پنهان می‌کند", () => {
    assert.equal(maskPhone("09121234567"), "0912***4567");
    assert.equal(maskPhone("+989121234567"), "0912***4567");
    assert.equal(maskPhone("9121234567"), "0912***4567");
    assert.equal(maskPhone("۱۲۳"), "");
    assert.equal(maskPhone(""), "");
  });
});

describe("تأیید شماره موبایل برای امکانات پیشرفته", () => {
  it("کاربر فیلد تأیید شماره دارد و شماره یکتاست", () => {
    const schema = read("prisma/schema.prisma");
    assert.match(schema, /phone\s+String\?\s+@unique/);
    assert.match(schema, /phoneVerifiedAt DateTime\?/);
  });

  it("اکشن تأیید فقط برای کاربر واردشده و با OTP است", () => {
    const source = read("src/server/phone.ts");
    assert.match(source, /getCurrentUser/);
    assert.match(source, /issueOtp/);
    assert.match(source, /verifyOtp/);
    assert.match(source, /sendOtpSms/);
    assert.match(source, /normalizeIranMobile/);
    assert.match(source, /phoneVerifiedAt: new Date\(\)/);
    assert.match(source, /phone\.verify/);
    assert.match(source, /findUnique\(\{ where: \{ phone \}/);
  });

  it("کد تأیید به مرورگر برنمی‌گردد و در سرور چاپ نمی‌شود", () => {
    const source = read("src/server/phone.ts");
    assert.ok(!/return\s*\{[^}]*\bcode\b\s*:/s.test(source));
    assert.ok(!/console\.log\([^)]*code/.test(source));
  });

  it("فرم تأیید در پروفایل نمایش داده می‌شود", () => {
    const page = read("src/app/profile/page.tsx");
    assert.match(page, /PhoneVerifyForm/);
    assert.match(page, /verify === "1"/);
    assert.match(page, /phoneVerifiedAt/);
    const component = read("src/components/PhoneVerifyForm.tsx");
    assert.match(component, /phoneOtpStep/);
    assert.match(component, /name="phone"/);
    assert.match(component, /name="code"/);
  });

  it("امکانات پیشرفته شماره‌ی تأییدشده می‌خواهند", () => {
    const guards = read("src/lib/auth/guards.ts");
    assert.match(guards, /export async function requireVerifiedPhone/);
    assert.match(guards, /user\.phoneVerifiedAt/);
    assert.match(guards, /\/profile\?verify=1/);

    assert.match(read("src/server/booking.ts"), /requireVerifiedPhone/);
    assert.match(read("src/server/referral.ts"), /requireVerifiedPhone/);
    assert.match(read("src/server/clinician.ts"), /requireVerifiedPhone/);
  });

  it("ورود با کد پیامکی شماره را تأییدشده ثبت می‌کند", () => {
    const source = read("src/server/auth.ts");
    assert.match(source, /phoneVerifiedAt: new Date\(\)/);
  });

  it("در تولید بدون کاوه‌نگار پیامک ارسال نمی‌شود و کد لو نمی‌رود", () => {
    const sms = read("src/lib/sms.ts");
    assert.match(sms, /process\.env\.NODE_ENV === "production"/);
    assert.match(sms, /KAVENEGAR_OTP_TEMPLATE/);
    assert.match(sms, /verify\/lookup\.json/);
  });
});
