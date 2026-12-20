/**
 * تست واحد صحت‌سنجی آمار بازدید (lib/analytics + track-client).
 *
 * اجرا: npm run test:analytics
 * پوشش: فیلتر ربات (از جمله خزنده‌های بدون واژه‌ی bot)، تشخیص دستگاه، روز
 * تهران در چرخش هش بازدیدکننده (مرز UTC/تهران)، استخراج IP مطمئن پشت nginx،
 * منبع ورود، مسیرهای خصوصی و ضدتکرار رویداد تست در کلاینت.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  deviceOf,
  isBot,
  isPrivatePath,
  referrerHost,
  sourceLabel,
  tehranDayKey,
  trustedClientIp,
  visitorHash,
} from "../src/lib/analytics";
import { claimTestEvent } from "../src/lib/track-client";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";
const SAFARI_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

function headersOf(map: Record<string, string>) {
  return { get: (name: string) => map[name.toLowerCase()] ?? null };
}

describe("فیلتر ربات", () => {
  it("خزنده‌ها و ابزارهای خودکار رد می‌شوند", () => {
    const bots = [
      "",
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
      "AhrefsBot/7.0",
      "SemrushBot/7~blmg",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0 Safari/537.36",
      "Mozilla/5.0 (compatible; Google-Extended/1.0)",
      "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
      "WhatsApp/2.2312.0 A",
      "python-requests/2.31.0",
      "curl/8.0.1",
      "UptimeRobot/2.0",
      "Mozilla/5.0 (compatible; ia_archiver/2.0; robots@archive.org)",
      "masscan/1.0",
    ];
    for (const ua of bots) assert.equal(isBot(ua), true, ua);
  });

  it("مرورگرهای معمولی و مرورگر درون‌برنامه‌ی پیام‌رسان عبور می‌کنند", () => {
    const ok = [
      CHROME,
      SAFARI_IPHONE,
      "Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0",
      "Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 TelegramAndroid/10.0",
    ];
    for (const ua of ok) assert.equal(isBot(ua), false, ua);
  });
});

describe("دستگاه و مسیرهای خصوصی", () => {
  it("نوع دستگاه درست تشخیص داده می‌شود", () => {
    assert.equal(deviceOf(SAFARI_IPHONE), "mobile");
    assert.equal(deviceOf("Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36"), "mobile");
    assert.equal(deviceOf("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1"), "tablet");
    assert.equal(deviceOf("Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 Chrome/120 Safari/537.36"), "tablet");
    assert.equal(deviceOf(CHROME), "desktop");
  });

  it("مسیرهای مدیریت و API شمرده نمی‌شوند ولی همکاری شمرده می‌شود", () => {
    assert.equal(isPrivatePath("/admin/analytics"), true);
    assert.equal(isPrivatePath("/api/track"), true);
    assert.equal(isPrivatePath("/careers/support"), false);
    assert.equal(isPrivatePath("/care/appointment"), true);
    assert.equal(isPrivatePath("/tests/mpt"), false);
    assert.equal(isPrivatePath("/visit/abc"), true);
  });
});

describe("روز تهران و هش بازدیدکننده", () => {
  it("مرز نیمه‌شب تهران درست محاسبه می‌شود، نه نیمه‌شب UTC", () => {
    // 20:30 UTC = 00:00 تهران روز بعد
    assert.equal(tehranDayKey(new Date("2026-12-19T20:30:00Z")), "2026-12-20");
    assert.equal(tehranDayKey(new Date("2026-12-19T20:29:00Z")), "2026-12-19");
    assert.equal(tehranDayKey(new Date("2026-12-19T08:00:00Z")), "2026-12-19");
  });

  it("یک نفر در یک روز تهران یک هش دارد؛ در روزهای متفاوت هش متفاوت است", () => {
    const morningTehran = new Date("2026-12-19T02:00:00Z"); // تهران 05:30 (به وقت UTC روز قبل ساعت 20:30+)
    const nightTehran = new Date("2026-12-19T19:00:00Z"); // تهران 22:30 همان روز تهران
    assert.equal(tehranDayKey(morningTehran), tehranDayKey(nightTehran));
    const h1 = visitorHash("1.2.3.4", CHROME, tehranDayKey(morningTehran));
    const h2 = visitorHash("1.2.3.4", CHROME, tehranDayKey(nightTehran));
    assert.equal(h1, h2);
    const nextDay = visitorHash("1.2.3.4", CHROME, tehranDayKey(new Date("2026-12-19T21:00:00Z"))); // تهران 00:30 روز بعد
    assert.notEqual(h1, nextDay);
    assert.notEqual(visitorHash("1.2.3.4", CHROME, "2026-12-19"), visitorHash("5.6.7.8", CHROME, "2026-12-19"));
  });
});

describe("استخراج IP مطمئن پشت پروکسی", () => {
  it("X-Real-IP بر زنجیره‌ی XFF مقدم است", () => {
    assert.equal(trustedClientIp(headersOf({ "x-real-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9, 1.2.3.4" })), "1.2.3.4");
  });

  it("بدون X-Real-IP آخرین ورودی XFF انتخاب می‌شود (ورودی‌های چپ قابل جعل‌اند)", () => {
    assert.equal(trustedClientIp(headersOf({ "x-forwarded-for": "9.9.9.9, 5.6.7.8, 1.2.3.4" })), "1.2.3.4");
    assert.equal(trustedClientIp(headersOf({ "x-forwarded-for": " 5.6.7.8 " })), "5.6.7.8");
  });

  it("نبود هر دو هدر، «local» برمی‌گرداند", () => {
    assert.equal(trustedClientIp(headersOf({})), "local");
    assert.equal(trustedClientIp(headersOf({ "x-forwarded-for": " , ," })), "local");
  });
});

describe("منبع ورود و ارجاع", () => {
  it("دامنه‌ی خود سایت ارجاع شمرده نمی‌شود", () => {
    assert.equal(referrerHost("https://www.google.com/search?q=test", "mindmetr.ir"), "google.com");
    assert.equal(referrerHost("https://mindmetr.ir/tests", "mindmetr.ir"), null);
    assert.equal(referrerHost("https://mindmetr.ir:3100/tests", "mindmetr.ir"), null);
    assert.equal(referrerHost(null, "mindmetr.ir"), null);
    assert.equal(referrerHost("not a url", "mindmetr.ir"), null);
  });

  it("برچسب منبع خوانا است", () => {
    assert.equal(sourceLabel(null), "مستقیم");
    assert.equal(sourceLabel("google.com"), "گوگل");
    assert.equal(sourceLabel("t.me"), "تلگرام");
    assert.equal(sourceLabel("example.org"), "example.org");
  });
});

describe("ضدتکرار رویداد تست در کلاینت", () => {
  it("شلیک دوم در فاصله‌ی کوتاه برای یک تست رد می‌شود، شلیک پس از پنجره مجاز است", () => {
    const t0 = 1_700_000_000_000;
    assert.equal(claimTestEvent("test_complete", "mpt-dedupe", t0), true);
    assert.equal(claimTestEvent("test_complete", "mpt-dedupe", t0 + 100), false);
    assert.equal(claimTestEvent("test_complete", "mpt-dedupe", t0 + 1999), false);
    assert.equal(claimTestEvent("test_complete", "mpt-dedupe", t0 + 2100), true);
  });

  it("تست و رویداد متفاوت از هم مستقل‌اند و view هرگز مسدود نمی‌شود", () => {
    const t0 = 1_700_000_100_000;
    assert.equal(claimTestEvent("test_start", "d2-dedupe", t0), true);
    assert.equal(claimTestEvent("test_complete", "d2-dedupe", t0 + 10), true);
    assert.equal(claimTestEvent("test_start", "stroop-dedupe", t0 + 10), true);
    assert.equal(claimTestEvent("view", "mpt-dedupe", t0 + 10), true);
    assert.equal(claimTestEvent("view", "mpt-dedupe", t0 + 11), true);
  });
});
