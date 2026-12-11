/**
 * تست‌های بخش پژوهش: تولید برنامه‌ی محرک‌ها، نمره‌دهی، خروجی CSV و اعتبارسنجی رویداد.
 * اجرا: npm run test:research
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DEFAULT_RESEARCH_PROTOCOL,
  normalizeProtocolConfig,
  researchCanManage,
  researchCanViewGroup,
  validateProtocolConfig,
} from "../src/lib/research-types";
import {
  generateCptPlan,
  generateResearchPlan,
  generateSstPlan,
  generateVsPlan,
  layoutForLevel,
} from "../src/lib/research-plan";
import {
  inverseNormalCdf,
  nearestRankPercentile,
  scoreCpt,
  scoreResearchRun,
  scoreSst,
  scoreVs,
  type ResearchRawEvent,
} from "../src/lib/research-scoring";
import {
  buildComparisonCsv,
  buildDictionaryCsv,
  buildRawCsv,
  buildSummaryCsv,
  excelSafeText,
  SUMMARY_HEADERS,
} from "../src/lib/research-export";
import { sanitizeClientEvent, sanitizeEventBatch } from "../src/lib/research-events";

const config = normalizeProtocolConfig(DEFAULT_RESEARCH_PROTOCOL);

function raw(partial: Partial<ResearchRawEvent> & { kind: string }): ResearchRawEvent {
  return {
    practice: false,
    blockIndex: 0,
    sequence: 0,
    stimulus: "",
    isTarget: null,
    position: null,
    round: null,
    response: "",
    outcome: "",
    onsetMs: 0,
    rtMs: null,
    flags: [],
    extra: {},
    ...partial,
  };
}

function cptEvent(sequence: number, isTarget: boolean, responded: boolean, practice = false): ResearchRawEvent {
  return raw({
    kind: "TRIAL",
    practice,
    blockIndex: practice ? -1 : Math.floor(sequence / 30),
    sequence,
    stimulus: isTarget ? "★" : "●",
    isTarget,
    response: responded ? "space" : "",
    outcome: isTarget ? (responded ? "hit" : "miss") : responded ? "false_alarm" : "correct_rejection",
    onsetMs: sequence * 1000,
    rtMs: responded ? 400 : null,
  });
}

describe("برنامه‌ی محرک‌ها", () => {
  it("با seed یکسان خروجی یکسان و با seed متفاوت خروجی متفاوت می‌دهد", () => {
    const a = generateCptPlan(config.tasks.cpt, "seed-a");
    const b = generateCptPlan(config.tasks.cpt, "seed-a");
    const c = generateCptPlan(config.tasks.cpt, "seed-b");
    assert.deepEqual(a, b);
    assert.notDeepEqual(a, c);
  });

  it("نسبت هدف CPT در هر بلوک حدود ۲۰٪ و تمرین جدا از رسمی است", () => {
    const plan = generateCptPlan(config.tasks.cpt, "cpt-ratio");
    assert.equal(plan.practice.length, config.tasks.cpt.practiceTrials);
    assert.equal(plan.blocks.length, config.tasks.cpt.blocks);
    for (const block of plan.blocks) {
      assert.equal(block.trials.length, config.tasks.cpt.trialsPerBlock);
      const targets = block.trials.filter((trial) => trial.isTarget).length;
      assert.equal(targets, Math.round(config.tasks.cpt.trialsPerBlock * config.tasks.cpt.targetRatio));
      assert.ok(block.trials.every((trial) => trial.practice === false));
    }
    assert.ok(plan.practice.every((trial) => trial.practice === true));
  });

  it("در VS هر موقعیت در هر بلوک دقیقاً یک بار هدف می‌شود و چیدمان ثابت است", () => {
    const plan = generateVsPlan(config.tasks.vs, "vs-unique");
    for (const block of plan.blocks) {
      assert.equal(block.rounds.length, block.level);
      assert.deepEqual([...new Set(block.rounds.map((round) => round.targetPosition))].sort((x, y) => x - y), Array.from({ length: block.level }, (_, i) => i));
      assert.deepEqual(block.layout, layoutForLevel(block.level));
    }
    // در تمرین هیچ موقعیتی بیش از یک بار هدف نمی‌شود.
    const practice = plan.practice[0];
    assert.equal(new Set(practice.rounds.map((round) => round.targetPosition)).size, practice.rounds.length);
  });

  it("رویدادهای تمرینی در برنامه‌ی رسمی تکرار نمی‌شوند", () => {
    const plan = generateSstPlan(config.tasks.sst, "sst-practice");
    const practiceIds = new Set(plan.practice.map((trial) => trial.id));
    const formalIds = plan.blocks.flatMap((block) => block.trials.map((trial) => trial.id));
    assert.equal(new Set(formalIds).size, formalIds.length);
    assert.ok(formalIds.every((id) => !practiceIds.has(id)));
    const stops = plan.blocks.flatMap((block) => block.trials).filter((trial) => trial.isStop).length;
    assert.equal(stops, Math.round(config.tasks.sst.trials * config.tasks.sst.stopRatio));
  });

  it("تولید برنامه از مسیر عمومی، همان برنامه‌ی آزمون مربوطه است", () => {
    assert.deepEqual(generateResearchPlan("sst", config, "same"), generateSstPlan(config.tasks.sst, "same"));
  });
});

describe("نمره‌دهی CPT", () => {
  it("با نرخ صفر خطا و حذف، d′ محدود و درست محاسبه می‌شود", () => {
    const events: ResearchRawEvent[] = [];
    let sequence = 1;
    for (let i = 0; i < 12; i++) events.push(cptEvent(sequence++, true, true));
    for (let i = 0; i < 48; i++) events.push(cptEvent(sequence++, false, false));
    const score = scoreCpt(events, config.tasks.cpt);
    const expected = inverseNormalCdf(12.5 / 13) - inverseNormalCdf(0.5 / 49);
    assert.equal(score.qualityStatus, "OK");
    assert.ok(score.scoreMain != null && Number.isFinite(score.scoreMain));
    assert.ok(Math.abs((score.scoreMain as number) - expected) < 0.01);
    assert.equal(score.metrics.hits, 12);
    assert.equal(score.metrics.falseAlarms, 0);
  });

  it("داده‌ی تمرین و کوشش‌های پرچم‌خورده وارد نمره نمی‌شوند", () => {
    const events: ResearchRawEvent[] = [];
    let sequence = 1;
    for (let i = 0; i < 12; i++) events.push(cptEvent(sequence++, true, true));
    for (let i = 0; i < 48; i++) events.push(cptEvent(sequence++, false, false));
    events.push(cptEvent(900, true, false, true));
    const interrupted = cptEvent(901, true, false);
    interrupted.flags = ["interruption"];
    events.push(interrupted);
    const score = scoreCpt(events, config.tasks.cpt);
    assert.equal(score.validEvents, 60);
    assert.equal(score.metrics.totalTrials, 61);
    assert.equal(score.metrics.excludedEvents, 1);
  });

  it("کمبود کوشش معتبر، اجرا را نامعتبر می‌کند", () => {
    const events = [cptEvent(1, true, true), cptEvent(2, false, false)];
    const score = scoreCpt(events, config.tasks.cpt);
    assert.equal(score.qualityStatus, "INVALID");
    assert.equal(score.scoreMain, null);
    assert.match(score.qualityReason, /حد پروتکل/);
  });
});

describe("نمره‌دهی VS", () => {
  it("خطای بین‌جست‌وجو و بازگشت درون‌جست‌وجو را از داده‌ی خام بازمحاسبه می‌کند", () => {
    const plan = generateVsPlan(config.tasks.vs, "vs-score");
    const events: ResearchRawEvent[] = [];
    let sequence = 1;
    plan.blocks.forEach((block, blockPosition) => {
      block.rounds.forEach((round, roundIndex) => {
        // در بلوک اول و جست‌وجوی دوم، ابتدا هدف جست‌وجوی قبل را دوباره انتخاب می‌کنیم.
        if (blockPosition === 0 && roundIndex === 1) {
          const previous = block.rounds[0].targetPosition;
          events.push(
            raw({
              kind: "SELECTION",
              blockIndex: block.index,
              sequence: sequence++,
              position: previous,
              round: round.round,
              response: String(previous),
              outcome: "empty",
              onsetMs: sequence * 100,
              rtMs: 200,
              flags: ["between-search"],
            }),
          );
          // یک بازگشت به همان مکان در همان جست‌وجو.
          events.push(
            raw({
              kind: "SELECTION",
              blockIndex: block.index,
              sequence: sequence++,
              position: previous,
              round: round.round,
              response: String(previous),
              outcome: "empty",
              onsetMs: sequence * 100,
              rtMs: 220,
              flags: ["between-search", "within-search"],
            }),
          );
        }
        events.push(
          raw({
            kind: "SELECTION",
            blockIndex: block.index,
            sequence: sequence++,
            position: round.targetPosition,
            round: round.round,
            response: String(round.targetPosition),
            outcome: "found",
            isTarget: true,
            onsetMs: sequence * 100,
            rtMs: 300,
            extra: { level: block.level },
          }),
        );
      });
    });
    const score = scoreVs(events, config.tasks.vs, plan);
    // دو انتخاب روی هدف قبلی: هر دو خطای بین‌جست‌وجو هستند و یکی هم بازگشت درون‌جست‌وجو.
    assert.equal(score.metrics.betweenSearchErrors, 2);
    assert.equal(score.metrics.withinSearchErrors, 1);
    assert.equal(score.metrics.completeBlocks, plan.blocks.length);
    assert.equal(score.scoreMain, 2);
    assert.equal(score.qualityStatus, "OK");
  });

  it("نبود بلوک کامل کافی، اجرا را نامعتبر می‌کند", () => {
    const plan = generateVsPlan(config.tasks.vs, "vs-invalid");
    const score = scoreVs([], config.tasks.vs, plan);
    assert.equal(score.qualityStatus, "INVALID");
    assert.equal(score.scoreMain, null);
  });
});

describe("نمره‌دهی SST", () => {
  function buildSstEvents(options: { stopFailures?: number; omitSsd?: boolean } = { stopFailures: 6 }) {
    const events: ResearchRawEvent[] = [];
    const stopFailures = options.stopFailures ?? 6;
    for (let i = 0; i < 100; i++) {
      const direction = i % 2 === 0 ? "left" : "right";
      events.push(
        raw({
          kind: "TRIAL",
          sequence: i + 1,
          blockIndex: Math.floor(i / 25),
          stimulus: direction,
          response: direction,
          outcome: "correct",
          onsetMs: i * 1200,
          rtMs: 400 + i,
          extra: { isStop: false, direction },
        }),
      );
    }
    for (let i = 0; i < 30; i++) {
      const failed = i < stopFailures;
      events.push(
        raw({
          kind: "TRIAL",
          sequence: 200 + i,
          blockIndex: 4,
          stimulus: "right",
          response: failed ? "right" : "",
          outcome: failed ? "stop_failure" : "stop_success",
          onsetMs: 200000 + i * 1200,
          rtMs: failed ? 300 : null,
          extra: {
            isStop: true,
            direction: "right",
            stopResponded: failed,
            stopMeasuredSsdMs: options.omitSsd ? null : 200,
            stopPlannedSsdMs: 200,
          },
        }),
      );
    }
    return events;
  }

  it("SSRT را با رتبه‌ی نزدیک و میانگین SSD اندازه‌گیری‌شده محاسبه می‌کند", () => {
    const score = scoreSst(buildSstEvents(), config.tasks.sst);
    const sorted = Array.from({ length: 100 }, (_, i) => 400 + i);
    const percentile = nearestRankPercentile(sorted, 6 / 30) as number;
    assert.equal(score.qualityStatus, "OK");
    assert.equal(score.scoreMain, Math.round((percentile - 200) * 100) / 100);
    assert.equal(score.metrics.meanSsdMs, 200);
    assert.equal(score.metrics.pRespondStop, 0.2);
  });

  it("نرخ بالای پاسخ به Stop اجرا را نامعتبر می‌کند", () => {
    const score = scoreSst(buildSstEvents({ stopFailures: 30 }), config.tasks.sst);
    assert.equal(score.qualityStatus, "INVALID");
    assert.equal(score.scoreMain, null);
    assert.match(score.qualityReason, /Stop/);
  });

  it("نبود SSD اندازه‌گیری‌شده اجرا را نامعتبر می‌کند", () => {
    const score = scoreSst(buildSstEvents({ omitSsd: true }), config.tasks.sst);
    assert.equal(score.qualityStatus, "INVALID");
    assert.equal(score.scoreMain, null);
  });
});

describe("خروجی CSV", () => {
  it("متن خطرناک را ایمن و عدد منفی را عددی نگه می‌دارد", () => {
    assert.equal(excelSafeText("=HYPERLINK(1)"), "'=HYPERLINK(1)");
    assert.equal(excelSafeText("+1"), "'+1");
    assert.equal(excelSafeText("سلام"), "سلام");
    const csv = buildSummaryCsv([
      {
        studyCode: "S1",
        studyTitle: "عنوان",
        researchCode: "P-01",
        sessionLabel: "PRE",
        sessionSequence: 1,
        taskKey: "cpt",
        runId: "run1",
        protocolVersion: 1,
        scoringVersion: "research-1",
        runStatus: "COMPLETED",
        qualityStatus: "OK",
        qualityReason: "=cmd|1",
        scoreMain: -1.5,
        validEvents: 60,
        selectedForAnalysis: true,
        startedAt: null,
        completedAt: null,
        deviceType: "desktop",
        inputType: "keyboard",
        interventionGapDays: null,
        metrics: { hits: 12 },
      },
    ]);
    assert.ok(csv.startsWith("\uFEFF"));
    assert.ok(csv.includes('"\'=cmd|1"'));
    assert.ok(csv.split("\r\n")[0].split(",").length === SUMMARY_HEADERS.length);
    assert.ok(csv.includes(",-1.5,"));
  });

  it("CSV خام، مقایسه و واژه‌نامه ستون‌های پایدار دارند", () => {
    const rawCsv = buildRawCsv([
      {
        runId: "run1",
        studyCode: "S1",
        researchCode: "P-01",
        sessionLabel: "PRE",
        taskKey: "cpt",
        protocolVersion: 1,
        scoringVersion: "research-1",
        clientEventId: "e1",
        kind: "TRIAL",
        practice: false,
        blockIndex: 0,
        sequence: 1,
        stimulus: "★",
        isTarget: true,
        position: null,
        round: null,
        response: "space",
        outcome: "hit",
        onsetMs: 100,
        rtMs: 450,
        flags: ["early"],
        extra: { a: 1 },
      },
    ]);
    assert.ok(rawCsv.includes("onset_ms"));
    assert.ok(rawCsv.includes('"early"'));
    const comparison = buildComparisonCsv([]);
    assert.ok(comparison.includes("change_post_minus_pre"));
    const dictionary = buildDictionaryCsv();
    assert.ok(dictionary.includes("betweenSearchErrors"));
    assert.ok(dictionary.includes("SSRT"));
  });
});

describe("اعتبارسنجی رویداد و پروتکل", () => {
  it("رویداد با شناسه‌ی نامعتبر رد می‌شود", () => {
    assert.equal(sanitizeClientEvent({ clientEventId: "bad id", kind: "TRIAL", blockIndex: 0, sequence: 1, onsetMs: 0 }), null);
    assert.equal(sanitizeClientEvent({ clientEventId: "ok-1", kind: "OTHER", blockIndex: 0, sequence: 1, onsetMs: 0 }), null);
  });

  it("پرچم‌ها و داده‌ی تکمیلی پاک‌سازی می‌شوند", () => {
    const event = sanitizeClientEvent({
      clientEventId: "evt-1",
      kind: "TRIAL",
      practice: false,
      blockIndex: 0,
      sequence: 3,
      onsetMs: 1200,
      rtMs: 380,
      flags: ["early", "BAD FLAG", "early", 5],
      extra: { ok: 1, "__proto__": { polluted: true }, "bad-key": "x", nested: { a: 1 } },
    });
    assert.ok(event);
    assert.deepEqual(event?.flags, ["early"]);
    assert.equal(event?.extra.ok, 1);
    assert.equal(event?.extra["bad-key"], undefined);
    assert.equal(Object.getPrototypeOf(event?.extra), Object.prototype);
  });

  it("دسته‌ی بیش از ۲۵۰ رویداد رد می‌شود", () => {
    const valid = { clientEventId: "e-1", kind: "TRIAL", blockIndex: 0, sequence: 1, onsetMs: 0 };
    assert.equal(sanitizeEventBatch(Array.from({ length: 251 }, (_, i) => ({ ...valid, clientEventId: `e-${i}` }))), null);
    assert.equal(sanitizeEventBatch([valid])?.length, 1);
  });

  it("پروتکل پیش‌فرض معتبر است و ترتیب ناشناخته رد می‌شود", () => {
    assert.equal(validateProtocolConfig(DEFAULT_RESEARCH_PROTOCOL).ok, true);
    const invalid = validateProtocolConfig({ ...DEFAULT_RESEARCH_PROTOCOL, taskOrder: ["cpt", "unknown"] });
    assert.equal(invalid.ok, false);
  });

  it("نقش‌های پژوهش، مدیریت و مشاهده‌ی گروه را درست تفکیک می‌کنند", () => {
    assert.equal(researchCanManage("PI"), true);
    assert.equal(researchCanManage("RESEARCHER"), true);
    assert.equal(researchCanManage("BLIND_ASSESSOR"), false);
    assert.equal(researchCanViewGroup("BLIND_ASSESSOR"), false);
    assert.equal(researchCanViewGroup("BLIND_ASSESSOR", true), true);
    assert.equal(researchCanViewGroup("RESEARCHER"), false);
  });
});

describe("نمره‌دهی یکپارچه", () => {
  it("scoreResearchRun برای هر سه آزمون بدون خطا اجرا می‌شود", () => {
    const cptPlan = generateResearchPlan("cpt", config, "all-cpt");
    const vsPlan = generateResearchPlan("vs", config, "all-vs");
    const sstPlan = generateResearchPlan("sst", config, "all-sst");
    assert.equal(scoreResearchRun("cpt", [], config, cptPlan).qualityStatus, "INVALID");
    assert.equal(scoreResearchRun("vs", [], config, vsPlan).qualityStatus, "INVALID");
    assert.equal(scoreResearchRun("sst", [], config, sstPlan).qualityStatus, "INVALID");
  });
});
