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
  scoreCAARS,
  scoreConners,
  type ConnersNormResolver,
  type ConnersScaleScore,
} from "../src/lib/conners/scoring";
import { compareParentTeacher, describeParentTeacherDifferences } from "../src/lib/conners/compare";
import { buildConnersLongitudinal, buildSlopeData, computeRCI, longitudinalMetric, longitudinalValue } from "../src/lib/conners/longitudinal";
import { rawPercent, responseDistribution } from "../src/components/conners/charts";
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
  it("تعداد گویه‌ها دقیقاً ۲۶/۳۸/۳۰ و گزینه‌ها صفر تا سه‌اند", () => {
    assert.equal(connersParent.questions.length, 26);
    assert.equal(connersTeacher.questions.length, 38);
    assert.equal(connersAdult.questions.length, 30);
    for (const def of [connersParent, connersTeacher, connersAdult]) {
      assert.deepEqual(def.options.map((o) => o.value), [0, 1, 2, 3]);
      assert.equal(def.restricted, true);
      assert.ok(def.source.license.length > 0);
      assert.equal(getTest(def.slug)?.slug, def.slug);
    }
    assert.match(connersParent.source.license, /مالک سایت/);
    assert.match(connersTeacher.source.license, /مالک سایت/);
    assert.match(connersAdult.source.license, /مالک سایت/);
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
    const oppIds = meta.scales[0].itemIds; // گویه‌های رفتار مقابله‌ای از روی متا
    const expectedOpp = oppIds.reduce((s, id) => s + answers[id], 0);
    const out = scoreConners(connersParent, meta, answers, { ageYears: 10, sex: "MALE" }, demoResolver);
    const opp = out.scales.find((s) => s.key === "oppositional")!;
    assert.equal(opp.raw, expectedOpp);
    assert.equal(opp.maxRaw, 18);
    assert.equal(out.complete, true);
  });

  it("فرم معلم CTRS: سه حیطه و نمره کل (۲۱/۷/۱۰ گویه، دامنه ۰-۱۱۴)", () => {
    const meta = CONNERS_META["conners-teacher"];
    const answers = answersAll(connersTeacher, () => 1);
    const out = scoreConners(connersTeacher, meta, answers, { ageYears: 9, sex: "FEMALE" }, () => null);
    const byKey = Object.fromEntries(out.scales.map((s) => [s.key, s]));
    assert.equal(byKey.classroom_behavior.raw, 21);
    assert.equal(byKey.classroom_behavior.maxRaw, 63);
    assert.equal(byKey.group_participation.raw, 7);
    assert.equal(byKey.group_participation.maxRaw, 21);
    assert.equal(byKey.attitude_to_authority.raw, 10);
    assert.equal(byKey.attitude_to_authority.maxRaw, 30);
    assert.equal(byKey.total_score.raw, 38);
    assert.equal(byKey.total_score.maxRaw, 114);
    assert.equal(out.complete, true);
    assert.ok(out.scales.every((s) => s.tScore === null));
  });

  it("پاسخ ناقص یا نامعتبر، شاخص را null می‌کند نه صفر", () => {
    const meta = CONNERS_META["conners-parent"];
    const answers = answersAll(connersParent, () => 2);
    delete answers.q2;
    answers.q6 = 7; // نامعتبر
    const out = scoreConners(connersParent, meta, answers, { ageYears: 9, sex: "FEMALE" }, demoResolver);
    const opp = out.scales.find((s) => s.key === "oppositional")!;
    assert.equal(opp.raw, null);
    assert.deepEqual(opp.missingItemIds.sort(), ["q2", "q6"]);
    assert.equal(opp.tScore, null);
    assert.equal(out.complete, false);
    const hyp = out.scales.find((s) => s.key === "hyperactivity")!;
    assert.equal(hyp.raw, 14); // ۷ گویه × ۲
  });

  it("ADHD Index از جمع خرده‌مقیاس‌ها ساخته نمی‌شود (مجموعه مستقل)", () => {
    const meta = CONNERS_META["conners-parent"];
    const indexIds = new Set(meta.scales.find((s) => s.key === "adhd_index")!.itemIds);
    const answers = answersAll(connersParent, (id) => (indexIds.has(id) ? 0 : 3));
    const out = scoreConners(connersParent, meta, answers, { ageYears: 12, sex: "MALE" }, demoResolver);
    assert.equal(out.scales.find((s) => s.key === "adhd_index")!.raw, 0);
    assert.equal(out.scales.find((s) => s.key === "oppositional")!.raw, 15); // ۵ گویه غیرمشترک × ۳ (q11 مشترک با شاخص ADHD و صفر است)
  });

  it("گویه معکوس درست اثر می‌گذارد", () => {
    const meta = CONNERS_META["conners-parent"];
    const reversed = {
      ...connersParent,
      questions: connersParent.questions.map((q) => (q.id === "q2" ? { ...q, reverse: true } : q)),
    };
    const answers = answersAll(connersParent, () => 0);
    const normal = scoreConners(connersParent, meta, answers, { ageYears: 8, sex: "ALL" as never }, demoResolver);
    const flipped = scoreConners(reversed, meta, answers, { ageYears: 8, sex: "ALL" as never }, demoResolver);
    const n = normal.scales.find((s) => s.key === "oppositional")!.raw!;
    const f = flipped.scales.find((s) => s.key === "oppositional")!.raw!;
    assert.equal(f - n, 3); // q2 از ۰ به مؤثر ۳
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

describe("CAARS-S:SV چهارشاخصی", () => {
  const all = (v: number): Record<number, number> =>
    Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i + 1, v])) as Record<number, number>;
  const only = (item: number): Record<number, number> => {
    const a = all(0);
    a[item] = 3;
    return a;
  };

  it("الگوهای یکنواخت پاسخ", () => {
    assert.deepEqual(
      [scoreCAARS(all(0)).inattention.raw, scoreCAARS(all(0)).hyperactivityImpulsivity.raw, scoreCAARS(all(0)).adhdIndex.raw, scoreCAARS(all(0)).adhdTotalSymptoms.raw],
      [0, 0, 0, 0],
    );
    const one = scoreCAARS(all(1));
    assert.equal(one.inattention.raw, 9);
    assert.equal(one.hyperactivityImpulsivity.raw, 9);
    assert.equal(one.adhdIndex.raw, 12);
    assert.equal(one.adhdTotalSymptoms.raw, 18);
    const two = scoreCAARS(all(2));
    assert.equal(two.inattention.raw, 18);
    assert.equal(two.adhdIndex.raw, 24);
    assert.equal(two.adhdTotalSymptoms.raw, 36);
    const three = scoreCAARS(all(3));
    assert.equal(three.inattention.raw, 27);
    assert.equal(three.hyperactivityImpulsivity.raw, 27);
    assert.equal(three.adhdIndex.raw, 36);
    assert.equal(three.adhdTotalSymptoms.raw, 54);
    assert.equal(three.completedItems, 30);
    assert.equal(three.version, "CAARS-S-SV");
  });

  it("تک‌گویه‌های مرجع هر شاخص", () => {
    const a = scoreCAARS(only(1));
    assert.equal(a.inattention.raw, 3);
    assert.equal(a.hyperactivityImpulsivity.raw, 0);
    assert.equal(a.adhdIndex.raw, 0);
    assert.equal(a.adhdTotalSymptoms.raw, 3);
    const b = scoreCAARS(only(3));
    assert.equal(b.inattention.raw, 0);
    assert.equal(b.hyperactivityImpulsivity.raw, 3);
    assert.equal(b.adhdIndex.raw, 0);
    assert.equal(b.adhdTotalSymptoms.raw, 3);
    const c = scoreCAARS(only(5));
    assert.equal(c.inattention.raw, 0);
    assert.equal(c.hyperactivityImpulsivity.raw, 0);
    assert.equal(c.adhdIndex.raw, 3);
    assert.equal(c.adhdTotalSymptoms.raw, 0);
  });

  it("پاسخ ناقص/نامعتبر خطا می‌دهد و صفر فرض نمی‌شود", () => {
    const missing = all(1);
    delete missing[30];
    assert.throws(() => scoreCAARS(missing), /INCOMPLETE|MISSING/);
    const outOfRange = all(1);
    outOfRange[7] = 4;
    assert.throws(() => scoreCAARS(outOfRange), /INVALID_ANSWER_7/);
    const fractional = all(1);
    fractional[2] = 1.5;
    assert.throws(() => scoreCAARS(fractional), /INVALID_ANSWER_2/);
  });

  it("تعریف SV با کلید چهارشاخصی هم‌خوان است (مجموع کل ≠ نشانگان کلی)", () => {
    const meta = CONNERS_META["conners-adult"];
    assert.deepEqual(meta.scales.map((s) => s.key), ["inattention", "hyperactivity_impulsivity", "adhd_index", "adhd_total_symptoms"]);
    assert.equal(meta.scales[3].itemIds.length, 18);
    assert.equal(connersAdult.scales.length, 4);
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

describe("نمودارها و تغییر طولی", () => {
  it("rawPercent و توزیع پاسخ", () => {
    assert.equal(rawPercent(9, 18), 50);
    assert.equal(rawPercent(null, 18), null);
    assert.equal(rawPercent(1, 3), 33.3);
    const dist = responseDistribution([{ score: 0 }, { score: 0 }, { score: 3 }, { score: 1 }]);
    assert.deepEqual(dist.map((d) => d.count), [2, 1, 0, 1]);
    assert.equal(dist[0].pct, 50);
  });

  it("buildSlopeData تغییر پیش‌آزمون تا آخر را درست می‌سازد", () => {
    const mk = (resultId: string, date: string, raw: number | null, t: number | null) => ({
      resultId,
      sessionId: resultId,
      testSlug: "conners-parent",
      respondentType: "PARENT",
      timepoint: "BASELINE",
      definitionVersion: "v1",
      normSource: "N",
      completedAt: new Date(date),
      scales: [fakeScore("oppositional", raw, t)],
      flags: [] as string[],
      deltaVsPrevious: null,
    });
    const rows = buildSlopeData([mk("r1", "2026-01-01", 12, 60), mk("r2", "2026-03-01", 9, 54)] as never);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].source, "T");
    assert.equal(rows[0].baseline, 60);
    assert.equal(rows[0].current, 54);
    assert.equal(rows[0].delta, -6);
    assert.equal(rows[0].pctChange, 10);
    assert.equal(rows[0].direction, "decrease");

    const zeroBase = buildSlopeData([mk("r1", "2026-01-01", 0, 0), mk("r2", "2026-03-01", 3, 55)] as never);
    assert.equal(zeroBase[0].pctChange, null);
    assert.equal(zeroBase[0].direction, "increase");
  });

  it("longitudinalMetric: نبود T در هر نقطه یعنی حالت خام (درصد از حداکثر)", () => {
    const mk = (resultId: string, raw: number | null, t: number | null) => ({
      resultId,
      sessionId: resultId,
      testSlug: "conners-parent",
      respondentType: "PARENT",
      timepoint: "BASELINE",
      definitionVersion: "v1",
      normSource: "N",
      completedAt: new Date("2026-01-01"),
      scales: [fakeScore("oppositional", raw, t)],
      flags: [] as string[],
      deltaVsPrevious: null,
    });
    assert.equal(longitudinalMetric([mk("r1", 12, 60), mk("r2", 9, 54)] as never), "T");
    assert.equal(longitudinalValue(fakeScore("oppositional", 12, 60), "T"), 60);
    assert.equal(longitudinalMetric([mk("r1", 9, null), mk("r2", 6, null)] as never), "RAW");
    assert.equal(longitudinalValue(fakeScore("oppositional", 9, null), "RAW"), 50);
    assert.equal(longitudinalMetric([mk("r1", 12, 60), mk("r2", 6, null)] as never), "RAW");
    assert.equal(longitudinalValue(fakeScore("oppositional", null, null), "RAW"), null);
  });
});
