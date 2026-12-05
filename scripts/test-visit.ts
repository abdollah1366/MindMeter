/**
 * تست‌های واحد پیکربندی ویزیت آنلاین.
 * فقط منطق خالص ICE و انتخاب دستگاه بررسی می‌شود؛ نه مرورگر لازم است نه دیتابیس.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  hasTurnServer,
  parseIceServer,
  parseIceServersJson,
  parseTurnUrls,
  resolveIceConfig,
} from "../src/lib/visit-ice";
import {
  buildAudioOnlyConstraints,
  buildMediaConstraints,
  deviceLabel,
  EMPTY_DEVICE_PREFS,
  mediaErrorMessage,
  mediaErrorName,
  parseDevicePrefs,
  sanitizeDeviceId,
  serializeDevicePrefs,
  type VisitDevicePrefs,
} from "../src/lib/visit-devices";

function readSource(file: string) {
  return readFileSync(fileURLToPath(new URL(file, import.meta.url)), "utf8");
}

const STUN_ONLY = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];

describe("پیکربندی ICE", () => {
  it("۱. بدون تنظیمات، STUN عمومی و بدون TURN استفاده می‌شود", () => {
    const config = resolveIceConfig({});
    assert.equal(config.source, "fallback");
    assert.equal(config.hasTurn, false);
    assert.equal(config.warning, null);
    assert.deepEqual(config.iceServers, STUN_ONLY);
  });

  it("۲. ICE_SERVERS معتبر با TURN پذیرفته می‌شود", () => {
    const servers = [
      { urls: "stun:stun.example.org:3478" },
      { urls: ["turn:turn.example.org:3478?transport=udp"], username: "user", credential: "secret" },
    ];
    const config = resolveIceConfig({ ICE_SERVERS: JSON.stringify(servers) });
    assert.equal(config.source, "env");
    assert.equal(config.hasTurn, true);
    assert.equal(config.warning, null);
    assert.equal(config.iceServers.length, 2);
    assert.deepEqual(config.iceServers[0].urls, ["stun:stun.example.org:3478"]);
    assert.equal(config.iceServers[1].username, "user");
    assert.equal(config.iceServers[1].credential, "secret");
  });

  it("۳. ICE_SERVERS خراب بی‌صدا رد نمی‌شود و به STUN برمی‌گردد", () => {
    for (const raw of ["not-json", "{}", "[]", "[1]", "[{}]", "null"]) {
      const config = resolveIceConfig({ ICE_SERVERS: raw });
      assert.equal(config.source, "fallback", raw);
      assert.equal(config.hasTurn, false);
      assert.ok(config.warning);
      assert.deepEqual(config.iceServers, STUN_ONLY);
    }
  });

  it("۴. هشدار پیکربندی هرگز مقدار رمز را افشا نمی‌کند", () => {
    const config = resolveIceConfig({
      ICE_SERVERS: JSON.stringify([{ urls: "turn:turn.example.org:3478", username: "supersecret" }]),
    });
    assert.equal(config.source, "fallback");
    assert.ok(config.warning);
    assert.equal(config.warning?.includes("supersecret"), false);
  });

  it("۵. سرور نامعتبر، طرح غیرمجاز و فیلد اضافی رد می‌شوند", () => {
    const invalid = [
      null,
      [],
      "stun:stun.example.org",
      {},
      { urls: [] },
      { urls: ["http://example.org"] },
      { urls: ["stun:stun.example.org", 1] },
      { urls: ["stun:stun.example.org"], username: "u", credential: "p" },
      { urls: ["turn:turn.example.org"], username: "u" },
      { urls: ["turn:turn.example.org"], credential: "p" },
      { urls: ["turn:turn.example.org"], username: "u", credential: "p", credentialType: "oauth" },
      { urls: ["stun:stun.example.org"], extra: true },
      { urls: ["stun:stun.example.org"], username: "u", credential: "p" },
    ];
    for (const item of invalid) {
      assert.equal(parseIceServer(item), null, JSON.stringify(item));
    }
    assert.deepEqual(parseIceServer({ urls: "stun:stun.example.org" }), { urls: ["stun:stun.example.org"] });
    assert.deepEqual(
      parseIceServer({ urls: ["turn:turn.example.org"], username: "u", credential: "p", credentialType: "password" }),
      { urls: ["turn:turn.example.org"], username: "u", credential: "p" },
    );
  });

  it("۶. تعداد و طول سرورها و URLها محدود است", () => {
    const many = Array.from({ length: 11 }, (_, index) => ({ urls: `stun:stun${index}.example.org` }));
    assert.equal(parseIceServersJson(JSON.stringify(many)), null);

    const tooManyUrls = Array.from({ length: 7 }, (_, index) => `stun:stun${index}.example.org`);
    assert.equal(parseIceServer({ urls: tooManyUrls }), null);

    const longUrl = `stun:${"a".repeat(600)}`;
    assert.equal(parseIceServer({ urls: longUrl }), null);

    const longCredential = "x".repeat(600);
    assert.equal(
      parseIceServer({ urls: ["turn:turn.example.org"], username: "u", credential: longCredential }),
      null,
    );
  });

  it("۷. TURN_URLS با اعتبارنامه، در کنار STUN پیش‌فرض ساخته می‌شود", () => {
    const config = resolveIceConfig({
      TURN_URLS: "turn:turn.example.org:3478, turns:turn2.example.org:5349",
      TURN_USERNAME: "user",
      TURN_CREDENTIAL: "secret",
    });
    assert.equal(config.source, "turn-env");
    assert.equal(config.hasTurn, true);
    assert.equal(config.warning, null);
    assert.deepEqual(config.iceServers[0], STUN_ONLY[0]);
    assert.deepEqual(config.iceServers[1], {
      urls: ["turn:turn.example.org:3478", "turns:turn2.example.org:5349"],
      username: "user",
      credential: "secret",
    });
  });

  it("۸. TURN بدون اعتبارنامه مجاز است، اما اعتبارنامه‌ی ناقص یا URL نامعتبر نه", () => {
    const openTurn = resolveIceConfig({ TURN_URLS: "turn:turn.example.org:3478" });
    assert.equal(openTurn.source, "turn-env");
    assert.equal(openTurn.hasTurn, true);
    assert.deepEqual(openTurn.iceServers[1], { urls: ["turn:turn.example.org:3478"] });

    for (const env of [
      { TURN_URLS: "turn:turn.example.org:3478", TURN_USERNAME: "user" },
      { TURN_URLS: "turn:turn.example.org:3478", TURN_CREDENTIAL: "secret" },
      { TURN_URLS: "http://example.org" },
      { TURN_URLS: "stun:stun.example.org" },
    ]) {
      const config = resolveIceConfig(env);
      assert.equal(config.source, "fallback", JSON.stringify(env));
      assert.equal(config.hasTurn, false);
      assert.ok(config.warning);
    }
  });

  it("۹. ICE_SERVERS بر TURN_URLS اولویت دارد و تشخیص TURN درست است", () => {
    const config = resolveIceConfig({
      ICE_SERVERS: JSON.stringify([{ urls: "stun:stun.example.org" }]),
      TURN_URLS: "turn:turn.example.org:3478",
      TURN_USERNAME: "user",
      TURN_CREDENTIAL: "secret",
    });
    assert.equal(config.source, "env");
    assert.equal(config.hasTurn, false);
    assert.equal(config.iceServers.length, 1);

    assert.equal(hasTurnServer([{ urls: "stun:stun.example.org" }]), false);
    assert.equal(hasTurnServer([{ urls: ["stun:stun.example.org", "turns:turn.example.org"] }]), true);
    assert.equal(hasTurnServer([{ urls: "turn:turn.example.org" }]), true);
  });

  it("۱۰. parseTurnUrls فهرست را می‌شکند و ورودی غیر TURN را رد می‌کند", () => {
    assert.deepEqual(parseTurnUrls("turn:a.example.org, turns:b.example.org"), [
      "turn:a.example.org",
      "turns:b.example.org",
    ]);
    assert.equal(parseTurnUrls(""), null);
    assert.equal(parseTurnUrls("stun:a.example.org"), null);
    assert.equal(parseTurnUrls("turn:a.example.org http://b.example.org"), null);
  });
});

describe("انتخاب دستگاه", () => {
  const prefs: VisitDevicePrefs = {
    micId: "mic-123",
    camId: "cam-456",
    speakerId: "speaker-789",
  };

  it("۱۱. ترجیح‌های دستگاه رفت‌وبرگشت امن دارند", () => {
    assert.deepEqual(parseDevicePrefs(serializeDevicePrefs(prefs)), prefs);
    assert.deepEqual(parseDevicePrefs(JSON.stringify(prefs)), prefs);
    assert.deepEqual(parseDevicePrefs(EMPTY_DEVICE_PREFS), EMPTY_DEVICE_PREFS);
  });

  it("۱۲. ورودی خراب، شناسه‌ی بلند و کاراکتر کنترلی رد می‌شوند", () => {
    for (const raw of [null, undefined, 42, [], "not-json", "{", { micId: 1, camId: null }]) {
      assert.deepEqual(parseDevicePrefs(raw), EMPTY_DEVICE_PREFS);
    }
    assert.equal(sanitizeDeviceId("  mic-1  "), "mic-1");
    assert.equal(sanitizeDeviceId("a".repeat(257)), "");
    assert.equal(sanitizeDeviceId("mic\u0000id"), "");
    assert.equal(sanitizeDeviceId(123), "");
  });

  it("۱۳. constraintها شناسه‌ی انتخاب‌شده را با exact قفل می‌کنند", () => {
    const full = buildMediaConstraints(prefs);
    assert.deepEqual(full.audio, {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      deviceId: { exact: "mic-123" },
    });
    assert.deepEqual(full.video, {
      width: { ideal: 1280 },
      height: { ideal: 720 },
      deviceId: { exact: "cam-456" },
    });

    const empty = buildMediaConstraints(EMPTY_DEVICE_PREFS);
    assert.equal("deviceId" in (empty.audio as MediaTrackConstraints), false);
    assert.equal("deviceId" in (empty.video as MediaTrackConstraints), false);
    assert.equal(empty.video !== false, true);
  });

  it("۱۴. حالت فقط صدا، ویدیو را غیرفعال می‌کند", () => {
    const audioOnly = buildAudioOnlyConstraints(prefs);
    assert.equal(audioOnly.video, false);
    assert.deepEqual(audioOnly.audio, buildMediaConstraints(prefs).audio);
  });

  it("۱۵. خطاهای رسانه به پیام فارسی و قابل‌فهم تبدیل می‌شوند", () => {
    assert.equal(mediaErrorName({ name: "NotAllowedError" }), "NotAllowedError");
    assert.equal(mediaErrorName(null), "");
    assert.match(mediaErrorMessage({ name: "NotAllowedError" }), /دسترسی/);
    assert.match(mediaErrorMessage({ name: "NotFoundError" }), /در دسترس نیست/);
    assert.match(mediaErrorMessage({ name: "NotReadableError" }), /برنامه‌ی دیگری/);
    assert.match(mediaErrorMessage({}), /دوباره باز کنید/);
  });

  it("۱۶. برچسب دستگاه در نبود نام، شماره‌ی فارسی‌پسند می‌سازد", () => {
    assert.equal(deviceLabel({ label: "  " }, 0, "میکروفون"), "میکروفون ۱");
    assert.equal(deviceLabel({ label: "Blue Yeti" }, 2, "میکروفون"), "Blue Yeti");
  });
});

describe("کنترل‌های ساختاری اتاق ویزیت", () => {
  it("۱۷. صفحه‌ی ویزیت پیکربندی ICE و وضعیت TURN را عبور می‌دهد", () => {
    const page = readSource("../src/app/visit/[id]/page.tsx");
    assert.match(page, /iceConfig\(\)/);
    assert.match(page, /iceServers=\{ice\.iceServers\}/);
    assert.match(page, /hasTurn=\{ice\.hasTurn\}/);
  });

  it("۱۸. اتاق ویزیت انتخاب دستگاه، سنجش صدا و انتخاب خروجی دارد", () => {
    const room = readSource("../src/components/VisitRoom.tsx");
    assert.match(room, /enumerateDevices/);
    assert.match(room, /devicechange/);
    assert.match(room, /setSinkId/);
    assert.match(room, /role="meter"/);
    assert.match(room, /chooseDevice/);
    assert.match(room, /chooseSpeaker/);
  });

  it("۱۹. اتاق ویزیت بازیابی اتصال و آمار کیفیت دارد", () => {
    const room = readSource("../src/components/VisitRoom.tsx");
    assert.match(room, /retryConnection/);
    assert.match(room, /lastOfferAt/);
    assert.match(room, /connSince/);
    assert.match(room, /getStats/);
    assert.match(room, /qualityOf/);
    assert.match(room, /selectedCandidatePairId/);
  });

  it("۲۰. مسیر سیگنالینگ احراز هویت، پنجره‌ی ورود و اعتبارسنجی payload را حفظ می‌کند", () => {
    const route = readSource("../src/app/api/visit/[id]/route.ts");
    assert.match(route, /loadVisit/);
    assert.match(route, /canJoin\(a\)/);
    assert.match(route, /isValidSignalPayload/);
    assert.match(route, /parseDate/);
    assert.match(route, /Cache-Control/);
    assert.match(route, /pruneOldSignals/);
  });

  it("۲۱. پیکربندی سرور از resolveIceConfig استفاده می‌کند و رمز را لاگ نمی‌کند", () => {
    const visit = readSource("../src/lib/visit.ts");
    assert.match(visit, /resolveIceConfig\(process\.env\)/);
    assert.match(visit, /console\.warn/);
    const ice = readSource("../src/lib/visit-ice.ts");
    assert.doesNotMatch(ice, /console\.(log|info|error|debug)/);
  });
});
