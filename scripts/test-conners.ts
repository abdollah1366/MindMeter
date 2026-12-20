/**
 * تست واحد موتور نمره‌گذاری کانرز (داده نمایشی DEMO_ONLY).
 * این تست‌ها صحت فنی موتور را ثابت می‌کنند و به‌هیچ‌وجه اعتبارسنجی روان‌سنجی آزمون نیستند.
 *
 * اجرا: npm run test:conners
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getTest } from "../src/data/tests";
import connersParent from "../src/data/tests/conners-parent";
import connersTeacher from "../src/data/tests/conners-teacher";
import connersAdult from "../src/data/tests/conners-adult";
import {
  ageYearsAt,
  pickConnersNormGroup,
  scoreConners,
  type ConnersNormResolver,
  type ConnersScaleScore,
} from "../src/lib/conners/scoring";
import { compareParentTeacher, describeParentTeacherDifferences } from "../src/lib/conners/compare";
import { buildConnersLongitudinal, computeRCI } from "../src/lib/conners/longitudinal";
import { buildDeterministicInterpretation } from "../src/lib/conners/interpretation";
import { CONNERS_META, bandForT } from "../src/lib/conners/types";

function answersAll(def: { questions: { id: string }[] }, value: (id: string, index: number) => number) {
  const out: Record<string, number> = {};
  def.questions.forEach((q, i) => {
    out[q.id] = value(q.id, i);
  });
  return out;
}

/** resolver نمایشی: T خطی مصنوعی از روی raw با گروه‌بندی ساده */
const demoResolver: ConnersNormResolver = ({ scaleKey }) => {
  void scaleKey;
  return null; // در تست‌های بدون هنجار صریحاً null برمی‌گردد
};

function resolverWithTable(table: Record<string, number>): ConnersNormResolver {
  return ({ scaleKey }) => {
    const t = table[scaleKey];
    return t === undefined ? null : { tScore: t, percentile: null, groupLabel: "گروه نمایشی", isDemo: true };
  };
}

describe("تعاریف نمایشی کانرز", () => {
  it("تعداد گویه‌ها دقیقاً ۲۷/۲۸/۲۶ و گزینه‌ها صفر تا سه‌اند", () => {
    assert.equal(connersParent.questions.length, 27);
    assert.equal(connersTeacher.questions.length, 28);
    assert.equal(connersAdult.questions.length, 26);
    for (const def of [connersParent, connersTeacher, connersAdult]) {
      assert.deepEqual(def.options.map((o) => o.value), [0, 1, 2, 3]);
      assert.equal(def.restricted, true);
      assert.match(def.source.license, /BLOCKED_REFERENCE_REQUIRED/);
      assert.equal(getTest(def.slug)?.slug, def.slug);
    }
  });

  it("کلید والد و معلم مستقل‌اند (نگاشت گویه‌ها یکسان نیست)", () => {
    const p = CONNERS_META["conners-parent"].scales.map((s) => s.itemIds.join(","));
    const t = CONNERS_META["conners-teacher"].scales.map((s) => s.itemIds.join(","));
    assert.notDeepEqual(p, t);
  });
});

describe("موتور نمره‌گذاری", () => {
  it("نمره خام هر شاخص درست جمع می‌شود", () => {
    const meta = CONNERS_META["conners-parent"];
    const answers = answersAll(connersParent, (_id, i) => i % 4);
    const oppIds = meta.scales[0].itemIds; // q1,q5,q9,q13,q17,q21 → index 0,4,8,12,16,20 → values 0,0,0,0,0,0
    const expectedOpp = oppIds.reduce((s, id) => s + answers[id], 0);
    const out = scoreConners(connersParent, meta, answers, { ageYears: 10, sex: "MALE" }, demoResolver);
    const opp = out.scales.find((s) => s.key === "oppositional")!;
    assert.equal(opp.raw, expectedOpp);
    assert.equal(opp.maxRaw, 18);
    assert.equal(out.complete, true);
  });

  it("پاسخ ناقص یا نامعتبر، شاخص را null می‌کند نه صفر", () => {
    const meta = CONNERS_META["conners-parent"];
    const answers = answersAll(connersParent, () => 2);
    delete answers.q1;
    answers.q5 = 7; // نامعتبر
    const out = scoreConners(connersParent, meta, answers, { ageYears: 9, sex: "FEMALE" }, demoResolver);
    const opp = out.scales.find((s) => s.key === "oppositional")!;
    assert.equal(opp.raw, null);
    assert.deepEqual(opp.missingItemIds.sort(), ["q1", "q5"]);
    assert.equal(opp.tScore, null);
    assert.equal(out.complete, false);
    const hyp = out.scales.find((s) => s.key === "hyperactivity")!;
    assert.equal(hyp.raw, 12); // ۶ گویه × ۲
  });

  it("ADHD Index از جمع خرده‌مقیاس‌ها ساخته نمی‌شود (مجموعه مستقل)", () => {
    const meta = CONNERS_META["conners-parent"];
    const indexIds = new Set(meta.scales.find((s) => s.key === "adhd_index")!.itemIds);
    const answers = answersAll(connersParent, (id) => (indexIds.has(id) ? 0 : 3));
    const out = scoreConners(connersParent, meta, answers, { ageYears: 12, sex: "MALE" }, demoResolver);
    assert.equal(out.scales.find((s) => s.key === "adhd_index")!.raw, 0);
    assert.equal(out.scales.find((s) => s.key === "oppositional")!.raw, 18);
  });

  it("گویه معکوس درست اثر می‌گذارد", () => {
    const meta = CONNERS_META["conners-parent"];
    const reversed = {
      ...connersParent,
      questions: connersParent.questions.map((q) => (q.id === "q1" ? { ...q, reverse: true } : q)),
    };
    const answers = answersAll(connersParent, () => 0);
    const normal = scoreConners(connersParent, meta, answers, { ageYears: 8, sex: "ALL" as never }, demoResolver);
    const flipped = scoreConners(reversed, meta, answers, { ageYears: 8, sex: "ALL" as never }, demoResolver);
    const n = normal.scales.find((s) => s.key === "oppositional")!.raw!;
    const f = flipped.scales.find((s) => s.key === "oppositional")!.raw!;
    assert.equal(f - n, 3); // q1 از ۰ به مؤثر ۳
  });

  it("سن خارج از محدوده یا نبود هنجار یعنی بدون T و بدون طبقه", () => {
    const meta = CONNERS_META["conners-parent"];
    const answers = answersAll(connersParent, () => 3);
    const alwaysHit: ConnersNormResolver = () => ({ tScore: 70, percentile: null, groupLabel: "x", isDemo: true });
    const outOfRange = scoreConners(connersParent, meta, answers, { ageYears: 25, sex: "MALE" }, alwaysHit);
    assert.equal(outOfRange.ageOutOfRange, true);
    assert.ok(outOfRange.scales.every((s) => s.tScore === null && s.bandKey === null));
    const noNorm = scoreConners(connersParent, meta, answers, { ageYears: 10, sex: "MALE" }, demoResolver);
    assert.equal(noNorm.ageOutOfRange, false);
    assert.ok(noNorm.scales.every((s) => s.tScore === null));
  });

  it("با هنجار موجود، T و صدک و باند پر می‌شوند", () => {
    const meta = CONNERS_META["conners-parent"];
    const answers = answersAll(connersParent, () => 2);
    const out = scoreConners(
      connersParent,
      meta,
      answers,
      { ageYears: 10, sex: "FEMALE" },
      resolverWithTable({ oppositional: 66, cognitive_problems: 52, hyperactivity: 71, adhd_index: 58 }),
    );
    const opp = out.scales.find((s) => s.key === "oppositional")!;
    assert.equal(opp.tScore, 66);
    assert.equal(opp.bandKey, "ELEVATED");
    assert.equal(opp.percentile !== null && opp.percentile > 90, true);
    assert.equal(opp.isDemoNorm, true);
  });
});

describe("انتخاب گروه هنجار و محاسبه سن", () => {
  const groups = [
    { sex: "MALE", ageMin: 6, ageMax: 11, label: "m6-11" },
    { sex: "FEMALE", ageMin: 6, ageMax: 11, label: "f6-11" },
    { sex: "ALL", ageMin: 3, ageMax: 17, label: "all" },
  ];
  it("جنس دقیق بر ALL مقدم است؛ خارج بازه null", () => {
    assert.equal(pickConnersNormGroup(groups, "FEMALE", 9)?.label, "f6-11");
    assert.equal(pickConnersNormGroup(groups, "MALE", 15)?.label, "all");
    assert.equal(pickConnersNormGroup(groups, "UNKNOWN", 9)?.label, "all");
    assert.equal(pickConnersNormGroup(groups, "MALE", 20), null);
  });

  it("سن کامل در مرز تولد درست است", () => {
    assert.equal(ageYearsAt(new Date("2015-03-10"), new Date("2026-03-09")), 10);
    assert.equal(ageYearsAt(new Date("2015-03-10"), new Date("2026-03-10")), 11);
    assert.equal(ageYearsAt(new Date("2015-03-10T23:00:00Z"), new Date("2026-03-10T01:00:00Z")), 10);
  });

  it("مرزهای باند نمایشی درست‌اند", () => {
    assert.equal(bandForT(54).key, "LOW");
    assert.equal(bandForT(55).key, "AVERAGE");
    assert.equal(bandForT(64).key, "ABOVE_AVERAGE");
    assert.equal(bandForT(65).key, "ELEVATED");
    assert.equal(bandForT(70).key, "VERY_ELEVATED");
  });
});

function fakeScore(key: string, raw: number | null, tScore: number | null): ConnersScaleScore {
  return {
    key,
    title: key,
    raw,
    maxRaw: 18,
    answeredCount: raw === null ? 0 : 6,
    totalItems: 6,
    missingItemIds: [],
    tScore,
    percentile: null,
    bandKey: null,
    bandLabel: null,
    normGroupLabel: null,
    isDemoNorm: true,
  };
}

describe("مقایسه والد–معلم", () => {
  it("فقط T مقایسه می‌شود (raw در خروجی نیست) و اختلاف توصیفی است", () => {
    const parent = [fakeScore("oppositional", 15, 60), fakeScore("cognitive_problems", 4, 45), fakeScore("hyperactivity", 16, 72), fakeScore("adhd_index", 20, 68)];
    const teacher = [fakeScore("oppositional", 6, 62), fakeScore("cognitive_problems", 14, 66), fakeScore("hyperactivity", 7, 50), fakeScore("adhd_index", 9, 55)];
    const rows = compareParentTeacher(parent, teacher);
    const hyp = rows.find((r) => r.key === "hyperactivity")!;
    assert.equal(hyp.diffT, -22);
    assert.ok(!("raw" in hyp) && !("parentRaw" in hyp));
    const notes = describeParentTeacherDifferences(rows);
    assert.ok(notes.some((n) => n.includes("مدرسه")));
    assert.ok(notes.every((n) => !n.includes("دروغ") && !n.includes("نامعتبر")));
  });
});

describe("طولی و RCI", () => {
  it("گروه‌بندی و پرچم تغییر نسخه درست است؛ T فقط در صورت سازگاری مقایسه می‌شود", () => {
    const base = {
      testSlug: "conners-parent",
      respondentType: "PARENT",
      normSource: "DEMO",
    };
    const p1 = { ...base, resultId: "r1", sessionId: "s1", timepoint: "BASELINE", definitionVersion: "demo-0.1.0", completedAt: new Date("2026-01-01"), scales: [fakeScore("oppositional", 10, 60)] };
    const p2 = { ...base, resultId: "r2", sessionId: "s2", timepoint: "POST", definitionVersion: "demo-0.2.0", completedAt: new Date("2026-03-01"), scales: [fakeScore("oppositional", 6, 52)] };
    const { groups } = buildConnersLongitudinal([p2, p1]);
    assert.equal(groups.length, 1);
    const second = groups[0].points[1];
    assert.ok(second.flags.includes("version-changed"));
    assert.equal(second.deltaVsPrevious?.comparable, false);
    assert.equal(second.deltaVsPrevious?.tDelta.oppositional, null);
    assert.equal(second.deltaVsPrevious?.rawDelta.oppositional, -4);
  });

  it("RCI بدون ضریب معتبر null و با ضریب درست محاسبه می‌شود", () => {
    assert.equal(computeRCI({ before: 50, after: 60, sd: 10, reliability: null }), null);
    assert.equal(computeRCI({ before: 50, after: 60, sd: 10, reliability: 1 }), null);
    const rci = computeRCI({ before: 50, after: 60, sd: 10, reliability: 0.8 })!;
    assert.ok(Math.abs(rci - 1.58) < 0.01, String(rci));
  });
});

describe("پیش‌نویس تفسیر توصیفی", () => {
  it("شاخص افزایش‌یافته را فهرست و سلب مسئولیت نمایشی را درج می‌کند؛ تشخیص قطعی نمی‌دهد", () => {
    const scores = [fakeScore("oppositional", 9, 66), fakeScore("hyperactivity", 5, 50)];
    scores[0].bandKey = "ELEVATED";
    scores[0].bandLabel = "افزایش‌یافته";
    const content = buildDeterministicInterpretation({
      testTitle: connersParent.title,
      respondentType: "PARENT",
      scores,
      licenseStatus: "DEMO_ONLY",
      complete: true,
      ageOutOfRange: false,
    });
    assert.equal(content.generatedBy, "deterministic-template-v1");
    assert.equal(content.elevatedScales.length, 1);
    assert.ok(content.limitations.some((l) => l.includes("DEMO_ONLY")));
    assert.ok(content.summary.includes("مبنای تشخیص نیست") || content.limitations.some((l) => l.includes("مبنای تشخیص")));
    assert.ok(!content.summary.includes("مبتلا به"));
  });
});
