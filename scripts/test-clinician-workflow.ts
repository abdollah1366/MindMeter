import assert from "node:assert/strict";
import { test } from "node:test";
import { asRangePercent, comparableScale, parseTrendScales } from "../src/lib/result-trends";
import { workflowToken, workflowTokenHash } from "../src/lib/workflow-token";
import { matchesSearch, normalizeSearchText } from "../src/lib/search-text";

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

test("trend comparisons use the same subscale and scoring range", () => {
  const first = { key: "a", title: "A", score: 0, min: -5, max: 5 };
  const changedRange = { ...first, min: 0 };
  const later = { ...first, score: 2 };
  assert.equal(asRangePercent(first), 50);
  assert.equal(comparableScale([changedRange, later], first), later);
  assert.equal(comparableScale([changedRange], first), undefined);
});

test("trend parsing tolerates invalid historical results and preserves zero scores", () => {
  const valid = { key: "a", title: "A", score: 0, min: 0, max: 10 };
  assert.deepEqual(parseTrendScales("bad json"), []);
  assert.deepEqual(parseTrendScales("{}"), []);
  assert.deepEqual(parseTrendScales(JSON.stringify([null, valid, { ...valid, max: 0 }, { ...valid, score: "0" }])), [valid]);
});
