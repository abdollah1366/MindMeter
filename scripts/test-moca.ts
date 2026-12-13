/**
 * تست‌های فاز ۱ آزمون MoCA: اعتبارسنجی نمره‌ی حوزه‌ها، سقف ۳۰، اصلاح تحصیلات،
 * پاسخ غایب در برابر غلط، ماشین حالت جلسه، مجوز محتوا و کنترل دسترسی.
 * اجرا: npm run test:moca
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  MOCHA_SCORED_DOMAINS,
  MOCHA_SESSION_STATUSES,
  MOCHA_TOTAL_MAX_SCORE,
  type MocaScoredDomainKey,
} from "../src/lib/moca/types";
import {
  DEFAULT_MOCHA_SCORING_CONFIG,
  computeMocaResult,
  mocaEducationAdjustment,
  validateMocaDomainResponse,
  validateMocaItemResponse,
  validateMocaRegistrationInput,
  validateMocaScoringConfig,
  type MocaDomainResponse,
} from "../src/lib/moca/scoring";
import {
  DEMO_MOKA_MANIFEST,
  canAdministerMoca,
  validateMocaContentManifest,
  type MocaContentManifest,
} from "../src/lib/moca/content";
import {
  allowedNextMocaStatuses,
  assertMocaTransition,
  canResumeMocaSession,
  canTransitionMocaSession,
  isTerminalMocaStatus,
  requiresSpecialistReviewAfterInterruption,
} from "../src/lib/moca/state-machine";
import {
  canAccessMocaSession,
  canAdministerMocaAsSpecialist,
  canReviewMocaSession,
} from "../src/lib/moca/access";
import {
  DEMO_STIMULUS_ASSETS,
  PRACTICE_ILLUSTRATION_ASSET,
  canPromoteStimulusToClinical,
  isClinicallyUsableStimulus,
  mocaStimulusId,
  validateStimulusAsset,
  type MocaStimulusAsset,
} from "../src/lib/moca/assets";
import {
  computeDrawingStats,
  normalizeDrawingPoint,
  validateMocaDrawingCapture,
  type MocaStroke,
} from "../src/lib/moca/drawing";
import {
  INITIAL_MOCHA_FLOW_STATE,
  MOCHA_FLOW_STEPS,
  canAdvanceMocaFlow,
  evaluateMocaDevice,
  mocaFlowStepIndex,
  nextMocaFlowStep,
} from "../src/lib/moca/flow";

const config = DEFAULT_MOCHA_SCORING_CONFIG;

function fullDomains(score: number): Record<MocaScoredDomainKey, MocaDomainResponse> {
  return {
    visuospatialExecutive: { score: Math.min(5, score), missingCount: 0 },
    naming: { score: 3, missingCount: 0 },
    attention: { score: 6, missingCount: 0 },
    language: { score: 3, missingCount: 0 },
    abstraction: { score: 2, missingCount: 0 },
    delayedRecall: { score: 4, missingCount: 0, cueAssistedCount: 1 },
    orientation: { score: 6, missingCount: 0 },
  };
}

describe("چارچوب نمره‌دهی MoCA", () => {
  it("سقف هشت حوزه دقیقاً ۳۰ است و ثبت فوری نمره ندارد", () => {
    assert.equal(MOCHA_TOTAL_MAX_SCORE, 30);
    assert.equal(MOCHA_SCORED_DOMAINS.reduce((sum, d) => sum + d.maxScore, 0), 30);
    assert.equal(validateMocaScoringConfig(config).ok, true);
  });

  it("پیکربندی با مجموع ≠ ۳۰ یا سقف منفی رد می‌شود", () => {
    const bad = { ...config, domainMaxScores: { ...config.domainMaxScores, naming: 4 } };
    assert.equal(validateMocaScoringConfig(bad).ok, false);
    const bad2 = { ...config, domainMaxScores: { ...config.domainMaxScores, naming: -1 } };
    assert.equal(validateMocaScoringConfig(bad2).ok, false);
  });

  it("نمره‌ی خارج از بازه‌ی حوزه رد می‌شود", () => {
    assert.equal(validateMocaDomainResponse("naming", { score: 4, missingCount: 0 }, config).ok, false);
    assert.equal(validateMocaDomainResponse("naming", { score: -1, missingCount: 0 }, config).ok, false);
    assert.equal(validateMocaDomainResponse("naming", { score: 1.5, missingCount: 0 }, config).ok, false);
    assert.equal(validateMocaDomainResponse("naming", { score: 3, missingCount: 0 }, config).ok, true);
  });

  it("پاسخ غایب هرگز به صفر تبدیل نمی‌شود: نمره null و نتیجه ناقص می‌ماند", () => {
    const domains = fullDomains(5);
    domains.naming = { score: null, missingCount: 2 };
    const result = computeMocaResult({ domains, educationYears: 10, config });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.value.rawTotalScore, null);
      assert.equal(result.value.adjustedTotalScore, null);
      assert.equal(result.value.completionStatus, "INCOMPLETE");
      const naming = result.value.domains.find((d) => d.domain === "naming");
      assert.equal(naming?.score, null);
      assert.equal(naming?.missingCount, 2);
    }
    // نمره داشتن همراه با missingCount متناقض است و رد می‌شود
    assert.equal(validateMocaDomainResponse("naming", { score: 2, missingCount: 1 }, config).ok, false);
    // score=null بدون missingCount هم رد می‌شود
    assert.equal(validateMocaDomainResponse("naming", { score: null, missingCount: 0 }, config).ok, false);
  });

  it("حوزه‌ی ثبت‌نشده ناقص است، نه صفر", () => {
    const domains = fullDomains(5);
    delete (domains as Partial<Record<string, unknown>>).attention;
    const result = computeMocaResult({ domains, educationYears: 16, config });
    assert.equal(result.ok, true);
    if (result.ok) {
      const attention = result.value.domains.find((d) => d.domain === "attention");
      assert.equal(attention?.administered, false);
      assert.equal(attention?.status, "INCOMPLETE");
      assert.equal(result.value.rawTotalScore, null);
    }
  });

  it("پاسخ با راهنمایی فقط در یادآوری با تأخیر پذیرفته و جدا از نمره گزارش می‌شود", () => {
    assert.equal(
      validateMocaDomainResponse("delayedRecall", { score: 3, missingCount: 0, cueAssistedCount: 2 }, config).ok,
      true,
    );
    assert.equal(
      validateMocaDomainResponse("attention", { score: 3, missingCount: 0, cueAssistedCount: 1 }, config).ok,
      false,
    );
    const result = computeMocaResult({ domains: fullDomains(5), educationYears: 16, config });
    assert.equal(result.ok, true);
    if (result.ok) {
      const recall = result.value.domains.find((d) => d.domain === "delayedRecall");
      assert.equal(recall?.score, 4);
      assert.equal(recall?.cueAssistedCount, 1);
    }
  });

  it("ثبت فوری بدون نمره و با تلاش‌های جداگانه اعتبارسنجی می‌شود", () => {
    assert.equal(validateMocaRegistrationInput({ trials: [["الف", "ب"], ["الف"]] }).ok, true);
    assert.equal(validateMocaRegistrationInput({ trials: [] }).ok, false);
    assert.equal(validateMocaRegistrationInput({ trials: [["x".repeat(121)]] }).ok, false);
  });

  it("اعتبارسنجی پاسخ قلم: غایب نباید نمره داشته باشد", () => {
    assert.equal(validateMocaItemResponse(1, { score: null, missing: true }).ok, true);
    assert.equal(validateMocaItemResponse(1, { score: 0, missing: true }).ok, false);
    assert.equal(validateMocaItemResponse(1, { score: 1, missing: false }).ok, true);
    assert.equal(validateMocaItemResponse(1, { score: 2, missing: false }).ok, false);
  });
});

describe("اصلاح تحصیلات و سقف ۳۰", () => {
  it("تحصیلات ≤ ۱۲ سال یک نمره می‌گیرد و مجموع از ۳۰ بیشتر نمی‌شود", () => {
    assert.equal(mocaEducationAdjustment(12, config), 1);
    assert.equal(mocaEducationAdjustment(13, config), 0);
    assert.equal(mocaEducationAdjustment(null, config), 0);

    const perfect = computeMocaResult({ domains: fullDomains(5), educationYears: 8, config });
    assert.equal(perfect.ok, true);
    if (perfect.ok) {
      assert.equal(perfect.value.rawTotalScore, 29);
      assert.equal(perfect.value.educationAdjustment, 1);
      assert.equal(perfect.value.adjustedTotalScore, 30);
    }
    const perfectNoEdu = computeMocaResult({ domains: fullDomains(5), educationYears: 20, config });
    if (perfectNoEdu.ok) assert.equal(perfectNoEdu.value.adjustedTotalScore, 29);
  });

  it("قاعده‌ی تحصیلات نسخه‌محور است: با config دیگر تغییر می‌کند", () => {
    const custom = {
      ...config,
      educationCorrection: { enabled: true, maxEducationYears: 10, points: 2 },
    };
    assert.equal(mocaEducationAdjustment(11, custom), 0);
    assert.equal(mocaEducationAdjustment(10, custom), 2);
    const disabled = { ...config, educationCorrection: { enabled: false, maxEducationYears: 12, points: 1 } };
    assert.equal(mocaEducationAdjustment(8, disabled), 0);
  });

  it("سال‌های تحصیلات نامعتبر رد می‌شود", () => {
    assert.equal(computeMocaResult({ domains: fullDomains(5), educationYears: -1, config }).ok, false);
    assert.equal(computeMocaResult({ domains: fullDomains(5), educationYears: 41, config }).ok, false);
  });
});

describe("ماشین حالت جلسه", () => {
  it("همه‌ی وضعیت‌های استاندارد تعریف شده‌اند", () => {
    assert.deepEqual([...MOCHA_SESSION_STATUSES], [
      "CREATED",
      "CONSENT_PENDING",
      "READY",
      "IN_PROGRESS",
      "PAUSED",
      "TECHNICAL_INTERRUPTION",
      "COMPLETED",
      "AI_PROCESSING",
      "PENDING_SPECIALIST_REVIEW",
      "FINALIZED",
      "CANCELLED",
    ]);
  });

  it("گذارهای مجاز مسیر اصلی پذیرفته و گذارهای نامعتبر رد می‌شوند", () => {
    assert.equal(canTransitionMocaSession("CREATED", "CONSENT_PENDING"), true);
    assert.equal(canTransitionMocaSession("CONSENT_PENDING", "READY"), true);
    assert.equal(canTransitionMocaSession("IN_PROGRESS", "COMPLETED"), true);
    assert.equal(canTransitionMocaSession("COMPLETED", "AI_PROCESSING"), true);
    assert.equal(canTransitionMocaSession("AI_PROCESSING", "PENDING_SPECIALIST_REVIEW"), true);
    assert.equal(canTransitionMocaSession("PENDING_SPECIALIST_REVIEW", "FINALIZED"), true);

    assert.equal(canTransitionMocaSession("CREATED", "FINALIZED"), false);
    assert.equal(canTransitionMocaSession("READY", "COMPLETED"), false);
    assert.equal(canTransitionMocaSession("FINALIZED", "IN_PROGRESS"), false);
    assert.throws(() => assertMocaTransition("CREATED", "IN_PROGRESS"), /Invalid MoCA session transition/);
    assert.doesNotThrow(() => assertMocaTransition("IN_PROGRESS", "PAUSED"));
  });

  it("وضعیت‌های پایانی خروجی ندارند و بازیابی از وقفه کنترل‌شده است", () => {
    assert.equal(isTerminalMocaStatus("FINALIZED"), true);
    assert.equal(isTerminalMocaStatus("CANCELLED"), true);
    assert.equal(isTerminalMocaStatus("IN_PROGRESS"), false);
    assert.deepEqual(allowedNextMocaStatuses("FINALIZED"), []);
    assert.equal(canResumeMocaSession("TECHNICAL_INTERRUPTION"), true);
    assert.equal(canResumeMocaSession("READY"), true);
    assert.equal(canResumeMocaSession("FINALIZED"), false);
  });

  it("وقفه‌ی مؤثر بر اجرای استاندارد نیازمند بازبینی متخصص است", () => {
    assert.equal(requiresSpecialistReviewAfterInterruption(true), true);
    assert.equal(requiresSpecialistReviewAfterInterruption(false), false);
    assert.equal(canTransitionMocaSession("TECHNICAL_INTERRUPTION", "PENDING_SPECIALIST_REVIEW"), true);
  });
});

describe("مجوز محتوا و نسخه‌بندی", () => {
  it("مانیفست نمایشی معتبر، غیربالینی و بدون محرک واقعی است", () => {
    const check = validateMocaContentManifest(DEMO_MOKA_MANIFEST);
    assert.equal(check.ok, true);
    assert.equal(DEMO_MOKA_MANIFEST.licenseStatus, "DEMO_ONLY");
    assert.equal(DEMO_MOKA_MANIFEST.approvedForClinicalUse, false);
    assert.ok(DEMO_MOKA_MANIFEST.items.every((item) => item.stimulusRef === null));
    assert.equal(DEMO_MOKA_MANIFEST.items.length, 29);
  });

  it("اجرای بالینی تا وجود مجوز AUTHORIZED مسدود است؛ نمایشی مجاز است", () => {
    assert.equal(canAdministerMoca(DEMO_MOKA_MANIFEST, "SPECIALIST").allowed, false);
    assert.equal(canAdministerMoca(DEMO_MOKA_MANIFEST, "AI_SUPERVISED").allowed, false);
    assert.equal(canAdministerMoca(DEMO_MOKA_MANIFEST, "RESEARCH_DEMO").allowed, true);

    const authorized: MocaContentManifest = {
      ...DEMO_MOKA_MANIFEST,
      licenseStatus: "AUTHORIZED",
      licenseReference: "LIC-TEST-1",
      approvedForClinicalUse: true,
    };
    assert.equal(canAdministerMoca(authorized, "SPECIALIST").allowed, true);
    assert.equal(canAdministerMoca(authorized, "AI_SUPERVISED").allowed, true);
  });

  it("ناسازگاری مجوز رد می‌شود: بالینی بدون مجوز یا با مجوز لغوشده", () => {
    const badClinical: MocaContentManifest = { ...DEMO_MOKA_MANIFEST, approvedForClinicalUse: true };
    assert.equal(validateMocaContentManifest(badClinical).ok, false);
    const revoked: MocaContentManifest = {
      ...DEMO_MOKA_MANIFEST,
      licenseStatus: "REVOKED",
      licenseReference: "LIC-X",
      approvedForClinicalUse: false,
      approvedForResearchUse: true,
    };
    assert.equal(validateMocaContentManifest(revoked).ok, false);
    assert.equal(canAdministerMoca({ ...revoked, approvedForResearchUse: false }, "RESEARCH_DEMO").allowed, false);
  });

  it("مانیفست با سقف حوزه‌ی ناهمخوان با قلم‌ها رد می‌شود (نسخه‌بندی قواعد)", () => {
    const bad: MocaContentManifest = {
      ...DEMO_MOKA_MANIFEST,
      items: DEMO_MOKA_MANIFEST.items.filter((item) => item.key !== "naming-3"),
    };
    assert.equal(validateMocaContentManifest(bad).ok, false);
  });
});

describe("کنترل دسترسی", () => {
  const session = { patientId: "patient-1", specialistId: "spec-1" };

  it("بیمار فقط جلسه‌ی خودش و متخصص فقط جلسه‌ی تعیین‌شده را می‌بیند", () => {
    assert.equal(canAccessMocaSession({ userId: "patient-1", role: "PATIENT" }, session), true);
    assert.equal(canAccessMocaSession({ userId: "patient-2", role: "PATIENT" }, session), false);
    assert.equal(canAccessMocaSession({ userId: "spec-1", role: "PSYCHOLOGIST", isApprovedSpecialist: true }, session), true);
    assert.equal(canAccessMocaSession({ userId: "spec-2", role: "PSYCHOLOGIST", isApprovedSpecialist: true }, session), false);
    assert.equal(canAccessMocaSession({ userId: "admin-1", role: "ADMIN" }, session), true);
  });

  it("بازبینی و اجرا برای بیمار و متخصص نامرتبط مجاز نیست", () => {
    assert.equal(canReviewMocaSession({ userId: "patient-1", role: "PATIENT" }, session), false);
    assert.equal(canReviewMocaSession({ userId: "spec-1", role: "PSYCHOLOGIST" }, session), true);
    assert.equal(canAdministerMocaAsSpecialist({ userId: "spec-1", role: "PSYCHOLOGIST", isApprovedSpecialist: true }), true);
    assert.equal(canAdministerMocaAsSpecialist({ userId: "spec-1", role: "PSYCHOLOGIST", isApprovedSpecialist: false }), false);
    assert.equal(canAdministerMocaAsSpecialist({ userId: "patient-1", role: "PATIENT" }), false);
    assert.equal(canAdministerMocaAsSpecialist({ userId: "admin-1", role: "ADMIN" }), true);
  });
});

describe("فاز ۲: دارایی‌های محرک و ایمنی محتوا", () => {
  const authorizedImage: MocaStimulusAsset = {
    stimulusId: "moca-fa-1.0.0-clock",
    assessmentVersion: "fa-1.0.0",
    itemKey: "clock-drawing",
    kind: "image-png",
    path: "/moca-assets/clinical/clock.png",
    displayWidth: 1200,
    displayHeight: 900,
    licenseStatus: "AUTHORIZED",
    approvedForClinicalUse: true,
    area: "clinical",
    contentHash: "a".repeat(64),
    generated: false,
    altTextFa: "محرک مجاز",
  };

  it("همه‌ی دارایی‌های نمایشی فاز ۱ معتبر و غیرقابل استفاده‌ی بالینی‌اند", () => {
    assert.equal(DEMO_STIMULUS_ASSETS.length, 29);
    for (const asset of DEMO_STIMULUS_ASSETS) {
      assert.equal(validateStimulusAsset(asset).ok, true, asset.stimulusId);
      assert.equal(isClinicallyUsableStimulus(asset), false);
      assert.equal(asset.path, null);
    }
    assert.equal(mocaStimulusId("fa-demo-1.0.0", "naming-1"), "moca-fa-demo-1.0.0-naming-1");
  });

  it("دارایی مجاز بالینی با مسیر و هش درست عبور می‌کند", () => {
    assert.equal(validateStimulusAsset(authorizedImage).ok, true);
    assert.equal(isClinicallyUsableStimulus(authorizedImage), true);
    assert.equal(canPromoteStimulusToClinical(authorizedImage, "LIC-1").allowed, true);
  });

  it("تصویر تولیدشده هرگز بالینی نمی‌شود (ضد استفاده‌ی تصادفی سرمایه‌ای)", () => {
    const generated: MocaStimulusAsset = { ...authorizedImage, generated: true };
    assert.equal(validateStimulusAsset(generated).ok, false);
    assert.equal(isClinicallyUsableStimulus(generated), false);
    const gate = canPromoteStimulusToClinical(generated, "LIC-1");
    assert.equal(gate.allowed, false);
    assert.match(gate.reason, /تولیدشده/);
  });

  it("مسیر خارج از پوشه‌ی ناحیه، دور زدن با .. و پسوند ناهمخوان رد می‌شود", () => {
    assert.equal(validateStimulusAsset({ ...authorizedImage, path: "/moca-assets/demo/clock.png" }).ok, false);
    assert.equal(validateStimulusAsset({ ...authorizedImage, path: "/moca-assets/clinical/../demo/clock.png" }).ok, false);
    assert.equal(validateStimulusAsset({ ...authorizedImage, path: "/moca-assets/clinical/clock.webp" }).ok, false);
    assert.equal(validateStimulusAsset({ ...authorizedImage, contentHash: "xyz" }).ok, false);
    assert.equal(validateStimulusAsset({ ...authorizedImage, displayWidth: 0 }).ok, false);
  });

  it("محتوای نمایشی در پوشه‌ی clinical یا با تأیید بالینی رد می‌شود", () => {
    const demo = DEMO_STIMULUS_ASSETS[0];
    assert.equal(validateStimulusAsset({ ...demo, area: "clinical" }).ok, false);
    assert.equal(validateStimulusAsset({ ...demo, approvedForClinicalUse: true }).ok, false);
    // تصویر تمرینی رنگی: معتبر است ولی بالینی نیست
    assert.equal(validateStimulusAsset(PRACTICE_ILLUSTRATION_ASSET).ok, true);
    assert.equal(isClinicallyUsableStimulus(PRACTICE_ILLUSTRATION_ASSET), false);
    assert.equal(canPromoteStimulusToClinical(PRACTICE_ILLUSTRATION_ASSET, "LIC-1").allowed, false);
  });

  it("ارتقای بالینی بدون مجوز یا ارجاع مجوز رد می‌شود", () => {
    const pending: MocaStimulusAsset = { ...authorizedImage, licenseStatus: "PENDING", approvedForClinicalUse: false };
    assert.equal(canPromoteStimulusToClinical(pending, "LIC-1").allowed, false);
    assert.equal(canPromoteStimulusToClinical(authorizedImage, null).allowed, false);
    assert.equal(canPromoteStimulusToClinical(authorizedImage, "").allowed, false);
  });
});

describe("فاز ۲: مدل نقاشی دیجیتال", () => {
  it("نرمال‌سازی مختصات و فشار را کلمپ می‌کند", () => {
    const point = normalizeDrawingPoint(150, 50, { left: 100, top: 50, width: 200, height: 100 }, 250, 0);
    assert.deepEqual(point, { x: 0.25, y: 0, t: 250, pressure: 0.5 });
    const beyond = normalizeDrawingPoint(1000, 50, { left: 0, top: 0, width: 200, height: 100 }, 10, 2);
    assert.equal(beyond.x, 1.5);
    assert.equal(beyond.pressure, 1);
  });

  it("آمار نقاشی: ضربه، برداشتن قلم، پاک‌کن و مدت جداگانه شمرده می‌شوند", () => {
    const strokes: MocaStroke[] = [
      { kind: "draw", points: [{ x: 0.1, y: 0.1, t: 0, pressure: 0.5 }, { x: 0.2, y: 0.2, t: 100, pressure: 0.6 }] },
      { kind: "draw", points: [{ x: 0.3, y: 0.3, t: 300, pressure: 0.5 }] },
      { kind: "erase", points: [{ x: 0.15, y: 0.15, t: 500, pressure: 0.5 }] },
    ];
    const stats = computeDrawingStats(strokes);
    assert.equal(stats.drawStrokeCount, 2);
    assert.equal(stats.penLiftCount, 2);
    assert.equal(stats.erasureStrokeCount, 1);
    assert.equal(stats.totalPoints, 4);
    assert.equal(stats.durationMs, 500);
    assert.equal(stats.averagePointsPerDrawStroke, 2);
    assert.equal(computeDrawingStats([]).averagePointsPerDrawStroke, null);
  });

  it("اعتبارسنجی کپچر: زمان نزولی و مختصه‌ی خارج از بازه رد می‌شود", () => {
    const ok = validateMocaDrawingCapture({
      strokes: [{ kind: "draw", points: [{ x: 0.1, y: 0.2, t: 0, pressure: 0.7 }, { x: 0.3, y: 0.4, t: 120, pressure: 0.8 }] }],
      widthPx: 800,
      heightPx: 600,
      durationMs: 120,
      imagePngDataUrl: "data:image/png;base64,AAAA",
    });
    assert.equal(ok.ok, true);
    assert.equal(
      validateMocaDrawingCapture({
        strokes: [{ kind: "draw", points: [{ x: 0.1, y: 0.2, t: 100, pressure: 0.5 }, { x: 0.2, y: 0.2, t: 50, pressure: 0.5 }] }],
        widthPx: 800,
        heightPx: 600,
      }).ok,
      false,
    );
    assert.equal(
      validateMocaDrawingCapture({
        strokes: [{ kind: "draw", points: [{ x: 2, y: 0.2, t: 0, pressure: 0.5 }] }],
        widthPx: 800,
        heightPx: 600,
      }).ok,
      false,
    );
  });
});

describe("فاز ۲: جریان اجرا و سازگاری دستگاه", () => {
  it("ترتیب صفحه‌ها همان زنجیره‌ی استاندارد است", () => {
    assert.deepEqual([...MOCHA_FLOW_STEPS], [
      "welcome",
      "consent",
      "device-check",
      "mic-check",
      "speaker-check",
      "practice",
      "execution",
      "completion",
    ]);
    assert.equal(nextMocaFlowStep("consent"), "device-check");
    assert.equal(nextMocaFlowStep("completion"), null);
    assert.equal(mocaFlowStepIndex("execution"), 6);
  });

  it("گارد هر صفحه عبور بدون شرط قبلی را می‌بندد", () => {
    const state = { ...INITIAL_MOCHA_FLOW_STATE };
    assert.equal(canAdvanceMocaFlow("welcome", state), true);
    assert.equal(canAdvanceMocaFlow("consent", state), false);
    assert.equal(canAdvanceMocaFlow("device-check", state), false);
    assert.equal(canAdvanceMocaFlow("mic-check", state), false);
    assert.equal(canAdvanceMocaFlow("speaker-check", state), false);
    assert.equal(canAdvanceMocaFlow("practice", state), false);

    state.consentGranted = true;
    assert.equal(canAdvanceMocaFlow("consent", state), true);
    state.deviceChecked = true;
    state.micResult = "skip";
    assert.equal(canAdvanceMocaFlow("mic-check", state), true);
    state.speakerHeard = true;
    state.practiceDone = true;
    assert.equal(canAdvanceMocaFlow("practice", state), true);
    assert.equal(canAdvanceMocaFlow("completion", state), false);
  });

  it("ارزیابی دستگاه: آماده، هشدار و نامناسب درست تشخیص داده می‌شود", () => {
    const good = evaluateMocaDevice({
      hasTouch: true,
      hasFinePointer: true,
      screenWidth: 1024,
      screenHeight: 768,
      hasWebAudio: true,
      hasGetUserMedia: true,
      hasCanvas: true,
    });
    assert.equal(good.ready, true);
    assert.equal(good.failureCount, 0);

    const noCanvas = evaluateMocaDevice({
      hasTouch: true,
      hasFinePointer: false,
      screenWidth: 800,
      screenHeight: 600,
      hasWebAudio: true,
      hasGetUserMedia: false,
      hasCanvas: false,
    });
    assert.equal(noCanvas.ready, false);
    assert.ok(noCanvas.failureCount >= 1);

    const small = evaluateMocaDevice({
      hasTouch: false,
      hasFinePointer: true,
      screenWidth: 320,
      screenHeight: 480,
      hasWebAudio: false,
      hasGetUserMedia: true,
      hasCanvas: true,
    });
    assert.equal(small.ready, true);
    assert.ok(small.warningCount >= 1);
    assert.ok(small.items.some((item) => item.key === "screen" && item.status === "fail"));
  });
});
