import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { asRangePercent, comparableScale, parseTrendScales } from "../src/lib/result-trends";
import { workflowToken, workflowTokenHash } from "../src/lib/workflow-token";
import { matchesSearch, normalizeSearchText } from "../src/lib/search-text";
import { formatJalaliInput, jalaliMonthLength, parseDateInputValue } from "../src/lib/jalali";
import { clinicianFullName } from "../src/lib/clinicians";

test("workflow links use opaque tokens and reject invalid token formats", () => {
  const { token, tokenHash } = workflowToken();
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.match(tokenHash, /^[a-f0-9]{64}$/);
  assert.notEqual(tokenHash, token);
  assert.equal(workflowTokenHash(token), tokenHash);
  assert.notEqual(token, workflowToken().token);
  assert.equal(workflowTokenHash(`${token}/`), null);
  assert.equal(workflowTokenHash(""), null);
});

test("test picker search normalizes Persian/Arabic variants and multi-word queries", () => {
  assert.equal(normalizeSearchText("می‌شود ۱۲٣"), "می شود 123");
  assert.ok(matchesSearch("کانرز معلمان", "مقیاس درجه‌بندی کانرز — فرم معلم", "CTRS"));
  assert.ok(matchesSearch("ctrs", "مقیاس درجه‌بندی کانرز — فرم معلم", "CTRS"));
  assert.ok(matchesSearch("اضطراب", "پرسشنامه اضطراب", "GAD-7", "سلامت روان"));
  assert.ok(!matchesSearch("افسردگی", "پرسشنامه اضطراب", "GAD-7"));
  assert.ok(matchesSearch("", "هر چیزی"));
});

test("jalali date helpers parse ISO and Jalali inputs consistently", () => {
  assert.deepEqual(parseDateInputValue("2026-11-10T18:30"), { iso: "2026-11-10", time: "18:30" });
  assert.deepEqual(parseDateInputValue("1405/08/20 18:30"), { iso: "2026-11-11", time: "18:30" });
  assert.deepEqual(parseDateInputValue("1403-01-01"), { iso: "2024-03-20", time: "00:00" });
  assert.equal(parseDateInputValue("2026-02-30"), null);
  assert.equal(parseDateInputValue("1404/12/30"), null);
  assert.equal(parseDateInputValue(""), null);
  assert.equal(jalaliMonthLength(1403, 12), 30); // 1403 leap
  assert.equal(jalaliMonthLength(1404, 12), 29);
  assert.equal(jalaliMonthLength(1405, 6), 31);
  assert.equal(jalaliMonthLength(1405, 7), 30);
  assert.equal(formatJalaliInput("2026-11-11"), "1405/08/20");
  assert.equal(formatJalaliInput("2026-11-10"), "1405/08/19");
  assert.equal(formatJalaliInput("2024-03-20"), "1403/01/01");
});

test("clinician full name never duplicates the doctor name", () => {
  const user = { firstName: "علی", lastName: "رضایی" };
  assert.equal(clinicianFullName({ title: "دکتر" }, user), "دکتر علی رضایی");
  assert.equal(clinicianFullName({ title: "دکتر علی رضایی" }, user), "دکتر علی رضایی");
  assert.equal(clinicianFullName({ title: "دکتر" }, { firstName: "دکتر علی", lastName: "رضایی" }), "دکتر علی رضایی");
  assert.equal(clinicianFullName({ title: "" }, user), "علی رضایی");
  assert.equal(clinicianFullName({ title: "کارشناس ارشد روانشناسی بالینی" }, user), "کارشناس ارشد روانشناسی بالینی علی رضایی");
});

test("trend comparisons use the same subscale and scoring range", () => {
  const first = { key: "a", title: "A", score: 0, min: -5, max: 5 };
  const changedRange = { ...first, min: 0 };
  const later = { ...first, score: 2 };
  assert.equal(asRangePercent(first), 50);
  assert.equal(comparableScale([changedRange, later], first), later);
  assert.equal(comparableScale([changedRange], first), undefined);
});

test("referral SMS invite is wired with template fallback and daily cap", () => {
  const sms = readFileSync(join(process.cwd(), "src/lib/sms.ts"), "utf8");
  assert.match(sms, /KAVENEGAR_REFERRAL_TEMPLATE/);
  assert.match(sms, /sendReferralInviteSms/);
  assert.match(sms, /KAVENEGAR_TEST_TEMPLATE/);
  const server = readFileSync(join(process.cwd(), "src/server/referral-credit.ts"), "utf8");
  assert.match(server, /sendReferralInviteSms/);
  assert.match(server, /referral\.sms\.send/);
  const page = readFileSync(join(process.cwd(), "src/app/referral/page.tsx"), "utf8");
  assert.match(page, /ReferralSmsForm/);
});

test("trend parsing tolerates invalid historical results and preserves zero scores", () => {
  const valid = { key: "a", title: "A", score: 0, min: 0, max: 10 };
  assert.deepEqual(parseTrendScales("bad json"), []);
  assert.deepEqual(parseTrendScales("{}"), []);
  assert.deepEqual(parseTrendScales(JSON.stringify([null, valid, { ...valid, max: 0 }, { ...valid, score: "0" }])), [valid]);
});
