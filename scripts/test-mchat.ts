/**
 * تست واحد نمره‌گذاری M-CHAT-R/F (lib/mchat/scoring) و تعریف آزمون.
 * اجرا: npm run test:mchat
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { REVERSE_ITEMS, mchatAgeMonths, scoreMCHAT, type MchatAnswer } from "../src/lib/mchat/scoring";
import mchatRf from "../src/data/tests/m-chat-rf";
import { validateTest } from "../src/lib/validate-test";

function answersForRisk(riskIds: Set<number>): Record<number, MchatAnswer> {
  const out: Record<number, MchatAnswer> = {};
  for (let i = 1; i <= 20; i++) {
    const risk = riskIds.has(i);
    const reversed = REVERSE_ITEMS.has(i);
    out[i] = risk ? (reversed ? "YES" : "NO") : reversed ? "NO" : "YES";
  }
  return out;
}

function allAnswer(answer: MchatAnswer): Record<number, MchatAnswer> {
  return Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, answer])) as Record<number, MchatAnswer>;
}

describe("تعریف M-CHAT-R/F", () => {
  it("۲۰ سؤال، گزینه‌های بله/خیر و کلید معکوس گویه‌های ۲، ۵، ۱۲", () => {
    assert.equal(mchatRf.questions.length, 20);
    assert.equal(mchatRf.slug, "m-chat-rf");
    for (const q of mchatRf.questions) {
      const n = Number(q.id.slice(1));
      const opts = q.options ?? [];
      assert.equal(opts.length, 2);
      const yes = opts.find((o) => o.label === "بله");
      const no = opts.find((o) => o.label === "خیر");
      assert.ok(yes && no, q.id);
      if (REVERSE_ITEMS.has(n)) {
        assert.equal(yes!.value, 1);
        assert.equal(no!.value, 0);
      } else {
        assert.equal(yes!.value, 0);
        assert.equal(no!.value, 1);
      }
    }
    assert.deepEqual(validateTest(mchatRf, []), []);
  });
});

describe("scoreMCHAT", () => {
  it("همه پاسخ‌های کم‌خطر: نمره صفر و غربالگری منفی", () => {
    const out = scoreMCHAT(answersForRisk(new Set()));
    assert.equal(out.totalScore, 0);
    assert.equal(out.riskLevel, "LOW");
    assert.equal(out.screeningStatus, "NEGATIVE");
    assert.equal(out.followUpRequired, false);
    assert.deepEqual(out.elevatedItems, []);
  });

  it("همه پاسخ‌ها بله: فقط گویه‌های معکوس امتیاز می‌گیرند (۳)", () => {
    const out = scoreMCHAT(allAnswer("YES"));
    assert.equal(out.totalScore, 3);
    assert.deepEqual(out.elevatedItems, [2, 5, 12]);
    assert.equal(out.riskLevel, "MODERATE");
    assert.equal(out.screeningStatus, "FOLLOW_UP_REQUIRED");
    assert.equal(out.followUpRequired, true);
    assert.equal(out.specialistReferral, true);
  });

  it("همه پاسخ‌ها خیر: نمره ۱۷ و خطر بالا", () => {
    const out = scoreMCHAT(allAnswer("NO"));
    assert.equal(out.totalScore, 17);
    assert.equal(out.riskLevel, "HIGH");
    assert.equal(out.screeningStatus, "POSITIVE");
  });

  it("همه پاسخ‌های پرخطر: نمره ۲۰", () => {
    const all = new Set(Array.from({ length: 20 }, (_, i) => i + 1));
    const out = scoreMCHAT(answersForRisk(all));
    assert.equal(out.totalScore, 20);
    assert.equal(out.riskLevel, "HIGH");
  });

  it("مرزهای طبقه‌بندی ۲/۳ و ۷/۸", () => {
    const withRisk = (k: number) => scoreMCHAT(answersForRisk(new Set(Array.from({ length: k }, (_, i) => i + 1))));
    assert.equal(withRisk(2).riskLevel, "LOW");
    assert.equal(withRisk(3).riskLevel, "MODERATE");
    assert.equal(withRisk(7).riskLevel, "MODERATE");
    assert.equal(withRisk(8).riskLevel, "HIGH");
  });

  it("تک‌گویه‌های مرجع", () => {
    const only = (item: number) => {
      const a = answersForRisk(new Set());
      a[item] = "YES";
      return scoreMCHAT(a);
    };
    assert.equal(only(1).totalScore, 0);
    assert.equal(only(3).totalScore, 0);
    assert.equal(only(5).totalScore, 1);
    assert.deepEqual(only(5).elevatedItems, [5]);
  });

  it("پاسخ ناقص یا نامعتبر خطا می‌دهد", () => {
    const missing = answersForRisk(new Set());
    delete missing[20];
    assert.throws(() => scoreMCHAT(missing), /INCOMPLETE_ASSESSMENT/);
    const invalid = answersForRisk(new Set()) as Record<number, unknown>;
    invalid[4] = "MAYBE";
    assert.throws(() => scoreMCHAT(invalid as Record<number, MchatAnswer>), /INVALID_ANSWER_4/);
    const fractional = answersForRisk(new Set()) as unknown as Record<number, unknown>;
    fractional[9] = 1.5;
    assert.throws(() => scoreMCHAT(fractional as Record<number, MchatAnswer>), /INVALID_ANSWER_9/);
  });
});

describe("سن به ماه", () => {
  it("مرزهای ۱۶ و ۳۰ ماه درست محاسبه می‌شوند", () => {
    assert.equal(mchatAgeMonths(new Date("2025-08-10"), new Date("2026-12-20")), 16);
    assert.equal(mchatAgeMonths(new Date("2024-06-15"), new Date("2026-12-20")), 30);
    assert.equal(mchatAgeMonths(new Date("2024-06-01"), new Date("2026-12-20")), 30);
    assert.equal(mchatAgeMonths(new Date("2026-11-25"), new Date("2026-12-20")), 0);
  });
});
