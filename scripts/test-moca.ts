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
  INTERFACE_COVER_ASSET,
  PRACTICE_ILLUSTRATION_ASSET,
  PRACTICE_POINT_ASSET,
  collectStimulusPreloadUrls,
  computeAssetContentHash,
  defaultPermittedUsage,
  isClinicallyUsableStimulus,
  toStimulusAssetJson,
  validateStimulusAsset,
  verifyStimulusAssetHash,
  canPromoteStimulusToClinical,
  mocaStimulusId,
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
import {
  applyControlledVariants,
  normalizeForComparison,
  normalizePersianText,
  normalizePersianTranscript,
  tokenizePersian,
} from "../src/lib/moca/normalize-fa";
import { analyzeAudioLevels, DEFAULT_AUDIO_QUALITY_CONFIG } from "../src/lib/moca/audio-quality";
import { technicalFlag } from "../src/lib/moca/failures";
import {
  DEFAULT_MOCHA_INSTRUCTION_POLICY,
  applyPlaybackEvent,
  createPlaybackLog,
  demoInstructionClipFor,
  remainingReplays,
  validateInstructionClip,
  type MocaPlaybackEvent,
} from "../src/lib/moca/instructions";
import {
  DEMO_VERBAL_TASKS,
  validateMocaVerbalPlan,
  validateMocaVerbalResponse,
  type MocaVerbalResponseRecord,
} from "../src/lib/moca/verbal-tasks";
import {
  createVerbalController,
  transitionVerbalController,
} from "../src/lib/moca/controller";
import {
  assessTranscription,
  normalizeTranscription,
  type MocaTranscriptionResult,
} from "../src/lib/moca/stt";
import { analyzeDrawing } from "../src/lib/moca/ai/features-drawing";
import { analyzeSpeech } from "../src/lib/moca/ai/features-speech";
import { matchMemoryResponse, matchNumericSequence, matchOrientationAnswer } from "../src/lib/moca/ai/matching";
import { DEMO_MOKA_RUBRIC } from "../src/lib/moca/ai/rubric";
import { aggregateApprovedScores, evaluateItem } from "../src/lib/moca/ai/pipeline";
import { toAiEvaluationJson } from "../src/lib/moca/ai/types";
import {
  clinicalModeMissingRequirements,
  resolveMocaFeatureFlags,
} from "../src/lib/moca/feature-flags";
import {
  buildLongitudinalSeries,
  domainChangeSummary,
  type LongitudinalPointInput,
} from "../src/lib/moca/longitudinal";
import {
  blandAltman,
  classifyAtCutoff,
  icc21,
  pearson,
  rocCurve,
  susScore,
} from "../src/lib/moca/validation-stats";
import { findPurgeCandidates, resolveRetentionDays } from "../src/lib/moca/retention";
import {
  buildMocaBiomarkersCsv,
  buildMocaItemsCsv,
  buildMocaSummaryCsv,
  mocaResearchPseudonym,
} from "../src/lib/moca/export";
import {
  createTaskRuntime,
  transitionTaskRuntime,
} from "../src/lib/moca/task-runtime";
import { analyzeFluency } from "../src/lib/moca/fluency";
import {
  buildAuditoryToneSequence,
  evaluateToneTaps,
} from "../src/lib/moca/attention-audio";
import {
  TRAIL_CORRECT_SEQUENCE,
  TRAIL_DEMONSTRATION_LINKS,
  TRAIL_END_NODE_ID,
  TRAIL_NODES,
  TRAIL_START_NODE_ID,
  trailNodeById,
} from "../src/lib/moca/trail-geometry";
import { SUPPLIED_CUBE_ASSET } from "../src/lib/moca/multimedia";
import { buildCognitiveMetrics, drawingMetrics, speechRateWpm, maxRepeatedTokenRun } from "../src/lib/moca/cognitive-metrics";
import { buildMemoryProfile } from "../src/lib/moca/memory-profile";
import {
  ADMIN_MODULES,
  SECRETARY_DEFAULT_MODULES,
  canAccessAdminModule,
  parseAdminPermissions,
  serializeAdminPermissions,
} from "../src/lib/auth/permissions";
import { BodyTooLargeError, readBodyWithLimit } from "../src/lib/moca/upload-guard";
import { memoryTaskSchedule } from "../src/lib/moca/verbal-tasks";
import { transcriptionJobKey } from "../src/lib/moca/stt";
import { analyzeClockDrawing } from "../src/lib/moca/ai/analyzers/clock-drawing";
import { analyzeCubeDrawing } from "../src/lib/moca/ai/analyzers/cube-drawing";
import { analyzeTrailMaking } from "../src/lib/moca/ai/analyzers/trail-making";
import { classifyNaming } from "../src/lib/moca/ai/analyzers/naming";
import { analyzeMemory } from "../src/lib/moca/ai/analyzers/memory";
import { analyzeSerialSubtraction } from "../src/lib/moca/ai/analyzers/attention";
import { alignRepetition } from "../src/lib/moca/ai/analyzers/repetition";
import { analyzeFluencyEligibility } from "../src/lib/moca/ai/analyzers/fluency";
import { classifyAbstraction } from "../src/lib/moca/ai/analyzers/abstraction";
import { buildStandardScoringResult } from "../src/lib/moca/ai/standard-scoring";
import { validateAiEvaluationResult, validateReviewDecision } from "../src/lib/moca/ai/clinical-review";
import { generateInterpretationDraft } from "../src/lib/moca/interpretation";
import { summarizeAiPerformance, summarizeAiSubgroups } from "../src/lib/moca/ai-monitor";
import { detectTranscriptionFlags, hasRepeatedLoop, transcriptsDisagree } from "../src/lib/moca/transcription-quality";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sniffAudio } from "../src/lib/applicant";
import { DEFAULT_AUDITORY_ATTENTION_CONFIG } from "../src/lib/moca/attention-audio";
import {
  aggregateWerByGroup,
  allocateSequenceStream,
  assessResearchDataQuality,
  cerBreakdown,
  diagnosticAccuracy,
  nextPseudonymCode,
  reliableChangeIndex,
  standardErrorOfMeasurement,
  werBreakdown,
  wilsonInterval,
} from "../src/lib/moca/research-analytics";
import { isTransientSttError, sttRetryDelayMs } from "../src/lib/moca/stt";
import {
  ALL_MULTIMEDIA_ENTRIES,
  CUBE_STIMULUS_ASSETS,
  NAMING_STIMULUS_ASSETS,
  NAMING_STIMULUS_ORDER,
  STIMULUS_TOKEN_TO_ASSET,
  sanitizeSvg,
  stimulusTokenForAsset,
  CLINICAL_AUDIO_REQUIREMENTS,
  INTERFACE_IMAGE_PROMPTS,
  INTERFACE_IMAGE_REQUIREMENTS,
  NONCLINICAL_AUDIO_SCRIPTS,
  analyzePcmSamples,
  assessAudioQuality,
  isClinicallyUsableMultimedia,
  parseCvClockStrokesResponse,
  parseWavHeader,
  sniffImageKind,
  validateMultimediaEntry,
} from "../src/lib/moca/multimedia";
import {
  descriptiveStats,
  spearman,
  weightedKappaQuadratic,
  meanAbsoluteError,
  rootMeanSquareError,
  pearsonWithCI,
  iccBootstrapCI,
} from "../src/lib/moca/validation-stats";
import {
  buildMocaDictionaryCsv,
  buildMocaValidationCsv,
  MOCA_DICTIONARY_ROWS,
  MOCA_VALIDATION_HEADERS,
} from "../src/lib/moca/export";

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

  it("متخصص لغوتأییدشده با انتساب قدیمی دسترسی مشاهده/بازبینی ندارد (فاز ۶)", () => {
    const stale = { userId: "spec-1", role: "PSYCHOLOGIST", isApprovedSpecialist: false };
    assert.equal(canAccessMocaSession(stale, session), false);
    assert.equal(canReviewMocaSession(stale, session), false);
    // بیمار صاحب جلسه از پرچم متخصص بی‌تأثیر است
    assert.equal(canAccessMocaSession({ userId: "patient-1", role: "PATIENT", isApprovedSpecialist: false }, session), true);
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

describe("فاز ۳: نرمال‌سازی متن فارسی", () => {
  it("نویسه‌های عربی، اعراب، کشیدن، نیم‌فاصله و ارقام نرمال می‌شوند", () => {
    assert.equal(normalizePersianText("كتابٌ ۱۲۳"), "کتاب 123");
    assert.equal(normalizePersianText("يــك ٤٥"), "یک 45");
    assert.equal(normalizePersianText("می‌خواهم  بروم"), "می خواهم بروم");
    assert.equal(normalizePersianText("  سلام   دنیا  "), "سلام دنیا");
    assert.equal(normalizePersianText("ةىؤ"), "هیو");
  });

  it("متن اصلی در کنار نسخه‌ی نرمال حفظ می‌شود", () => {
    const result = normalizePersianTranscript("كتابٌ");
    assert.equal(result.original, "كتابٌ");
    assert.equal(result.normalized, "کتاب");
  });

  it("گونه‌های املایی فقط با نقشه‌ی کنترل‌شده‌ی پروتکل اعمال می‌شوند", () => {
    assert.equal(normalizeForComparison("می‌خواهم AbC"), "می خواهم abc");
    assert.equal(applyControlledVariants("رنگ ابی است", { ابی: "آبی" }), "رنگ آبی است");
    assert.deepEqual(tokenizePersian("سلام دنیا"), ["سلام", "دنیا"]);
  });
});

describe("فاز ۳: تحلیل کیفیت صدا و تشخیص گفتار", () => {
  it("گفتار واضح به‌عنوان good و پرچم‌دارنشده تشخیص داده می‌شود", () => {
    const samples = Array.from({ length: 20 }, (_, i) => ({ tMs: i * 100, rms: 0.3 }));
    const report = analyzeAudioLevels(samples);
    assert.equal(report.quality, "good");
    assert.equal(report.voiceDetected, true);
    assert.deepEqual(report.flags, []);
    assert.ok(report.speechMs >= 1900);
  });

  it("سکوت کامل silent و بدون گفتار است (نه نقص شناختی)", () => {
    const samples = Array.from({ length: 20 }, (_, i) => ({ tMs: i * 100, rms: 0.005 }));
    const report = analyzeAudioLevels(samples);
    assert.equal(report.quality, "silent");
    assert.equal(report.voiceDetected, false);
    assert.ok(report.flags.includes("no-speech-detected"));
    assert.ok(report.flags.includes("mostly-silence"));
    assert.equal(report.longestSilenceMs, 2000);
  });

  it("نویز شدید excessive-noise پرچم می‌خورد", () => {
    const samples = Array.from({ length: 10 }, (_, i) => ({ tMs: i * 100, rms: 0.95 }));
    const report = analyzeAudioLevels(samples);
    assert.equal(report.quality, "noisy");
    assert.ok(report.flags.includes("excessive-noise"));
  });

  it("نمونه‌ی خالی گزارش سکوت امن می‌دهد و آستانه‌های سفارشی اعمال می‌شوند", () => {
    assert.deepEqual(analyzeAudioLevels([]).flags, ["no-speech-detected"]);
    const report = analyzeAudioLevels([{ tMs: 0, rms: 0.05 }, { tMs: 100, rms: 0.05 }], {
      ...DEFAULT_AUDIO_QUALITY_CONFIG,
      voiceThresholdRms: 0.04,
      minSpeechMs: 100,
    });
    assert.equal(report.voiceDetected, true);
  });
});

describe("فاز ۳: سیاست دستور صوتی و دفتر پخش", () => {
  const policy = DEFAULT_MOCHA_INSTRUCTION_POLICY;
  const ev = (type: MocaPlaybackEvent["type"], actor: MocaPlaybackEvent["actor"] = "patient"): MocaPlaybackEvent => ({
    type,
    instructionId: "instr-1",
    atMs: 1000,
    actor,
  });

  it("سقف تکرار نسخه قطعی است: پس از ۱+maxReplays پخش رد می‌شود", () => {
    let log = createPlaybackLog("instr-1");
    let result = applyPlaybackEvent(log, ev("play-started"), policy);
    assert.equal(result.accepted, true);
    log = result.log;
    result = applyPlaybackEvent(log, ev("replay-requested"), policy);
    assert.equal(result.accepted, true);
    log = applyPlaybackEvent(log, ev("play-started"), policy).log;
    assert.equal(log.plays, 2);
    assert.equal(remainingReplays(log, policy), 0);
    result = applyPlaybackEvent(log, ev("replay-requested"), policy);
    assert.equal(result.accepted, false);
    result = applyPlaybackEvent(log, ev("play-started"), policy);
    assert.equal(result.accepted, false);
  });

  it("رد کردن دستور برای بیمار مجاز نیست مگر سیاست اجازه دهد", () => {
    const log = createPlaybackLog("instr-1");
    assert.equal(applyPlaybackEvent(log, ev("play-skipped", "patient"), policy).accepted, false);
    assert.equal(applyPlaybackEvent(log, ev("play-skipped", "specialist"), policy).accepted, true);
    const permissive = { ...policy, allowSkipByPatient: true };
    assert.equal(applyPlaybackEvent(log, ev("play-skipped", "patient"), permissive).accepted, true);
  });

  it("رویداد دستور دیگر رد می‌شود و خرابی پخش ثبت می‌شود", () => {
    const log = createPlaybackLog("instr-1");
    const wrong = applyPlaybackEvent(log, { ...ev("play-started"), instructionId: "other" }, policy);
    assert.equal(wrong.accepted, false);
    const failed = applyPlaybackEvent(log, ev("play-failed", "system"), policy);
    assert.equal(failed.accepted, true);
    assert.equal(failed.log.failed, true);
  });

  it("اعتبارسنجی کلیپ: tts بدون تأیید و ضبط‌شده بدون مسیر امن رد می‌شود", () => {
    const clip = demoInstructionClipFor("naming-1");
    assert.equal(validateInstructionClip(clip).ok, true);
    assert.equal(validateInstructionClip({ ...clip, ttsApproved: false }).ok, false);
    assert.equal(validateInstructionClip({ ...clip, kind: "prerecorded", path: "/etc/passwd.mp3" }).ok, false);
    assert.equal(
      validateInstructionClip({ ...clip, kind: "prerecorded", path: "/moca-assets/demo/instr.mp3", textFa: null }).ok,
      true,
    );
    assert.equal(validateInstructionClip({ ...clip, kind: "text-only", path: "/x.mp3" }).ok, false);
  });
});

describe("فاز ۳: برنامه‌ی تکالیف و زمان‌بندی حافظه", () => {
  it("برنامه‌ی نمایشی معتبر است: ثبت قبل از یادآوری و فعالیت مداخله‌گر کافی", () => {
    assert.equal(validateMocaVerbalPlan(DEMO_VERBAL_TASKS).ok, true);
    const registration = DEMO_VERBAL_TASKS.findIndex((t) => t.phase === "registration");
    const delayed = DEMO_VERBAL_TASKS.findIndex((t) => t.phase === "delayed-recall");
    assert.ok(registration >= 0 && delayed > registration + 3);
  });

  it("برنامه‌ی نادرست رد می‌شود: یادآوری بدون مداخله یا با متن هدف", () => {
    const squeezed = DEMO_VERBAL_TASKS.filter(
      (task) => task.phase !== "intervening" || task.itemKey.startsWith("naming"),
    );
    // حذف تقریباً همه‌ی مداخله‌گرها فاصله را زیر حداقل می‌کند
    assert.equal(validateMocaVerbalPlan(squeezed.filter((t) => !t.itemKey.startsWith("naming-2") && t.itemKey !== "naming-3")).ok, false);
    const withTarget = DEMO_VERBAL_TASKS.map((task) =>
      task.itemKey === "delayed-recall-word-1" ? ({ ...task, stimulusText: "واژه" } as never) : task,
    );
    assert.equal(validateMocaVerbalPlan(withTarget).ok, false);
  });

  it("اعتبارسنجی پاسخ کلامی: سرنخ فقط در یادآوری و پاسخ صوتی نیازمند مدت است", () => {
    const base: MocaVerbalResponseRecord = {
      itemKey: "naming-1",
      domain: "naming",
      mode: "text",
      transcriptOriginal: "گربه",
      transcriptNormalized: "گربه",
      recordingUploadId: null,
      durationMs: null,
      missing: false,
      cueLevel: null,
      qualityFlags: [],
    };
    assert.equal(validateMocaVerbalResponse(base).ok, true);
    assert.equal(validateMocaVerbalResponse({ ...base, cueLevel: "category" }).ok, false);
    assert.equal(
      validateMocaVerbalResponse({
        ...base,
        itemKey: "delayed-recall-word-1",
        domain: "delayedRecall",
        cueLevel: "spontaneous",
      }).ok,
      true,
    );
    assert.equal(
      validateMocaVerbalResponse({ ...base, mode: "audio", transcriptOriginal: null, durationMs: null }).ok,
      false,
    );
    assert.equal(validateMocaVerbalResponse({ ...base, qualityFlags: ["bogus-flag"] }).ok, false);
  });
});

describe("فاز ۳: کنترلر قطعی اجرا", () => {
  const tasks = DEMO_VERBAL_TASKS;
  const textRecord = (itemKey: string, domain: MocaVerbalResponseRecord["domain"]): MocaVerbalResponseRecord => ({
    itemKey,
    domain,
    mode: "text",
    transcriptOriginal: "نمونه",
    transcriptNormalized: "نمونه",
    recordingUploadId: null,
    durationMs: null,
    missing: false,
    cueLevel: domain === "delayedRecall" ? "spontaneous" : null,
    qualityFlags: [],
  });

  it("ترتیب اجباری است: پاسخ قبل از دستور و عبور زودهنگام رد می‌شود", () => {
    let state = createVerbalController(tasks);
    const first = tasks[0];
    assert.equal(
      transitionVerbalController(state, { type: "RESPONSE_RECORDED", itemKey: first.itemKey, response: textRecord(first.itemKey, first.domain), actor: "patient" }, tasks).accepted,
      false,
    );
    assert.equal(transitionVerbalController(state, { type: "ADVANCE", actor: "patient" }, tasks).accepted, false);
    state = transitionVerbalController(state, { type: "INSTRUCTION_COMPLETED", itemKey: first.itemKey }, tasks).state;
    assert.equal(state.phase, "awaiting-response");
    const done = transitionVerbalController(
      state,
      { type: "RESPONSE_RECORDED", itemKey: first.itemKey, response: textRecord(first.itemKey, first.domain), actor: "patient" },
      tasks,
    );
    assert.equal(done.accepted, true);
    assert.equal(done.state.phase, "completed-task");
    const advanced = transitionVerbalController(done.state, { type: "ADVANCE", actor: "patient" }, tasks);
    assert.equal(advanced.accepted, true);
    assert.equal(advanced.state.taskIndex, 1);
    assert.equal(advanced.state.phase, "awaiting-instruction");
  });

  it("قلم ناهمخوان و رویداد ناشناخته رد می‌شوند — مدل زبانی راهی برای تغییر مسیر ندارد", () => {
    const state = createVerbalController(tasks);
    const unknown = { type: "CHANGE_QUESTION", itemKey: "naming-1" } as never;
    assert.equal(transitionVerbalController(state, unknown, tasks).accepted, false);
    assert.equal(
      transitionVerbalController(state, { type: "INSTRUCTION_COMPLETED", itemKey: "naming-2" }, tasks).accepted,
      false,
    );
  });

  it("خرابی فنی قلم را پرچم می‌زند و عبور منوط به تأیید متخصص است", () => {
    let state = createVerbalController(tasks);
    const first = tasks[0];
    state = transitionVerbalController(state, { type: "INSTRUCTION_COMPLETED", itemKey: first.itemKey }, tasks).state;
    const flagged = transitionVerbalController(
      state,
      { type: "TECHNICAL_FAILURE", itemKey: first.itemKey, flag: technicalFlag("microphone-unavailable", first.itemKey) },
      tasks,
    );
    assert.equal(flagged.accepted, true);
    assert.equal(flagged.state.phase, "flagged-review");
    assert.equal(transitionVerbalController(flagged.state, { type: "ADVANCE", actor: "patient" }, tasks).accepted, false);
    assert.equal(
      transitionVerbalController(
        flagged.state,
        { type: "REVIEW_ACKNOWLEDGED", itemKey: first.itemKey, actor: "patient" as never },
        tasks,
      ).accepted,
      false,
    );
    const acked = transitionVerbalController(
      flagged.state,
      { type: "REVIEW_ACKNOWLEDGED", itemKey: first.itemKey, actor: "specialist" },
      tasks,
    );
    assert.equal(acked.accepted, true);
    assert.equal(acked.state.phase, "awaiting-response");
    assert.equal(acked.state.flags.length, 1);
    assert.equal(acked.state.flags[0].cognitiveInterpretation, null);
  });

  it("سرنخ یادآوری: فقط پس از خودانگیخته و جدا از آن ثبت می‌شود", () => {
    const delayedTasks = DEMO_VERBAL_TASKS.filter((task) => task.domain === "delayedRecall");
    const task = delayedTasks[0];
    let state = createVerbalController(DEMO_VERBAL_TASKS);
    // پیمایش مستقیم تا قلم یادآوری با جهش شاخص (برای تست واحد): حالت دستی می‌سازیم
    state = { ...state, taskIndex: DEMO_VERBAL_TASKS.indexOf(task), phase: "awaiting-response" };
    const promptedEarly = transitionVerbalController(
      state,
      {
        type: "RESPONSE_RECORDED",
        itemKey: task.itemKey,
        response: { ...textRecord(task.itemKey, "delayedRecall"), cueLevel: "category" },
        actor: "patient",
      },
      DEMO_VERBAL_TASKS,
    );
    assert.equal(promptedEarly.accepted, false);
    const spontaneous = transitionVerbalController(
      state,
      { type: "RESPONSE_RECORDED", itemKey: task.itemKey, response: textRecord(task.itemKey, "delayedRecall"), actor: "patient" },
      DEMO_VERBAL_TASKS,
    );
    assert.equal(spontaneous.accepted, true);
    const prompted = transitionVerbalController(
      spontaneous.state,
      {
        type: "RESPONSE_RECORDED",
        itemKey: task.itemKey,
        response: { ...textRecord(task.itemKey, "delayedRecall"), cueLevel: "category" },
        actor: "patient",
      },
      DEMO_VERBAL_TASKS,
    );
    assert.equal(prompted.accepted, true);
    assert.equal(prompted.state.responses.length, 2);
    assert.equal(prompted.state.responses[0].cueLevel, "spontaneous");
    assert.equal(prompted.state.responses[1].cueLevel, "category");
  });
});

describe("فاز ۳: ارزیابی رونویسی و نرمال‌سازی آن", () => {
  const baseResult: MocaTranscriptionResult = {
    text: "كتابٌ ۱۲٣",
    words: [
      { text: "كتابٌ", startMs: 0, endMs: 400, confidence: 0.9 },
      { text: "۱۲٣", startMs: 500, endMs: 900, confidence: 0.4 },
    ],
    confidence: 0.65,
    provider: "local-whisper",
    model: "small",
    durationMs: 1200,
    language: "fa-IR",
  };

  it("اعتماد پایین فقط پرچم فنی می‌سازد، هرگز پرچم شناختی", () => {
    const low: MocaTranscriptionResult = { ...baseResult, confidence: 0.3 };
    const assessed = assessTranscription(low, "naming-1");
    assert.equal(assessed.lowConfidence, true);
    assert.equal(assessed.flags[0].kind, "low-transcription-confidence");
    assert.equal(assessed.flags[0].cognitiveInterpretation, null);
    assert.equal(assessTranscription(baseResult, null).lowConfidence, false);
    assert.equal(assessTranscription({ ...baseResult, confidence: null }, null).lowConfidence, false);
  });

  it("نرمال‌سازی رونویسی متن و واژه‌های خام را حفظ و نسخه‌ی نرمال جدا می‌دهد", () => {
    const normalized = normalizeTranscription(baseResult);
    assert.equal(normalized.text, "كتابٌ ۱۲٣");
    assert.equal(normalized.normalizedText, "کتاب 123");
    assert.equal(normalized.words[0].text, "كتابٌ");
    assert.equal(normalized.normalizedWords[0].normalizedText, "کتاب");
    assert.equal(normalized.normalizedWords[1].normalizedText, "123");
    assert.equal(normalized.normalizedWords[1].confidence, 0.4);
  });
});

describe("فاز ۴: ویژگی‌های نقاشی", () => {
  const strokes: MocaStroke[] = [
    {
      kind: "draw",
      points: [
        { x: 0.2, y: 0.2, t: 0, pressure: 0.6 },
        { x: 0.8, y: 0.2, t: 200, pressure: 0.6 },
        { x: 0.8, y: 0.8, t: 400, pressure: 0.6 },
        { x: 0.2, y: 0.8, t: 600, pressure: 0.6 },
        { x: 0.2, y: 0.2, t: 800, pressure: 0.6 },
      ],
    },
    { kind: "erase", points: [{ x: 0.5, y: 0.5, t: 1500, pressure: 0.5 }] },
    { kind: "draw", points: [{ x: 0.5, y: 0.5, t: 2000, pressure: 0.7 }, { x: 0.5, y: 0.3, t: 2200, pressure: 0.7 }] },
  ];

  it("تعداد ضربه، مکث، پاک‌کن و کادر محاطی درست استخراج می‌شوند", () => {
    const features = analyzeDrawing(strokes);
    assert.equal(features.drawStrokeCount, 2);
    assert.equal(features.erasureCount, 1);
    assert.equal(features.penLiftCount, 2);
    assert.equal(features.pauseCount, 1);
    assert.equal(features.pauseTotalMs, 1200);
    assert.equal(features.boundingBox?.width, 0.6);
    assert.equal(features.boundingBox?.height, 0.6);
    assert.ok(features.totalPathLength > 2);
    assert.deepEqual(features.structuralDeviations, []);
  });

  it("بسته‌بودن شکل و تقاطع خودی هندسی سنجیده می‌شود", () => {
    const features = analyzeDrawing(strokes);
    assert.equal(features.closureGap, 0);
    assert.ok(features.convexHullArea > 0.3);
    const crossing: MocaStroke[] = [
      { kind: "draw", points: [{ x: 0.1, y: 0.1, t: 0, pressure: 0.5 }, { x: 0.9, y: 0.9, t: 100, pressure: 0.5 }] },
      { kind: "draw", points: [{ x: 0.1, y: 0.9, t: 200, pressure: 0.5 }, { x: 0.9, y: 0.1, t: 300, pressure: 0.5 }] },
    ];
    assert.equal(analyzeDrawing(crossing).selfIntersections, 1);
  });

  it("نقاشی خالی و تک‌ضربه‌ای انحراف ساختاری می‌گیرند (بدون قضاوت بالینی)", () => {
    assert.deepEqual(analyzeDrawing([]).structuralDeviations, ["empty-drawing"]);
    const single = analyzeDrawing([strokes[0]]);
    assert.ok(single.structuralDeviations.includes("single-stroke"));
  });
});

describe("فاز ۴: ویژگی‌های گفتار و تطبیق", () => {
  it("تکرار، واژه‌های یکتا و نامزدهای پاسخ استخراج می‌شوند", () => {
    const features = analyzeSpeech({
      transcriptNormalized: "سیب سیب کتاب مداد کتاب",
      durationMs: 5000,
      responseLatencyMs: 800,
    });
    assert.equal(features.totalWordCount, 5);
    assert.equal(features.uniqueWordCount, 3);
    assert.equal(features.adjacentRepetitionCount, 1);
    assert.deepEqual(features.repeatedTokens, ["سیب", "کتاب"]);
    assert.deepEqual(features.relevantCandidates, ["سیب", "کتاب", "مداد"]);
    assert.equal(features.latencyMs, 800);
  });

  it("مکث‌های بین‌واژه‌ای از زمان‌بندی واژه‌ها محاسبه می‌شوند", () => {
    const features = analyzeSpeech({
      transcriptNormalized: "الف ب",
      words: [
        { text: "الف", startMs: 0, endMs: 300, confidence: 0.9 },
        { text: "ب", startMs: 1200, endMs: 1500, confidence: 0.8 },
      ],
    });
    assert.equal(features.pauseCount, 1);
    assert.equal(features.pauseTotalMs, 900);
    assert.equal(features.speechDurationMs, 600);
    assert.ok(Math.abs((features.meanWordConfidence as number) - 0.85) < 1e-9);
  });

  it("تطبیق حافظه: درست/جاافتاده/اضافی و حفظ ترتیب", () => {
    const match = matchMemoryResponse(["الف", "ب", "ج"], ["ج", "الف", "ب", "د"]);
    assert.equal(match.correctCount, 3);
    assert.deepEqual(match.missedTokens, []);
    assert.deepEqual(match.extraTokens, ["د"]);
    assert.equal(match.orderPreserved, false);
    const partial = matchMemoryResponse(["الف", "ب", "ج"], ["ب"]);
    assert.equal(partial.correctCount, 1);
    assert.deepEqual(partial.missedTokens, ["الف", "ج"]);
  });

  it("توالی عددی دقیق/ناقص و جهت‌یابی زمانی با تاریخ ثابت سنجیده می‌شوند", () => {
    assert.equal(matchNumericSequence([7, 4, 1], [7, 4, 1]).exact, true);
    const wrong = matchNumericSequence([7, 4, 1], [7, 2, 1]);
    assert.equal(wrong.exact, false);
    assert.equal(wrong.firstMismatchIndex, 1);
    assert.equal(wrong.correctPositions, 2);

    const atDate = new Date(2026, 0, 15); // ۱۵ ژانویه ۲۰۲۶ ≈ ۲۵ دی ۱۴۰۴
    const dayMatch = matchOrientationAnswer("date", ["25"], atDate);
    assert.equal(dayMatch.matched, true);
    const monthMatch = matchOrientationAnswer("month", ["دی"], atDate);
    assert.equal(monthMatch.matched, true);
    const yearMatch = matchOrientationAnswer("year", ["1404"], atDate);
    assert.equal(yearMatch.matched, true);
    const wrongDay = matchOrientationAnswer("date", ["3"], atDate);
    assert.equal(wrongDay.matched, false);
    assert.equal(matchOrientationAnswer("city", ["تبریز"], atDate, null).matched, null);
  });
});

describe("فاز ۴: خط لوله‌ی پیشنهاد و جداسازی نمره‌ها", () => {
  it("خروجی دقیقاً شکل JSON مشخصات را دارد و standardScore همیشه null است", () => {
    const result = evaluateItem({
      itemKey: "verbal-fluency",
      domain: "language",
      maximumScore: 1,
      transcriptOriginal: "سیب کتاب مداد گل درخت خورشید ماه ستاره آب نان شیر پنیر موز",
      audioDurationMs: 60000,
    });
    const json = toAiEvaluationJson(result);
    assert.deepEqual(Object.keys(json).sort(), [
      "biomarkers",
      "confidence",
      "detected_features",
      "domain",
      "domain_id",
      "evaluation_status",
      "evidence",
      "experimental_metrics",
      "item_id",
      "maximum_score",
      "model_version",
      "processing_duration_ms",
      "quality_flags",
      "requires_specialist_review",
      "rubric_version",
      "session_id",
      "suggested_score",
    ].sort());
    assert.equal(json.item_id, "verbal-fluency");
    assert.equal(json.evaluation_status, "pending_review");
    assert.equal(json.session_id, null);
    assert.equal(json.suggested_score, 1);
    assert.equal(json.maximum_score, 1);
    assert.equal(json.requires_specialist_review, true);
    assert.equal(result.standardScore, null);
    assert.ok((result.confidence as number) <= 0.95);
    assert.ok(result.biomarkers.speechUniqueRatio !== undefined);
  });

  it("روانی کلامی زیر آستانه صفر می‌گیرد و پاسخ غایب پیشنهاد نمی‌سازد", () => {
    const few = evaluateItem({
      itemKey: "verbal-fluency",
      domain: "language",
      maximumScore: 1,
      transcriptOriginal: "سیب کتاب",
    });
    assert.equal(few.suggestedScore, 0);
    const missing = evaluateItem({
      itemKey: "verbal-fluency",
      domain: "language",
      maximumScore: 1,
      missing: true,
    });
    assert.equal(missing.suggestedScore, null);
    assert.equal(missing.confidence, null);
    assert.ok(missing.qualityFlags.includes("response-missing"));
  });

  it("قلم بدون هدف روبریک پیشنهاد نمی‌سازد و ثبت فوری همواره بدون پیشنهاد است", () => {
    const naming = evaluateItem({
      itemKey: "naming-1",
      domain: "naming",
      maximumScore: 1,
      transcriptOriginal: "گربه",
    });
    assert.equal(naming.suggestedScore, null);
    assert.ok(naming.evidence.some((entry) => entry.feature === "rubric-targets-missing"));
    const registration = evaluateItem({
      itemKey: "registration-trial-1",
      domain: "registration",
      maximumScore: 0,
      transcriptOriginal: "الف ب",
    });
    assert.equal(registration.suggestedScore, null);
  });

  it("جهت‌یابی و یادآوری با روبریک سفارشی (اهداف واردشده) پیشنهاد می‌دهند", () => {
    const customRubric = {
      rubricVersion: "test-rubric-1",
      items: {
        "delayed-recall-word-1": { maxScore: 1, rule: { kind: "memory-match" as const }, expectedTokens: ["سیب"] },
      },
    };
    const recalled = evaluateItem(
      {
        itemKey: "delayed-recall-word-1",
        domain: "delayedRecall",
        maximumScore: 1,
        transcriptOriginal: "سیب",
        cueLevel: "spontaneous",
      },
      customRubric,
    );
    assert.equal(recalled.suggestedScore, 1);
    assert.equal(recalled.rubricVersion, "test-rubric-1");

    const oriented = evaluateItem({
      itemKey: "orientation-date",
      domain: "orientation",
      maximumScore: 1,
      transcriptOriginal: "۲۵",
      evaluatedAt: new Date(2026, 0, 15),
    });
    assert.equal(oriented.suggestedScore, 1);
  });

  it("اعتماد پایین رونویسی پیشنهاد را با پرچم فنی همراه می‌کند، نه با حذف آن", () => {
    const result = evaluateItem({
      itemKey: "verbal-fluency",
      domain: "language",
      maximumScore: 1,
      transcriptOriginal: "سیب کتاب مداد گل درخت خورشید ماه ستاره آب نان شیر پنیر موز",
      transcriptionConfidence: 0.3,
    });
    assert.equal(result.suggestedScore, 1);
    assert.ok(result.qualityFlags.includes("low-transcription-confidence"));
    assert.ok((result.confidence as number) < 0.7);
  });

  it("نشانگرهای آزمایشی جدا از پیشنهادند و نقاشی خالی پیشنهاد نمی‌سازد", () => {
    const drawing = evaluateItem({
      itemKey: "clock-drawing",
      domain: "visuospatialExecutive",
      maximumScore: 3,
      drawingStrokes: [],
    });
    assert.equal(drawing.suggestedScore, null);
    assert.ok(drawing.qualityFlags.includes("empty-drawing"));
    assert.equal(drawing.biomarkers.drawingStrokeCount, 0);
  });
});

describe("فاز ۴: تجمیع نمرات تأییدشده و نهایی‌سازی استاندارد", () => {
  it("نمرات تأییدشده به حوزه تبدیل می‌شوند و غایب، حوزه را ناقص می‌کند", () => {
    const aggregated = aggregateApprovedScores([
      { itemKey: "naming-1", domain: "naming", maxScore: 1, score: 1 },
      { itemKey: "naming-2", domain: "naming", maxScore: 1, score: 0 },
      { itemKey: "naming-3", domain: "naming", maxScore: 1, score: null },
      { itemKey: "verbal-fluency", domain: "language", maxScore: 1, score: 1 },
    ]);
    assert.equal(aggregated.domains.naming?.score, null);
    assert.equal(aggregated.domains.naming?.missingCount, 1);
    assert.equal(aggregated.domains.language?.score, 1);
    assert.deepEqual(aggregated.missingItems, ["naming-3"]);
  });

  it("مسیر کامل: تأییدشده‌ها + موتور فاز ۱ = مجموع استاندارد با سقف ۳۰", () => {
    const items = [
      { itemKey: "visuospatialExecutive", domain: "visuospatialExecutive" as const, maxScore: 5, score: 4 },
      { itemKey: "naming", domain: "naming" as const, maxScore: 3, score: 3 },
      { itemKey: "attention", domain: "attention" as const, maxScore: 6, score: 5 },
      { itemKey: "language", domain: "language" as const, maxScore: 3, score: 3 },
      { itemKey: "abstraction", domain: "abstraction" as const, maxScore: 2, score: 2 },
      { itemKey: "delayedRecall", domain: "delayedRecall" as const, maxScore: 5, score: 4 },
      { itemKey: "orientation", domain: "orientation" as const, maxScore: 6, score: 6 },
    ];
    const aggregated = aggregateApprovedScores(items);
    const computed = computeMocaResult({
      domains: Object.fromEntries(
        Object.entries(aggregated.domains).map(([domain, value]) => [domain, { score: value.score, missingCount: value.missingCount }]),
      ) as never,
      educationYears: 8,
      config: DEFAULT_MOCHA_SCORING_CONFIG,
    });
    assert.equal(computed.ok, true);
    if (computed.ok) {
      assert.equal(computed.value.rawTotalScore, 27);
      assert.equal(computed.value.educationAdjustment, 1);
      assert.equal(computed.value.adjustedTotalScore, 28);
    }
    void DEMO_MOKA_RUBRIC;
  });
});

describe("فاز ۵: پرچم‌های انتشار و گیت بالینی", () => {
  it("پیش‌فرض: حالت بالینی خاموش و هر سه شرط ناقص‌اند", () => {
    const flags = resolveMocaFeatureFlags({});
    assert.equal(flags.clinicalModeEnabled, false);
    assert.equal(flags.contentAuthorized, false);
    assert.equal(flags.clinicalValidationComplete, false);
    assert.equal(flags.securityReviewComplete, false);
    assert.equal(flags.specialistWorkflowOperational, true);
    assert.equal(clinicalModeMissingRequirements(flags).length, 3);
  });

  it("فقط با هر سه env روشن، حالت بالینی فعال می‌شود", () => {
    const flags = resolveMocaFeatureFlags({
      MOCA_CLINICAL_CONTENT_AUTHORIZED: "true",
      MOCA_CLINICAL_VALIDATION_COMPLETE: "true",
      MOCA_SECURITY_REVIEW_COMPLETE: "true",
    });
    assert.equal(flags.clinicalModeEnabled, true);
    assert.deepEqual(clinicalModeMissingRequirements(flags), []);
    const partial = resolveMocaFeatureFlags({
      MOCA_CLINICAL_CONTENT_AUTHORIZED: "true",
      MOCA_CLINICAL_VALIDATION_COMPLETE: "true",
    });
    assert.equal(partial.clinicalModeEnabled, false);
    assert.equal(clinicalModeMissingRequirements(partial).length, 1);
  });

  it("پرچم‌های نمایشی/خروجی/گزارش پیش‌فرض روشن و با env خاموش‌شدنی‌اند", () => {
    assert.equal(resolveMocaFeatureFlags({}).aiScoringEnabled, true);
    assert.equal(resolveMocaFeatureFlags({}).researchExportEnabled, true);
    assert.equal(resolveMocaFeatureFlags({ MOCA_RESEARCH_EXPORT_ENABLED: "false" }).researchExportEnabled, false);
    assert.equal(resolveMocaFeatureFlags({ MOCA_PDF_REPORT_ENABLED: "false" }).pdfReportEnabled, false);
  });
});

describe("فاز ۵: مقایسه‌ی طولی و پرچم‌های روش‌شناختی", () => {
  const point = (overrides: Partial<LongitudinalPointInput>): LongitudinalPointInput => ({
    sessionId: "s1",
    completedAt: "2026-01-01T00:00:00.000Z",
    contentVersion: "fa-demo-1.0.0",
    administrationMode: "SPECIALIST",
    rawTotal: 20,
    educationAdjustment: 1,
    adjustedTotal: 21,
    domains: { attention: 4, naming: 3 },
    ...overrides,
  });

  it("تغییر نسخه و شیوه پرچم می‌خورند؛ تکرار نزدیکِ هم‌نسخه اثر تمرین محتمل است", () => {
    const series = buildLongitudinalSeries([
      point({ sessionId: "s1", completedAt: "2026-01-01T00:00:00.000Z" }),
      point({ sessionId: "s2", completedAt: "2026-03-01T00:00:00.000Z", adjustedTotal: 22, rawTotal: 21 }),
      point({
        sessionId: "s3",
        completedAt: "2026-09-01T00:00:00.000Z",
        contentVersion: "fa-2.0.0",
        administrationMode: "AI_SUPERVISED",
        adjustedTotal: 24,
        rawTotal: 24,
      }),
    ]);
    const kinds = series.flags.map((flag) => `${flag.sessionId}:${flag.kind}`).sort();
    assert.deepEqual(kinds, ["s2:practice-effect-possible", "s3:mode-changed", "s3:version-changed"]);
  });

  it("تکرار دور (>۱۸۰ روز) پرچم تمرین نمی‌گیرد و خلاصه‌ی حوزه‌ها درست است", () => {
    const series = buildLongitudinalSeries([
      point({ sessionId: "s1", domains: { attention: 3, naming: 2 } }),
      point({
        sessionId: "s2",
        completedAt: "2027-01-01T00:00:00.000Z",
        domains: { attention: 5, naming: 2 },
        adjustedTotal: 24,
        rawTotal: 24,
      }),
    ]);
    assert.equal(series.flags.length, 0);
    const changes = domainChangeSummary(series);
    const attention = changes.find((change) => change.domain === "attention");
    assert.equal(attention?.delta, 2);
    const naming = changes.find((change) => change.domain === "naming");
    assert.equal(naming?.delta, 0);
  });
});

describe("فاز ۵: آمار اعتبارسنجی (ICC، Bland–Altman، ROC، SUS)", () => {
  it("ICC برای ارزیاب‌های یکسان ۱ است و برای داده‌ی بی‌ربط پایین می‌آید", () => {
    assert.equal(icc21([[10, 10], [20, 20], [30, 30]]).icc, 1);
    const noisy = icc21([[10, 25], [20, 5], [30, 28], [15, 12]]);
    assert.ok(noisy.icc !== null && noisy.icc < 0.8);
    assert.equal(icc21([[10, 12]]).icc, null);
  });

  it("Bland–Altman: بایاس و حدود توافق دقیق محاسبه می‌شوند", () => {
    const ba = blandAltman([20, 22, 24], [21, 21, 25]);
    assert.ok(ba);
    assert.ok(Math.abs(ba.bias - -1 / 3) < 1e-9);
    assert.ok(Math.abs(ba.sdDiff - Math.sqrt(4 / 3)) < 1e-9);
    assert.ok(Math.abs(ba.upperLimit - (-1 / 3 + 1.96 * Math.sqrt(4 / 3))) < 1e-9);
    assert.equal(ba.pairs.length, 3);
  });

  it("پیرسون کامل/صفر واریانس درست کار می‌کند", () => {
    assert.equal(pearson([1, 2, 3], [2, 4, 6]), 1);
    assert.equal(pearson([1, 1, 1], [2, 4, 6]), null);
    assert.equal(pearson([1], [2]), null);
  });

  it("حساسیت/ویژگی در برش ۲۶ با شمارش دستی منطبق است", () => {
    // مرجع کاغذی: [20,24,27,28] → مثبت‌ها (≤26): دو تای اول؛ دیجیتال: [22,27,25,29]
    const metrics = classifyAtCutoff([20, 24, 27, 28], [22, 27, 25, 29], 26);
    assert.deepEqual([metrics.tp, metrics.fn, metrics.fp, metrics.tn], [1, 1, 1, 1]);
    assert.equal(metrics.sensitivity, 0.5);
    assert.equal(metrics.specificity, 0.5);
    assert.equal(metrics.accuracy, 0.5);
  });

  it("AUC: جداسازی کامل ۱ و ترکیب معلوم ۰٫۷۵", () => {
    assert.equal(rocCurve([true, true, false, false], [0.9, 0.8, 0.4, 0.3]).auc, 1);
    assert.equal(rocCurve([true, true, false, false], [0.9, 0.3, 0.8, 0.2]).auc, 0.75);
    assert.equal(rocCurve([true], [0.9]).auc, null);
  });

  it("SUS: الگوی ایده‌آل ۱۰۰، خنثی ۵۰، نامعتبر null", () => {
    assert.equal(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]), 100);
    assert.equal(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3]), 50);
    assert.equal(susScore([1, 2, 3]), null);
    assert.equal(susScore([6, 1, 1, 1, 1, 1, 1, 1, 1, 1]), null);
  });
});

describe("فاز ۵: نگه‌داری و خروجی پژوهشی ناشناس", () => {
  it("نامزدهای حذف: فقط منقضی و بدون نگه‌داری قانونی", () => {
    const now = new Date("2026-12-13T00:00:00.000Z");
    const sessions = new Map([
      ["old", { completedAt: "2024-01-01T00:00:00.000Z", createdAt: "2024-01-01T00:00:00.000Z", retentionHold: false }],
      ["held", { completedAt: "2024-01-01T00:00:00.000Z", createdAt: "2024-01-01T00:00:00.000Z", retentionHold: true }],
      ["new", { completedAt: "2026-12-01T00:00:00.000Z", createdAt: "2026-12-01T00:00:00.000Z", retentionHold: false }],
    ]);
    const candidates = findPurgeCandidates(
      [
        { id: "r1", uploadId: "u1", sessionId: "old" },
        { id: "r2", uploadId: "u2", sessionId: "held" },
        { id: "r3", uploadId: "u3", sessionId: "new" },
        { id: "r4", uploadId: "u4", sessionId: "missing-session" },
      ],
      sessions,
      now,
      365,
    );
    assert.deepEqual(candidates.map((candidate) => candidate.recordingId), ["r1"]);
    assert.equal(resolveRetentionDays({ MOCA_RETENTION_DAYS: "90" }), 90);
    assert.equal(resolveRetentionDays({}), 365);
    assert.equal(resolveRetentionDays({ MOCA_RETENTION_DAYS: "3" }), 365);
  });

  it("شبه‌شناس پایدار است و خروجی خلاصه شناسه‌ی مستقیم بیمار ندارد", () => {
    const a = mocaResearchPseudonym("patient-123", "salt-1");
    const b = mocaResearchPseudonym("patient-123", "salt-1");
    assert.equal(a, b);
    assert.match(a, /^P-[a-f0-9]{12}$/);
    assert.notEqual(a, mocaResearchPseudonym("patient-456", "salt-1"));
    const csv = buildMocaSummaryCsv(
      [
        {
          patientId: "patient-123",
          contentVersion: "fa-demo-1.0.0",
          administrationMode: "RESEARCH_DEMO",
          status: "FINALIZED",
          age: 60,
          educationYears: 12,
          startedAt: "2026-01-01T00:00:00.000Z",
          completedAt: "2026-01-01T01:00:00.000Z",
          rawTotalScore: 24,
          educationAdjustment: 1,
          adjustedTotalScore: 25,
          interruptionFlagged: false,
          domainScores: { attention: 5, naming: 3 },
        },
      ],
      "salt-1",
    );
    assert.ok(csv.startsWith("\uFEFF"));
    assert.ok(!csv.includes("patient-123"));
    assert.ok(csv.includes(a));
    assert.ok(csv.includes("domain_attention"));
  });

  it("خروجی‌ها فرمول‌محورِ مخرب را خنثی می‌کنند و بایومارکرها جدا صادر می‌شوند", () => {
    const itemsCsv = buildMocaItemsCsv(
      [
        {
          patientId: "p1",
          itemKey: "naming-1",
          domain: "naming",
          maxScore: 1,
          score: 1,
          missing: false,
          cueLevel: null,
          qualityFlags: ["=cmd|1"],
        },
      ],
      "salt-1",
    );
    assert.ok(itemsCsv.includes("'=cmd|1"));
    const bioCsv = buildMocaBiomarkersCsv(
      [{ patientId: "p1", itemKey: "clock-drawing", biomarker: "drawingDurationMs", value: 4200 }],
      "salt-1",
    );
    assert.ok(bioCsv.includes("experimental-biomarker-not-a-score"));
    assert.ok(bioCsv.includes("drawingDurationMs"));
    assert.ok(!bioCsv.includes("patient-1") || bioCsv.includes("P-"));
  });
});

describe("فاز ۲ دیجیتال: مانیفست دارایی و گیت‌های محتوا", () => {
  const authorizedImage: MocaStimulusAsset = {
    stimulusId: "moca-fa-1.0.0-clock",
    assessmentVersion: "fa-1.0.0",
    itemKey: "clock-drawing",
    kind: "image-png",
    path: "/moca-assets/authorized/clock.png",
    displayWidth: 1200,
    displayHeight: 900,
    licenseStatus: "AUTHORIZED",
    approvedForClinicalUse: true,
    area: "authorized",
    contentHash: "b".repeat(64),
    generated: false,
    altTextFa: "محرک مجاز",
    backgroundColor: "#ffffff",
    permittedUsage: ["clinical"],
  };

  it("ناحیه‌ی authorized هم‌ارز clinical است و دارایی DEMO در آن رد می‌شود", () => {
    assert.equal(validateStimulusAsset(authorizedImage).ok, true);
    assert.equal(isClinicallyUsableStimulus(authorizedImage), true);
    assert.equal(validateStimulusAsset({ ...authorizedImage, licenseStatus: "DEMO_ONLY", approvedForClinicalUse: false }).ok, false);
    assert.equal(validateStimulusAsset({ ...DEMO_STIMULUS_ASSETS[0], area: "authorized" }).ok, false);
  });

  it("permittedUsage=clinical بدون مجوز رد می‌شود و generated هرگز clinical نمی‌گیرد", () => {
    assert.equal(validateStimulusAsset({ ...authorizedImage, licenseStatus: "DEMO_ONLY", approvedForClinicalUse: false }).ok, false);
    assert.equal(validateStimulusAsset({ ...authorizedImage, generated: true }).ok, false);
    assert.equal(validateStimulusAsset({ ...authorizedImage, backgroundColor: "white" }).ok, false);
    assert.equal(validateStimulusAsset({ ...authorizedImage, permittedUsage: ["bogus" as never] }).ok, false);
  });

  it("JSON مانیفست فیلدهای مشخصات را دقیقاً دارد", () => {
    const json = toStimulusAssetJson(authorizedImage);
    assert.deepEqual(Object.keys(json).sort(), [
      "asset_id",
      "assessment_version",
      "asset_type",
      "background_color",
      "clinical_approval",
      "content_hash",
      "display_height",
      "display_width",
      "file_path",
      "license_status",
      "permitted_usage",
    ].sort());
    assert.equal(json.clinical_approval, true);
    assert.deepEqual(json.permitted_usage, ["clinical"]);
    assert.deepEqual(defaultPermittedUsage(DEMO_STIMULUS_ASSETS[0]), ["demo"]);
  });

  it("هش SHA-256 با بردار آزمون شناخته‌شده تأیید می‌شود", async () => {
    const data = new TextEncoder().encode("abc").buffer;
    const hash = await computeAssetContentHash(data);
    assert.equal(hash, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    const asset: MocaStimulusAsset = { ...authorizedImage, contentHash: hash };
    assert.equal(await verifyStimulusAssetHash(asset, data), true);
    assert.equal(await verifyStimulusAssetHash(asset, new TextEncoder().encode("abcd").buffer), false);
    assert.equal(await verifyStimulusAssetHash({ ...asset, contentHash: null }, data), false);
  });

  it("پیش‌بارگذاری فقط مسیرهای تصویر/صوت یکتا را جمع می‌کند", () => {
    const urls = collectStimulusPreloadUrls([
      authorizedImage,
      authorizedImage,
      PRACTICE_ILLUSTRATION_ASSET,
      PRACTICE_POINT_ASSET,
      DEMO_STIMULUS_ASSETS[0],
    ]);
    assert.deepEqual(urls.sort(), ["/moca-assets/authorized/clock.png", "/moca-assets/practice/practice-shapes.svg"].sort());
    assert.equal(validateStimulusAsset(INTERFACE_COVER_ASSET).ok, true);
    assert.equal(validateStimulusAsset(PRACTICE_POINT_ASSET).ok, true);
    assert.equal(isClinicallyUsableStimulus(INTERFACE_COVER_ASSET), false);
  });

  it("ارتقای دارایی تولیدشده برای کاربرد بالینی همیشه رد می‌شود", () => {
    const gate = canPromoteStimulusToClinical({ ...authorizedImage, generated: true }, "LIC-9");
    assert.equal(gate.allowed, false);
  });
});

describe("فاز ۲ دیجیتال: بررسی شبکه در سازگاری دستگاه", () => {
  const base = {
    hasTouch: true,
    hasFinePointer: true,
    screenWidth: 1024,
    screenHeight: 768,
    hasWebAudio: true,
    hasGetUserMedia: true,
    hasCanvas: true,
  };

  it("آنلاین = pass و از دسترس‌پذیری آماده نمی‌کاهد؛ آفلاین = هشدار زرد", () => {
    const online = evaluateMocaDevice({ ...base, online: true });
    assert.equal(online.items.find((item) => item.key === "network")?.status, "pass");
    assert.equal(online.ready, true);
    const offline = evaluateMocaDevice({ ...base, online: false });
    assert.equal(offline.items.find((item) => item.key === "network")?.status, "warn");
    assert.equal(offline.ready, true);
    const unspecified = evaluateMocaDevice(base);
    assert.equal(unspecified.items.find((item) => item.key === "network")?.status, "pass");
  });
});

describe("فاز ۳ دیجیتال: نشانه‌گذاری، بریدگی صدا و کلید ایدمپوتنسی", () => {
  it("نشانه‌گذاری از متن نرمال حذف و توکن‌ها پاک می‌مانند", () => {
    assert.equal(normalizePersianText("سلام، دنیا! «خوب» هستی؟"), "سلام دنیا خوب هستی");
    assert.equal(normalizePersianText("عدد ۱۲۳: آماده‌ای؟"), "عدد 123 آماده ای");
  });

  it("بریدگی (clipping) در اوج صدا پرچم می‌خورد", () => {
    const samples = Array.from({ length: 10 }, (_, i) => ({ tMs: i * 100, rms: 0.995 }));
    const report = analyzeAudioLevels(samples);
    assert.ok(report.flags.includes("audio-clipping"));
    assert.ok(report.flags.includes("excessive-noise"));
  });

  it("کلید کار رونویسی بر اساس پاسخ و هش صوت ساخته می‌شود", () => {
    const key = transcriptionJobKey("resp-1", "a".repeat(64));
    assert.equal(key, `moca-stt:resp-1:${"a".repeat(16)}`);
    assert.notEqual(key, transcriptionJobKey("resp-2", "a".repeat(64)));
  });
});

describe("فاز ۳ دیجیتال: ماشین زمان‌اجرا", () => {
  it("مسیر استاندارد کامل تا TASK_COMPLETED طی می‌شود", () => {
    let state = createTaskRuntime();
    assert.equal(state, "WAITING");
    state = transitionTaskRuntime(state, { type: "INSTRUCTION_PLAY_STARTED" }).state;
    assert.equal(state, "PLAYING_INSTRUCTION");
    state = transitionTaskRuntime(state, { type: "INSTRUCTION_PLAY_ENDED" }).state;
    assert.equal(state, "WAITING_FOR_RESPONSE");
    state = transitionTaskRuntime(state, { type: "RECORDING_STARTED" }).state;
    assert.equal(state, "RECORDING");
    state = transitionTaskRuntime(state, { type: "RECORDING_STOPPED" }).state;
    assert.equal(state, "RESPONSE_CAPTURED");
    state = transitionTaskRuntime(state, { type: "RESPONSE_SUBMITTED" }).state;
    assert.equal(state, "PROCESSING");
    state = transitionTaskRuntime(state, { type: "PROCESSING_COMPLETED" }).state;
    assert.equal(state, "TASK_COMPLETED");
    assert.equal(transitionTaskRuntime(state, { type: "RESET" }).state, "WAITING");
  });

  it("شروع ضبط قبل از پخش دستور و رویداد ناشناخته رد می‌شوند", () => {
    const state = createTaskRuntime();
    assert.equal(transitionTaskRuntime(state, { type: "RECORDING_STARTED" }).accepted, false);
    assert.equal(transitionTaskRuntime(state, { type: "PROCESSING_COMPLETED" }).accepted, false);
    assert.equal(transitionTaskRuntime(state, { type: "BOGUS_EVENT" } as never).accepted, false);
  });

  it("خرابی فنی به بازبینی می‌رود و تأیید متخصص اجرا را از سر می‌گیرد", () => {
    let state = createTaskRuntime();
    state = transitionTaskRuntime(state, { type: "INSTRUCTION_PLAY_STARTED" }).state;
    state = transitionTaskRuntime(state, { type: "TECHNICAL_FAILURE" }).state;
    assert.equal(state, "SPECIALIST_REVIEW_REQUIRED");
    assert.equal(transitionTaskRuntime(state, { type: "RESET" }).state, "WAITING");
    const acked = transitionTaskRuntime(state, { type: "SPECIALIST_ACKNOWLEDGED" });
    assert.equal(acked.accepted, true);
    assert.equal(acked.state, "WAITING");
  });
});

describe("فاز ۳ دیجیتال: روانی کلامی و توجه شنیداری", () => {
  it("روانی کلامی: نامزدها، تکراری‌ها، سکوت‌ها و تأخیر بدون طبقه‌بندی", () => {
    const capture = analyzeFluency({
      words: [
        { text: "سیب", startMs: 800, endMs: 1200, confidence: 0.9 },
        { text: "سیب", startMs: 1500, endMs: 1800, confidence: 0.9 },
        { text: "کتاب", startMs: 2600, endMs: 3000, confidence: 0.8 },
      ],
      durationMs: 60000,
      responseLatencyMs: 800,
    });
    assert.equal(capture.totalCandidateCount, 3);
    assert.equal(capture.uniqueCandidateCount, 2);
    assert.deepEqual(capture.repeatedCandidates, ["سیب"]);
    assert.equal(capture.silenceIntervals.length, 1);
    assert.equal(capture.silenceIntervals[0].endMs - capture.silenceIntervals[0].startMs, 800);
    assert.equal(capture.responseLatencyMs, 800);
    assert.equal(capture.totalSpeechMs, 1100);
  });

  it("روانی کلامی متنی (بدون زمان‌بندی) نامزدهای متنی می‌دهد", () => {
    const capture = analyzeFluency({ transcriptOriginal: "سیب، کتاب! سیب" });
    assert.equal(capture.totalCandidateCount, 3);
    assert.equal(capture.uniqueCandidateCount, 2);
    assert.equal(capture.candidates[0].startMs, null);
  });

  it("توالی تن قطعی است و ارزیابی ضربه‌ها hit/miss/false-alarm خام می‌دهد", () => {
    const tones = buildAuditoryToneSequence("seed-fixed");
    assert.deepEqual(tones, buildAuditoryToneSequence("seed-fixed"));
    const targets = tones.filter((tone) => tone.isTarget);
    assert.equal(targets.length, 5);
    const taps = [
      { atMs: targets[0].startMs + 100, source: "touch" as const },
      { atMs: 10, source: "keyboard" as const },
    ];
    const result = evaluateToneTaps(tones, taps);
    assert.equal(result.hits, 1);
    assert.equal(result.misses, targets.length - 1);
    assert.equal(result.falseAlarms, 1);
  });
});

describe("فاز ۳ دیجیتال: زمان‌بندی حافظه", () => {
  it("جدول زمان‌بندی از برنامه استخراج می‌شود و ترتیب را حفظ می‌کند", () => {
    const schedule = memoryTaskSchedule(DEMO_VERBAL_TASKS);
    assert.deepEqual(schedule.registrationItemKeys, ["registration-trial-1", "registration-trial-2", "registration-trial-3"]);
    assert.equal(schedule.delayedRecallItemKeys.length, 5);
    assert.ok(schedule.interveningCount >= 3);
    assert.ok(schedule.interveningItemKeys.includes("serial-seven"));
    assert.ok(schedule.interveningItemKeys.includes("verbal-fluency"));
  });
});

describe("فاز ۴ دیجیتال: تحلیل ساعت", () => {
  const circleStroke: MocaStroke = {
    kind: "draw",
    points: Array.from({ length: 25 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      return { x: 0.5 + 0.3 * Math.cos(a), y: 0.5 + 0.3 * Math.sin(a), t: i * 80, pressure: 0.6 };
    }),
  };
  const handStroke = (angleDeg: number, len: number): MocaStroke => {
    const rad = (angleDeg * Math.PI) / 180;
    return {
      kind: "draw",
      points: [
        { x: 0.5, y: 0.5, t: 2100, pressure: 0.6 },
        { x: 0.5 + Math.sin(rad) * len, y: 0.5 - Math.cos(rad) * len, t: 2300, pressure: 0.6 },
      ],
    };
  };

  it("دایره‌ی مصنوعی: شعاع/مرکز و پوشش زاویه‌ای درست بازیابی می‌شوند", () => {
    const result = analyzeClockDrawing([circleStroke]);
    assert.ok(result.circle);
    assert.ok(Math.abs(result.circle.radius - 0.3) < 0.03);
    assert.ok(Math.abs(result.circle.cx - 0.5) < 0.03);
    assert.ok(result.circle.circularity > 0.9);
    assert.ok(result.circle.completeness > 0.8);
  });

  it("عقربه‌های مصنوعی شناسایی می‌شوند و نبودشان پرچم عدم قطعیت می‌گیرد", () => {
    const withHands = analyzeClockDrawing([circleStroke, handStroke(90, 0.18), handStroke(180, 0.24)]);
    assert.equal(withHands.handCandidates.length, 2);
    assert.ok(!withHands.qualityFlags.includes("hand-detection-uncertain"));
    const noHands = analyzeClockDrawing([circleStroke]);
    assert.ok(noHands.qualityFlags.includes("hand-detection-uncertain"));
  });

  it("قوس ناقص پوشش کم و نقاشی خالی بدون دایره دارد", () => {
    const arc: MocaStroke = {
      kind: "draw",
      points: Array.from({ length: 13 }, (_, i) => {
        const a = (i / 12) * Math.PI;
        return { x: 0.5 + 0.3 * Math.cos(a), y: 0.5 + 0.3 * Math.sin(a), t: i * 80, pressure: 0.6 };
      }),
    };
    const partial = analyzeClockDrawing([arc]);
    assert.ok((partial.circle?.completeness ?? 1) < 0.7);
    assert.equal(analyzeClockDrawing([]).circle, null);
  });
});

describe("فاز ۴ دیجیتال: تحلیل مکعب و مسیر اتصال", () => {
  const template = [
    { x: 0.22, y: 0.28 }, { x: 0.68, y: 0.28 }, { x: 0.68, y: 0.72 }, { x: 0.22, y: 0.72 },
    { x: 0.42, y: 0.08 }, { x: 0.88, y: 0.08 }, { x: 0.88, y: 0.52 }, { x: 0.42, y: 0.52 },
  ];
  const edges: [number, number][] = [
    [0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  const strokesFor = (edgeList: [number, number][]): MocaStroke[] =>
    edgeList.map(([a, b], i) => ({
      kind: "draw" as const,
      points: [
        { x: template[a].x, y: template[a].y, t: i * 200, pressure: 0.6 },
        { x: template[b].x, y: template[b].y, t: i * 200 + 120, pressure: 0.6 },
      ],
    }));

  it("مکعب کامل: همه‌ی رأس‌ها و یال‌ها تطبیق می‌یابند", () => {
    const result = analyzeCubeDrawing(strokesFor(edges));
    assert.equal(result.matchedVertices, 8);
    assert.equal(result.missingEdges.length, 0);
    assert.ok(result.parallelPairs > 0);
  });

  it("حذف یک یال به‌عنوان نامزد یال گمشده گزارش می‌شود", () => {
    const result = analyzeCubeDrawing(strokesFor(edges.slice(0, 11)));
    assert.ok(result.missingEdges.length >= 1);
  });

  it("مسیر اتصال: خطای توالی، خوداصلاحی، پرش و تکرار درست شمرده می‌شوند", () => {
    const points = [
      { id: "point-1", x: 0.1, y: 0.8 },
      { id: "point-2", x: 0.3, y: 0.3 },
      { id: "point-3", x: 0.55, y: 0.65 },
      { id: "point-4", x: 0.72, y: 0.25 },
      { id: "point-5", x: 0.88, y: 0.7 },
    ];
    const tap = (pointId: string, tMs: number) => ({ pointId, x: points.find((p) => p.id === pointId)!.x, y: points.find((p) => p.id === pointId)!.y, tMs });
    const result = analyzeTrailMaking({
      points,
      taps: [tap("point-1", 0), tap("point-3", 400), tap("point-2", 900), tap("point-3", 1400), tap("point-4", 3000)],
      expectedOrder: ["point-1", "point-2", "point-3", "point-4", "point-5"],
    });
    assert.equal(result.sequenceErrors, 1);
    assert.equal(result.selfCorrections, 1);
    assert.deepEqual(result.skippedIds, ["point-5"]);
    assert.deepEqual(result.repeatedIds, ["point-3"]);
    assert.equal(result.completed, false);
    assert.equal(result.pauseCount, 1);
  });
});

describe("فاز ۴ دیجیتال: تحلیل کلامی (نام‌گذاری/حافظه/تکرار/روانی/انتزاع)", () => {
  it("نام‌گذاری: دقیق=درست، نزدیک=نامطمئن، دیگر=غلط، خالی=غایب", () => {
    const accepted = ["گربه"];
    assert.equal(classifyNaming({ normalizedText: "گربه", acceptedAnswers: accepted, maxScore: 1 }).classification, "correct-candidate");
    assert.deepEqual(classifyNaming({ normalizedText: "گربه", acceptedAnswers: accepted, maxScore: 1 }).suggestedScore, 1);
    assert.equal(classifyNaming({ normalizedText: "گرب", acceptedAnswers: accepted, maxScore: 1 }).classification, "uncertain");
    assert.equal(classifyNaming({ normalizedText: "سگ", acceptedAnswers: accepted, maxScore: 1 }).suggestedScore, 0);
    assert.equal(classifyNaming({ normalizedText: "", acceptedAnswers: accepted, maxScore: 1 }).classification, "missing");
    assert.equal(classifyNaming({ normalizedText: "گربه", acceptedAnswers: [], maxScore: 1 }).classification, "no-rubric-targets");
    assert.equal(
      classifyNaming({ normalizedText: "گربه", acceptedAnswers: accepted, maxScore: 1, lowTranscriptionConfidence: true }).classification,
      "uncertain",
    );
  });

  it("حافظه: منحنی یادگیری، نفوذها و جدایی خودانگیخته/سرنخی", () => {
    const analysis = analyzeMemory({
      expectedTokens: ["سیب", "کتاب", "مداد"],
      trialTranscripts: ["سیب", "سیب کتاب", "سیب کتاب مداد ماشین"],
      spontaneousTranscript: "سیب کتاب",
      cuedTranscript: "سیب کتاب مداد",
    });
    assert.deepEqual(analysis.trialCorrectCounts, [1, 2, 3]);
    assert.equal(analysis.learningSlope, 2);
    assert.deepEqual(analysis.intrusionTokens, ["ماشین"]);
    assert.equal(analysis.spontaneousCorrect, 2);
    assert.equal(analysis.promptedCorrect, 3);
  });

  it("توجه: تفریق زنجیره‌ای گام‌های درست متوالی را می‌شمارد", () => {
    assert.equal(analyzeSerialSubtraction(100, 7, [93, 86, 79]).correctSteps, 3);
    const broken = analyzeSerialSubtraction(100, 7, [93, 85, 79]);
    assert.equal(broken.correctSteps, 1);
    assert.equal(broken.firstMismatchIndex, 1);
  });

  it("تکرار جمله: حذف/افزوده/جایگزینی/تکرار و تشابه", () => {
    const alignment = alignRepetition(["من", "به", "مدرسه", "رفتم"], ["من", "مدرسه", "مدرسه", "رفتم"]);
    assert.equal(alignment.exact, false);
    assert.deepEqual(alignment.omitted, []);
    assert.deepEqual(alignment.substituted, [{ expected: "به", recalled: "مدرسه" }]);
    assert.deepEqual(alignment.added, []);
    assert.deepEqual(alignment.repeated, ["مدرسه"]);
    const exact = alignRepetition(["سلام", "دنیا"], ["سلام", "دنیا"]);
    assert.equal(exact.exact, true);
    assert.equal(exact.similarity, 1);
  });

  it("روانی: استثنای نام خاص و شمارش خوشه/تغییر خوشه آزمایشی", () => {
    const result = analyzeFluencyEligibility({
      normalizedText: "تهران سیب گل سیب درخت میوه کتاب",
      properNouns: ["تهران"],
      clusters: [
        { label: "طبیعت", keywords: ["گل", "درخت", "میوه"] },
        { label: "اشیا", keywords: ["کتاب", "سیب"] },
      ],
    });
    assert.deepEqual(result.eligibleUnique, ["سیب", "گل", "درخت", "میوه", "کتاب"]);
    assert.deepEqual(result.excludedProperNouns, ["تهران"]);
    assert.ok(result.switchingCount >= 1);
  });

  it("انتزاع: انتزاعی/عینی/مبهم بدون شباهت معنایی ساخته‌شده", () => {
    const groups = [["وسیله‌ی نقلیه"], ["برای رفتن"]];
    assert.equal(
      classifyAbstraction({ normalizedText: "وسیله‌ای برای رفتن است", abstractionKeywords: groups }).category,
      "abstract-candidate",
    );
    assert.equal(
      classifyAbstraction({ normalizedText: "ماشین است", concreteExamples: ["ماشین"] }).category,
      "concrete-candidate",
    );
    const ambiguous = classifyAbstraction({ normalizedText: "چیز خوبی است", abstractionKeywords: groups, concreteExamples: ["ماشین"] });
    assert.equal(ambiguous.category, "ambiguous");
    assert.equal(classifyAbstraction({ normalizedText: "هرچه" }).category, "no-rubric-targets");
  });
});

describe("فاز ۴ دیجیتال: موتور استاندارد و موتور بازبینی", () => {
  const allItems = [
    { itemKey: "a", domain: "visuospatialExecutive" as const, maxScore: 5, score: 4, aiSuggestedScore: 3 },
    { itemKey: "b", domain: "naming" as const, maxScore: 3, score: 3, aiSuggestedScore: 3 },
    { itemKey: "c", domain: "attention" as const, maxScore: 6, score: 5, aiSuggestedScore: 5 },
    { itemKey: "d", domain: "language" as const, maxScore: 3, score: 3, aiSuggestedScore: 2 },
    { itemKey: "e", domain: "abstraction" as const, maxScore: 2, score: 2, aiSuggestedScore: 2 },
    { itemKey: "f", domain: "delayedRecall" as const, maxScore: 5, score: 4, aiSuggestedScore: 4 },
    { itemKey: "g", domain: "orientation" as const, maxScore: 6, score: 6, aiSuggestedScore: 6 },
  ];

  it("مجموع AI جدا و فقط وقتی همه پیشنهاد دارند محاسبه می‌شود", () => {
    const complete = buildStandardScoringResult({ items: allItems, educationYears: 8, config: DEFAULT_MOCHA_SCORING_CONFIG });
    assert.ok(!("errors" in complete));
    if (!("errors" in complete)) {
      assert.equal(complete.scoringStatus, "complete");
      assert.equal(complete.rawTotalScore, 27);
      assert.equal(complete.aiSuggestedTotal, 25);
      assert.equal(complete.specialistApprovedTotal, 27);
      assert.equal(complete.adjustedTotalScore, 28);
    }
    const partial = buildStandardScoringResult({
      items: allItems.map((item, i) => (i === 0 ? { ...item, aiSuggestedScore: null } : item)),
      educationYears: 8,
      config: DEFAULT_MOCHA_SCORING_CONFIG,
    });
    assert.ok(!("errors" in partial));
    if (!("errors" in partial)) assert.equal(partial.aiSuggestedTotal, null);
  });

  it("قلم حل‌نشده مجموع نهایی نمی‌سازد", () => {
    const incomplete = buildStandardScoringResult({
      items: allItems.map((item) => (item.itemKey === "c" ? { ...item, score: null } : item)),
      educationYears: 8,
      config: DEFAULT_MOCHA_SCORING_CONFIG,
    });
    assert.ok(!("errors" in incomplete));
    if (!("errors" in incomplete)) {
      assert.equal(incomplete.scoringStatus, "incomplete-unresolved");
      assert.equal(incomplete.rawTotalScore, null);
      assert.deepEqual(incomplete.unresolvedItems, ["c"]);
    }
  });

  it("تصمیم بازبینی: تغییر نمره بدون دلیل رد می‌شود؛ حل‌نشده مسیر جدا دارد", () => {
    assert.equal(
      validateReviewDecision({ decision: "approve", suggestedScore: 1, specialistScore: 1, maximumScore: 3 }).ok,
      true,
    );
    assert.equal(
      validateReviewDecision({ decision: "approve", suggestedScore: 1, specialistScore: 2, maximumScore: 3 }).ok,
      false,
    );
    const withReason = validateReviewDecision({ decision: "approve", suggestedScore: 1, specialistScore: 2, maximumScore: 3, note: "گوش دادم" });
    assert.equal(withReason.ok, true);
    if (withReason.ok) assert.equal(withReason.finalScore, 2);
    const unresolved = validateReviewDecision({ decision: "unresolved", suggestedScore: 1, specialistScore: null, maximumScore: 3 });
    assert.ok(unresolved.ok && unresolved.status === "UNRESOLVED");
    assert.equal(validateReviewDecision({ decision: "approve", suggestedScore: null, specialistScore: 5, maximumScore: 3 }).ok, false);
  });

  it("اعتبارسنجی خروجی AI: خارج از بازه و اطمینان بیش از سقف رد می‌شوند", () => {
    const base = evaluateItem({ itemKey: "naming-1", domain: "naming", maximumScore: 1, missing: true });
    assert.deepEqual(validateAiEvaluationResult(base), []);
    assert.ok(validateAiEvaluationResult({ ...base, suggestedScore: 5 }).length > 0);
    assert.ok(validateAiEvaluationResult({ ...base, confidence: 0.99 }).length > 0);
  });

  it("خط لوله: ساعت نمایشی پیشنهاد نمی‌سازد ولی ویژگی‌ها را برمی‌گرداند", () => {
    const circleStroke: MocaStroke = {
      kind: "draw",
      points: Array.from({ length: 25 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        return { x: 0.5 + 0.3 * Math.cos(a), y: 0.5 + 0.3 * Math.sin(a), t: i * 80, pressure: 0.6 };
      }),
    };
    const result = evaluateItem({
      itemKey: "clock-drawing",
      domain: "visuospatialExecutive",
      maximumScore: 3,
      drawingStrokes: [circleStroke],
    });
    assert.equal(result.suggestedScore, null);
    assert.equal(result.standardScore, null);
    assert.ok(result.detectedFeatures.circle);
  });
});

describe("فاز ۵ دیجیتال: انتشار، تفسیر، آمار و پایش AI", () => {
  it("پرچم‌های توسعه‌یافته: حالت بالینی پیش‌فرض خاموش، از راه دور و AI خارجی خاموش", () => {
    const off = resolveMocaFeatureFlags({});
    assert.equal(off.clinicalModeEnabled, false);
    assert.equal(off.remoteEnabled, false);
    assert.equal(off.externalAiEnabled, false);
    assert.equal(off.demoEnabled, true);
    assert.equal(off.researchEnabled, true);
    assert.equal(off.specialistWorkflowOperational, true);
    assert.equal(clinicalModeMissingRequirements(off).length, 3);
    const on = resolveMocaFeatureFlags({
      MOCA_CLINICAL_CONTENT_AUTHORIZED: "true",
      MOCA_CLINICAL_VALIDATION_COMPLETE: "true",
      MOCA_SECURITY_REVIEW_COMPLETE: "true",
      MOCA_REMOTE_ENABLED: "true",
      MOCA_EXTERNAL_AI_ENABLED: "true",
      MOCA_DEMO_ENABLED: "false",
    });
    assert.equal(on.clinicalModeEnabled, true);
    assert.equal(on.remoteEnabled, true);
    assert.equal(on.externalAiEnabled, true);
    assert.equal(on.demoEnabled, false);
    assert.equal(clinicalModeMissingRequirements(on).length, 0);
    // مقادیر غیر دقیق true محسوب نمی‌شوند
    assert.equal(resolveMocaFeatureFlags({ MOCA_CLINICAL_CONTENT_AUTHORIZED: "TRUE" }).contentAuthorized, false);
    assert.equal(resolveMocaFeatureFlags({ MOCA_REMOTE_ENABLED: "1" }).remoteEnabled, false);
  });

  it("پیش‌نویس تفسیر: توصیفی، بدون تشخیص/دارو/هنجار، درصد از سقف حوزه", () => {
    const draft = generateInterpretationDraft({
      domains: [
        { domain: "attention", score: 3, maxScore: 6 },
        { domain: "orientation", score: 6, maxScore: 6 },
        { domain: "naming", score: null, maxScore: 3 },
      ],
      rawTotalScore: 24,
      educationAdjustment: 1,
      adjustedTotalScore: 25,
      contentVersion: "fa-demo-1.0.0",
      qualityFlags: ["low-audio"],
      protocolDeviations: ["تأخیر در شروع"],
      interruptionFlagged: true,
      previousAdjustedTotal: 23,
    });
    const blob = JSON.stringify(draft).toLowerCase();
    for (const banned of ["mci", "dementia", "alzheimer", "آلزایمر", "دمانس", "تشخیص قطعی", "دارو"]) {
      assert.ok(!blob.includes(banned), `banned term leaked: ${banned}`);
    }
    assert.match(draft.summaryFa, /۲۵ از ۳۰|25 از ۳۰/);
    assert.equal(draft.descriptiveProfile.find((r) => r.domain === "attention")?.percentOfMaximum, 50);
    assert.equal(draft.descriptiveProfile.find((r) => r.domain === "naming")?.percentOfMaximum, null);
    assert.equal(draft.comparisonWithPrevious?.delta, 2);
    assert.ok(draft.technicalLimitations.length >= 3);
    assert.ok(draft.disclaimerFa.includes("تشخیص پزشکی نیست"));
    // جلسه ناتمام: مجموع null، بدون ادعای نمره نهایی
    const incomplete = generateInterpretationDraft({
      domains: [{ domain: "attention", score: 1, maxScore: 6 }],
      rawTotalScore: null,
      educationAdjustment: 0,
      adjustedTotalScore: null,
      contentVersion: "fa-demo-1.0.0",
    });
    assert.match(incomplete.summaryFa, /هنوز کامل نشده/);
    assert.equal(incomplete.comparisonWithPrevious, null);
  });

  it("آمار توصیفی: میانگین/انحراف/میانه/IQR و حالت خالی", () => {
    const s = descriptiveStats([10, 20, 30, 40]);
    assert.ok(s);
    assert.equal(s?.n, 4);
    assert.equal(s?.mean, 25);
    assert.equal(s?.median, 25);
    assert.equal(s?.q1, 17.5);
    assert.equal(s?.q3, 32.5);
    assert.equal(s?.iqr, 15);
    assert.ok(s !== null && s.sd > 12 && s.sd < 13.5);
    assert.equal(descriptiveStats([]), null);
    assert.equal(descriptiveStats([7])?.sd, 0);
  });

  it("اسپیرمن با گره‌ها، MAE/RMSE و فاصله اطمینان فیشر", () => {
    assert.ok(Math.abs((spearman([1, 2, 3, 4], [10, 20, 30, 40]) ?? 0) - 1) < 1e-9);
    assert.ok(Math.abs((spearman([1, 1, 2], [5, 5, 9]) ?? 0) - 1) < 1e-9);
    assert.equal(spearman([1], [2]), null);
    assert.equal(meanAbsoluteError([10, 20], [12, 18]), 2);
    assert.equal(rootMeanSquareError([10, 20], [12, 18]), 2);
    assert.equal(meanAbsoluteError([], []), null);
    const ci = pearsonWithCI([1, 2, 3, 4, 5], [2, 4, 6, 8, 10]);
    assert.ok(ci);
    assert.ok(ci !== null && ci.lower <= ci.r && ci.r <= ci.upper);
    assert.equal(pearsonWithCI([1, 2, 3], [3, 2, 1]), null);
  });

  it("کاپای وزنی درجه‌دوم: توافق کامل ۱ و عدم توافق کمتر", () => {
    assert.equal(weightedKappaQuadratic([{ a: 1, b: 1 }, { a: 2, b: 2 }, { a: 3, b: 3 }]), 1);
    const disagree = weightedKappaQuadratic([{ a: 1, b: 3 }, { a: 2, b: 2 }, { a: 3, b: 1 }]);
    assert.ok(disagree !== null && disagree < 1);
    assert.equal(weightedKappaQuadratic([{ a: 1, b: 1 }]), null);
  });

  it("بوت‌استرپ ICC: قطعی با بذر و بازه معتبر برای داده کافی", async () => {
    const matrix = [
      [10, 11], [20, 21], [15, 14], [25, 26], [18, 19], [22, 23],
    ];
    const a = await iccBootstrapCI(matrix, "test-seed", 200);
    const b = await iccBootstrapCI(matrix, "test-seed", 200);
    assert.deepEqual(a, b);
    assert.ok(a !== null && a.lower <= a.upper && a.reps >= 20);
    assert.equal(await iccBootstrapCI([[1, 2], [3, 4]], "x", 10), null);
  });

  it("پایش AI: توافق، بازنویسی، تفکیک حوزه و زیرگروه", () => {
    const rows = [
      { itemKey: "a", domain: "attention", status: "APPROVED", suggestedScore: 3, specialistScore: 3, confidence: 0.9, model: "m1", rationaleJson: JSON.stringify({ result: { rubricVersion: "r1", processingDurationMs: 100 } }) },
      { itemKey: "b", domain: "attention", status: "APPROVED", suggestedScore: 2, specialistScore: 4, confidence: 0.8, model: "m1", rationaleJson: JSON.stringify({ result: { rubricVersion: "r1", processingDurationMs: 300 } }) },
      { itemKey: "c", domain: "naming", status: "PENDING", suggestedScore: 1, specialistScore: null, confidence: null, model: "m2", rationaleJson: "{}" },
      { itemKey: "d", domain: "naming", status: "UNRESOLVED", suggestedScore: null, specialistScore: null, confidence: null, model: null, rationaleJson: "not-json" },
    ];
    const summary = summarizeAiPerformance(rows);
    assert.equal(summary.totalEvaluations, 4);
    assert.equal(summary.pending, 1);
    assert.equal(summary.unresolved, 1);
    assert.equal(summary.exactAgreements, 1);
    assert.equal(summary.exactAgreementRate, 0.5);
    assert.equal(summary.meanAbsoluteDifference, 1);
    assert.equal(summary.overrideRate, 0.5);
    assert.equal(summary.averageProcessingMs, 200);
    assert.deepEqual(summary.modelVersions, ["m1", "m2"]);
    assert.deepEqual(summary.rubricVersions, ["r1"]);
    assert.equal(summary.byDomain.find((d) => d.domain === "attention")?.overrideRate, 0.5);
    assert.equal(summary.byDomain.find((d) => d.domain === "naming")?.exactAgreementRate, null);
    const subs = summarizeAiSubgroups(rows.map((r, i) => ({ ...r, group: i < 2 ? "adult" : "group-b" })));
    assert.equal(subs.length, 2);
    assert.equal(subs.find((s) => s.group === "adult")?.approvedPairs, 2);
    assert.equal(summarizeAiPerformance([]).exactAgreementRate, null);
  });

  it("خروجی اعتبارسنجی و فرهنگ داده: ستون‌ها و ردیف‌های توصیفی بدون داده خام حساس", () => {
    const csv = buildMocaValidationCsv([
      {
        subjectCode: "SUBJ-001", timepoint: "baseline", contentVersion: "fa-demo-1.0.0",
        assessmentOrder: 1, intervalDays: 14, blinded: true, observationStatus: "included",
        paperTotal: 24, digitalTotal: 25, aiAssistedTotal: 25,
        inclusionCriteria: "age>=60", exclusionCriteria: "",
      },
    ]);
    const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
    assert.deepEqual(lines[0].split(",").map((c) => c.replace(/^"|"$/g, "")), MOCA_VALIDATION_HEADERS);
    assert.match(lines[1], /SUBJ-001/);
    assert.match(lines[1], /fa-demo-1\.0\.0/);
    const dict = buildMocaDictionaryCsv();
    assert.ok(MOCA_DICTIONARY_ROWS.length >= 10);
    assert.match(dict, /subject_pseudonym/);
    assert.match(dict, /biomarkers/);
    assert.ok(!dict.includes("phone"));
  });
});

describe("فاز ۷: چندرسانه‌ای، صوت و CV", () => {
  it("مانیفست: ۷ تصویر رابط الزامی با ابعاد و پرامپت تولید ثبت شده‌اند", () => {
    assert.equal(INTERFACE_IMAGE_REQUIREMENTS.length, 7);
    for (const entry of INTERFACE_IMAGE_REQUIREMENTS) {
      assert.equal(entry.required, true);
      assert.equal(entry.clinicalApproval, false);
      assert.ok(entry.filePath.endsWith(".webp"));
      assert.ok(entry.width && entry.height);
      assert.ok(INTERFACE_IMAGE_PROMPTS[entry.assetId]?.length > 40);
      assert.equal(validateMultimediaEntry(entry).ok, true);
    }
  });

  it("دارایی بالینیِ در انتظار مجوز رد می‌شود و هیچ ورودی فعلی قابل استفاده بالینی نیست", () => {
    assert.ok(CLINICAL_AUDIO_REQUIREMENTS.length >= 25);
    for (const entry of CLINICAL_AUDIO_REQUIREMENTS) {
      assert.equal(validateMultimediaEntry(entry).ok, false);
      assert.ok(entry.filePath.startsWith("moca-authorized/"));
      assert.equal(entry.clinicalApproval, false);
    }
    assert.ok(ALL_MULTIMEDIA_ENTRIES.every((e) => !isClinicallyUsableMultimedia(e)));
    const traversal = { ...INTERFACE_IMAGE_REQUIREMENTS[0], filePath: "/moca-assets/interface/../secret.webp" };
    assert.equal(validateMultimediaEntry(traversal).ok, false);
    const fakeClinical = {
      ...CLINICAL_AUDIO_REQUIREMENTS[0],
      licenseStatus: "AUTHORIZED",
      clinicalApproval: true,
      contentHash: null,
    };
    assert.equal(validateMultimediaEntry(fakeClinical).ok, false);
  });

  it("اسکریپت‌های غیربالینی: هر ۷ مورد موجود و بدون ادعای تشخیصی/پاسخ نمره‌دار", () => {
    assert.equal(NONCLINICAL_AUDIO_SCRIPTS.length, 7);
    const blob = JSON.stringify(NONCLINICAL_AUDIO_SCRIPTS).toLowerCase();
    for (const banned of ["mci", "dementia", "alzheimer", "آلزایمر", "دمانس", "تشخیص قطعی", "توصیه دارویی"]) {
      assert.ok(!blob.includes(banned), banned);
    }
    for (const script of NONCLINICAL_AUDIO_SCRIPTS) {
      assert.ok(script.textFa.length > 40);
      assert.ok(script.suggestedFilePath.startsWith("/moca-assets/"));
    }
  });

  it("WAV: تجزیه هدر، آمار نمونه‌ها و پرچم‌های کیفیت", () => {
    const frames = 16000;
    const bytes = new Uint8Array(44 + frames * 2);
    const view = new DataView(bytes.buffer);
    const writeStr = (off: number, s: string) => { for (let i = 0; i < s.length; i++) bytes[off + i] = s.charCodeAt(i); };
    writeStr(0, "RIFF"); view.setUint32(4, 36 + frames * 2, true); writeStr(8, "WAVE");
    writeStr(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
    view.setUint16(22, 1, true); view.setUint32(24, 16000, true); view.setUint32(28, 32000, true);
    view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    writeStr(36, "data"); view.setUint32(40, frames * 2, true);
    const info = parseWavHeader(bytes);
    assert.ok(info);
    assert.equal(info?.sampleRate, 16000);
    assert.equal(info?.durationMs, 1000);
    assert.equal(assessAudioQuality({ info }).ok, false); // 16k نیست (استاندارد 44.1/48)
    const good = { ...info, sampleRate: 44100, channels: 1, durationMs: 2000 } as typeof info;
    assert.equal(assessAudioQuality({ info: good, clippingRatio: 0, silenceRatio: 0.1 }).ok, true);
    assert.deepEqual(assessAudioQuality({ info: good, clippingRatio: 0.5 }).flags, ["clipping"]);
    assert.deepEqual(assessAudioQuality({ info: null }).flags, ["invalid-format"]);
    const stats = analyzePcmSamples(new Int16Array([0, 0, 32767, -32767, 1000]));
    assert.equal(stats.clippingRatio, 0.4);
    assert.equal(stats.silenceRatio, 0.4);
    assert.equal(parseWavHeader(new Uint8Array([1, 2, 3])), null);
  });

  it("sniff تصویر: png/webp/svg از روی بایت واقعی و رد فایل نامعتبر", () => {
    assert.equal(sniffImageKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4])), "png");
    const webp = new Uint8Array(16);
    webp.set([0x52, 0x49, 0x46, 0x46], 0); webp.set([0x57, 0x45, 0x42, 0x50], 8);
    assert.equal(sniffImageKind(webp), "webp");
    assert.equal(sniffImageKind(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>")), "svg");
    assert.equal(sniffImageKind(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])), null);
  });

  it("پاسخ CV: دایره معتبر قبول، null صادقانه، و مقادیر نامعتبر رد می‌شوند", () => {
    const ok = parseCvClockStrokesResponse({ circle: { cx: 0.5, cy: 0.5, radius: 0.3, residualRms: 0.01, circularity: 0.99, completeness: 1 } });
    assert.ok(ok.ok);
    if (ok.ok) assert.equal(ok.circle?.radius, 0.3);
    const none = parseCvClockStrokesResponse({ circle: null });
    assert.ok(none.ok && none.circle === null);
    assert.equal(parseCvClockStrokesResponse({ circle: { cx: "x" } }).ok, false);
    assert.equal(
      parseCvClockStrokesResponse({ circle: { cx: 0, cy: 0, radius: -1, residualRms: 0, circularity: 2, completeness: 2 } }).ok,
      false,
    );
    assert.equal(parseCvClockStrokesResponse(null).ok, false);
  });

  it("پرچم‌های کیفیت رونویسی: حلقه، طول متن، اعتماد پایین و ناهمخوانی مدل‌ها", () => {
    assert.equal(hasRepeatedLoop("آب آب آب آب"), true);
    assert.equal(hasRepeatedLoop("من به پارک می‌روم"), false);
    assert.equal(hasRepeatedLoop("سلام"), false);
    const flags = detectTranscriptionFlags({
      text: "بای بای بای بای بای",
      durationMs: 2000,
      wordConfidences: [0.9, 0.9, 0.9, 0.9, 0.9],
      detectedLanguage: "fa",
      vadSpeechMs: 1800,
    });
    assert.ok(flags.includes("repeated-loop-suspected"));
    assert.ok(
      detectTranscriptionFlags({ text: "", durationMs: 3000, vadSpeechMs: 1500 }).includes("empty-transcript-with-speech"),
    );
    assert.ok(
      detectTranscriptionFlags({ text: "سلام دنیا امروز", durationMs: 1000, wordConfidences: [0.1, 0.2, 0.1] }).includes(
        "low-word-confidence",
      ),
    );
    assert.ok(
      detectTranscriptionFlags({ text: "hello world", durationMs: 2000, detectedLanguage: "en" }).includes(
        "language-mismatch",
      ),
    );
    assert.equal(transcriptsDisagree("سلام دنیا", "سلام دنیا"), false);
    assert.equal(transcriptsDisagree("سلام دنیا", "خداحافظ دنیا"), true);
  });

  it("تلاش مجدد نمایی و تشخیص خطای گذرا", () => {
    assert.equal(sttRetryDelayMs(1), 2000);
    assert.equal(sttRetryDelayMs(2), 8000);
    assert.equal(sttRetryDelayMs(5), 30000);
    assert.equal(isTransientSttError("stt-http-503"), true);
    assert.equal(isTransientSttError("fetch failed: ECONNREFUSED"), true);
    assert.equal(isTransientSttError("stt-not-configured"), false);
    assert.equal(isTransientSttError("stt-http-422"), false);
  });

  it("WER/CER با تفکیک خطا روی داده مصنوعی با جواب معلوم", () => {
    const del = werBreakdown("سلام دنیا امروز", "سلام دنیا");
    assert.deepEqual([del.deletions, del.insertions, del.substitutions, del.words], [1, 0, 0, 3]);
    assert.ok(Math.abs(del.wer - 1 / 3) < 1e-9);
    const ins = werBreakdown("سلام", "سلام دنیا");
    assert.deepEqual([ins.insertions, ins.deletions], [1, 0]);
    const sub = werBreakdown("عدد پنج", "عدد شش");
    assert.deepEqual([sub.substitutions, sub.wer], [1, 0.5]);
    const cer = cerBreakdown("سلام", "سلام");
    assert.equal(cer.wer, 0);
    const agg = aggregateWerByGroup([
      { reference: "سلام دنیا", hypothesis: "سلام دنیا", group: "fa" },
      { reference: "عدد پنج است", hypothesis: "عدد شش است", group: "fa" },
      { reference: "سلام", hypothesis: "خداحافظ", group: "slow" },
    ]);
    assert.equal(agg.overall.n, 3);
    assert.equal(agg.byGroup["fa"]?.exactMatchRate, 0.5);
    assert.equal(agg.byGroup["slow"]?.exactMatchRate, 0);
  });

  it("SEM و RCI فقط با پارامتر پایایی معتبر", () => {
    assert.equal(standardErrorOfMeasurement(10, 0.75), 5);
    assert.equal(standardErrorOfMeasurement(10, null), null);
    assert.equal(standardErrorOfMeasurement(10, 1.5), null);
    assert.equal(standardErrorOfMeasurement(0, 0.9), null);
    const rci = reliableChangeIndex(10, 5);
    assert.ok(rci && Math.abs(rci.rci - 1.4142) < 0.001 && rci.beyond95 === false);
    const big = reliableChangeIndex(20, 5);
    assert.ok(big && big.beyond95 === true);
    assert.equal(reliableChangeIndex(10, null), null);
  });

  it("دقت تشخیصی با Wilson روی شمارش معلوم", () => {
    const w = wilsonInterval(8, 10);
    assert.ok(w && w.estimate === 0.8 && w.lower > 0.44 && w.lower < 0.54 && w.upper > 0.9 && w.upper < 0.99);
    assert.equal(wilsonInterval(0, 0), null);
    const d = diagnosticAccuracy(8, 2, 9, 2);
    assert.equal(d.sensitivity?.estimate, 0.8);
    assert.equal(d.specificity?.estimate, 0.8182);
    assert.equal(d.ppv?.estimate, 0.8);
    assert.equal(d.npv?.estimate, 0.8182);
  });

  it("تخصیص متوازن بازتولیدپذیر و کد شبه‌نام متوالی", () => {
    const a = allocateSequenceStream("study-seed-1", 40);
    const b = allocateSequenceStream("study-seed-1", 40);
    assert.deepEqual(a, b);
    assert.ok(a.includes("A") && a.includes("B"));
    assert.equal(nextPseudonymCode([]), "MOCA-R-0001");
    assert.equal(nextPseudonymCode(["MOCA-R-0001", "MOCA-R-0009", "junk"]), "MOCA-R-0010");
  });

  it("کنترل کیفیت داده: تکراری، رضایت غایب و نمره خارج از بازه", () => {
    const issues = assessResearchDataQuality({
      participants: [
        { id: "p1", pseudonymCode: "MOCA-R-0001", studyId: "s1", createdAt: new Date() },
        { id: "p2", pseudonymCode: "MOCA-R-0001", studyId: "s1", createdAt: new Date() },
      ],
      consents: [{ participantId: "p1", consentType: "RESEARCH", withdrawnAt: null }],
      validationRecords: [
        { subjectCode: "X1", paperTotal: 35, digitalTotal: 20, intervalDays: -3, observationStatus: "included" },
        { subjectCode: "X2", paperTotal: null, digitalTotal: null, intervalDays: null, observationStatus: "included" },
      ],
    });
    const codes = issues.map((i) => i.code);
    assert.ok(codes.includes("duplicate-pseudonym"));
    assert.ok(codes.includes("missing-research-consent")); // p2
    assert.ok(codes.includes("score-out-of-range"));
    assert.ok(codes.includes("invalid-interval"));
    assert.ok(codes.includes("missing-reference-rating"));
  });
});

describe("فاز ۶: شبیه‌سازی سناریوهای جامع A تا H", () => {
  it("A) اجرای کامل با پاسخ‌های معتبر: نمره خام و تعدیل‌شده دقیق و سقف ۳۰", () => {
    const result = computeMocaResult({ domains: fullDomains(5), educationYears: 8, config });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.value.rawTotalScore, 29);
      assert.equal(result.value.adjustedTotalScore, 30); // 29+1 capped
      assert.equal(result.value.educationAdjustment, 1);
    }
  });

  it("B) پاسخ‌های نادرست: نمره پایین ثبت می‌شود ولی هیچ برچسب شدت/تشخیص ساخته نمی‌شود", () => {
    const domains = fullDomains(0);
    domains.naming = { score: 0, missingCount: 0 };
    domains.attention = { score: 1, missingCount: 0 };
    const result = computeMocaResult({ domains, educationYears: 16, config });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.ok((result.value.rawTotalScore ?? 99) < 26);
      assert.equal(result.value.educationAdjustment, 0);
    }
    const draft = generateInterpretationDraft({
      domains: [{ domain: "naming", score: 0, maxScore: 3 }],
      rawTotalScore: 10,
      educationAdjustment: 0,
      adjustedTotalScore: 10,
      contentVersion: "fa-demo-1.0.0",
    });
    assert.ok(!JSON.stringify(draft).includes("MCI"));
  });

  it("C) پاسخ‌های غایب: نمره null می‌ماند و مجموع کامل ساخته نمی‌شود", () => {
    const domains = fullDomains(5);
    domains.orientation = { score: null, missingCount: 3 };
    const result = computeMocaResult({ domains, educationYears: 10, config });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.value.rawTotalScore, null);
      assert.equal(result.value.adjustedTotalScore, null);
    }
  });

  it("D+E) وقفه فنی/خرابی میکروفون: پرچم متخصص لازم است و سکوت هرگز نمره نیست", () => {
    assert.equal(requiresSpecialistReviewAfterInterruption(true), true);
    assert.equal(requiresSpecialistReviewAfterInterruption(false), false);
    const silent = analyzeAudioLevels([
      { tMs: 0, rms: 0 },
      { tMs: 100, rms: 0 },
      { tMs: 200, rms: 0 },
    ]);
    assert.ok(silent.flags.length > 0);
    // پرچم فنی نباید به score تبدیل شود: در برآورد استاندارد قلم حل‌نشده می‌ماند
    const incomplete = buildStandardScoringResult({
      items: [{ itemKey: "x", domain: "attention", maxScore: 1, score: null }],
      educationYears: 10,
      config: DEFAULT_MOCHA_SCORING_CONFIG,
    });
    assert.ok(!("errors" in incomplete));
    if (!("errors" in incomplete)) assert.equal(incomplete.rawTotalScore, null);
  });

  it("F) اصلاح توسط متخصص: تغییر نمره نیازمند دلیل است", () => {
    assert.equal(
      validateReviewDecision({ decision: "approve", suggestedScore: 1, specialistScore: 3, maximumScore: 3 }).ok,
      false,
    );
    const ok = validateReviewDecision({
      decision: "approve",
      suggestedScore: 1,
      specialistScore: 3,
      maximumScore: 3,
      note: "شواهد شنیداری بازبینی شد",
    });
    assert.ok(ok.ok);
    if (ok.ok) assert.equal(ok.finalScore, 3);
  });

  it("G) عدم قطعیت AI: پیشنهاد null می‌ماند و جعل پیشنهاد رد می‌شود", () => {
    const base = evaluateItem({ itemKey: "naming-1", domain: "naming", maximumScore: 1, missing: true });
    assert.equal(base.standardScore, null);
    assert.ok(validateAiEvaluationResult({ ...base, suggestedScore: 5 }).length > 0);
  });

  it("H) محتوای بالینی غیرمجاز: حالت بالینی خاموش و ترفیع محرک دمو رد می‌شود", () => {
    const flags = resolveMocaFeatureFlags({});
    assert.equal(flags.clinicalModeEnabled, false);
    assert.equal(flags.remoteEnabled, false);
    assert.equal(flags.externalAiEnabled, false);
    assert.equal(canPromoteStimulusToClinical(PRACTICE_ILLUSTRATION_ASSET, "LICENSE-REF-1").allowed, false);
    assert.equal(DEMO_MOKA_MANIFEST.approvedForClinicalUse, false);
  });

  it("فاز ۱۰: محرک‌های نام‌گذاری آزمایشی — ترتیب مرجع، شناسه کاننیکال و عدم افشای پاسخ", () => {
    assert.deepEqual([...NAMING_STIMULUS_ORDER], ["lion", "rhinoceros", "camel"]);
    assert.deepEqual(
      NAMING_STIMULUS_ASSETS.map((a) => a.assetId),
      ["moca.naming.lion.color.v1", "moca.naming.rhinoceros.color.v1", "moca.naming.camel.color.v1"],
    );
    for (const entry of NAMING_STIMULUS_ASSETS) {
      assert.equal(entry.clinicalApproval, false);
      assert.equal(entry.licenseStatus, "AI_GENERATED_EXPERIMENTAL");
      assert.equal(entry.sourceType, "AI_GENERATED_EXPERIMENTAL_STIMULUS");
      assert.equal(validateMultimediaEntry(entry).ok, true);
      assert.equal(isClinicallyUsableMultimedia(entry), false);
      assert.ok(entry.filePath.startsWith("moca-experimental/"));
      assert.ok(!entry.filePath.startsWith("/moca-assets/"));
    }
    for (const token of Object.keys(STIMULUS_TOKEN_TO_ASSET)) {
      assert.ok(!/lion|camel|rhino/i.test(token), token);
    }
    assert.equal(stimulusTokenForAsset("moca.naming.camel.color.v1"), "s3");
    assert.equal(stimulusTokenForAsset("moca.visuospatial.cube.v1"), "cube2"); // فاز ۱۲: cube1 = SVG عرضه‌شده مالک
  });

  it("فاز ۱۰: مکعب بازسازی‌شده آزمایشی است و هرگز بالینی نمی‌شود", () => {
    assert.equal(CUBE_STIMULUS_ASSETS.length, 2);
    for (const entry of CUBE_STIMULUS_ASSETS) {
      assert.equal(entry.clinicalApproval, false);
      assert.equal(entry.sourceType, "RECONSTRUCTED_GEOMETRIC_STIMULUS");
      assert.equal(validateMultimediaEntry(entry).ok, true);
      assert.equal(isClinicallyUsableMultimedia(entry), false);
    }
    const fakeClinicalCube = { ...CUBE_STIMULUS_ASSETS[0], clinicalApproval: true };
    assert.equal(validateMultimediaEntry(fakeClinicalCube).ok, false);
  });

  it("فاز ۱۰: پاک‌سازی SVG اسکریپت و ارجاع خارجی را حذف و هندسه را نگه می‌دارد", () => {
    const dirty = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><script>alert(1)</script><line x1="0" y1="0" x2="9" y2="9" onload="steal()" href="javascript:evil()"/><a href="https://example.com/x"><rect width="5" height="5"/></a></svg>`;
    const { ok, svg, removed } = sanitizeSvg(dirty);
    assert.equal(ok, true);
    assert.ok(!svg.includes("<script"));
    assert.ok(!svg.includes("onload"));
    assert.ok(!svg.includes("javascript:"));
    assert.ok(!svg.includes("example.com"));
    assert.ok(svg.includes("<line"));
    assert.ok(removed.length >= 3);
    assert.equal(sanitizeSvg("not an svg").ok, false);
  });

  it("فاز ۱۰: شناسه‌های مانیفست یکتا و مسیرهای عمومی/خصوصی جدا هستند", () => {
    const ids = ALL_MULTIMEDIA_ENTRIES.map((e) => e.assetId);
    assert.equal(new Set(ids).size, ids.length);
    for (const entry of ALL_MULTIMEDIA_ENTRIES) {
      if (entry.usage === "experimental" || entry.usage === "authorized") {
        assert.ok(!entry.filePath.startsWith("/moca-assets/"), entry.assetId);
      }
    }
  });

  it("فاز ۱۱: هر ۷ MP3 غیربالینی روی دیسک موجود و با sniff صوتی معتبر است", () => {
    const mp3Entries = ALL_MULTIMEDIA_ENTRIES.filter((e) => e.assetType === "audio" && e.usage !== "authorized");
    assert.equal(mp3Entries.length, 7);
    for (const entry of mp3Entries) {
      const disk = join(process.cwd(), "public", entry.filePath);
      assert.ok(existsSync(disk), entry.filePath);
      const bytes = readFileSync(disk);
      assert.ok(bytes.length > 10_000, `${entry.assetId} suspiciously small`);
      const sniffed = sniffAudio(new Uint8Array(bytes));
      assert.equal(sniffed?.ext, "mp3", entry.assetId);
      assert.equal(entry.clinicalApproval, false);
    }
  });

  it("فاز ۱۱: زمان‌بندی تن‌ها قطعی و یکنوا است (ISI ثابت)", () => {
    const seq = buildAuditoryToneSequence("moca-vigilance-demo");
    const again = buildAuditoryToneSequence("moca-vigilance-demo");
    assert.deepEqual(seq, again);
    for (let i = 1; i < seq.length; i++) {
      assert.equal(seq[i].startMs - seq[i - 1].startMs, DEFAULT_AUDITORY_ATTENTION_CONFIG.intervalMs);
    }
    assert.ok(seq.some((t) => t.isTarget));
    assert.ok(seq.every((t) => t.startMs >= 0));
  });

  it("فاز ۱۱: رکورد کلامی با مُهر زمانی معتبر می‌ماند (مبنای تأخیر یادآوری)", () => {
    const rec = {
      itemKey: "delayed-recall-word-1",
      domain: "delayedRecall" as const,
      sessionId: null,
      mode: "text" as const,
      transcriptOriginal: "مداد",
      transcriptNormalized: "مداد",
      recordingUploadId: null,
      durationMs: null,
      missing: false,
      cueLevel: "spontaneous" as const,
      qualityFlags: [],
      recordedAt: new Date().toISOString(),
    };
    assert.equal(validateMocaVerbalResponse(rec).ok, true);
  });

  it("فاز ۱۲: هندسه Trail از فرم مرجع — ۱۰ گره، توالی درست و اتصال نمایشی", () => {
    assert.equal(TRAIL_NODES.length, 10);
    assert.deepEqual([...TRAIL_CORRECT_SEQUENCE], ["n1", "alef", "n2", "beh", "n3", "peh", "n4", "teh", "n5", "seh"]);
    assert.equal(TRAIL_START_NODE_ID, "n1");
    assert.equal(TRAIL_END_NODE_ID, "seh");
    assert.deepEqual(TRAIL_DEMONSTRATION_LINKS, [["n1", "alef"], ["alef", "n2"]]);
    for (const node of TRAIL_NODES) {
      assert.ok(node.x >= 0 && node.x <= 1 && node.y >= 0 && node.y <= 1, node.id);
      assert.ok(node.r > 0.05 && node.r < 0.1, node.id);
      assert.ok(node.labelFa.length >= 1);
    }
    assert.equal(trailNodeById("n1")?.labelFa, "۱");
    assert.equal(trailNodeById("seh")?.labelFa, "ث");
    // همه گره‌های توالی در هندسه وجود دارند
    for (const id of TRAIL_CORRECT_SEQUENCE) assert.ok(trailNodeById(id), id);
  });

  it("فاز ۱۲: مکعب عرضه‌شده روی cube1 است و نسخه بازسازی‌شده cube2 باقی می‌ماند", () => {
    assert.equal(STIMULUS_TOKEN_TO_ASSET["cube1"], "moca.visuospatial.cube.supplied.v1");
    assert.equal(STIMULUS_TOKEN_TO_ASSET["cube2"], "moca.visuospatial.cube.v1");
    assert.equal(SUPPLIED_CUBE_ASSET.clinicalApproval, false);
    assert.equal(SUPPLIED_CUBE_ASSET.width, 640);
    assert.equal(validateMultimediaEntry(SUPPLIED_CUBE_ASSET).ok, true);
    assert.equal(isClinicallyUsableMultimedia(SUPPLIED_CUBE_ASSET), false);
  });

  it("فاز ۱۳: شاخص‌های آزمایشی فقط از داده موجود محاسبه می‌شوند و غایب null می‌ماند", () => {
    const strokes = [
      { points: [{ x: 0, y: 0, t: 0 }, { x: 0.5, y: 0, t: 500 }, { x: 0.5, y: 0.5, t: 1000 }] },
      { points: [{ x: 0.5, y: 0.5, t: 1500 }, { x: 1, y: 0.5, t: 2000 }] },
    ];
    const dm = drawingMetrics(strokes);
    assert.equal(dm.strokeCount, 2);
    assert.equal(dm.penLifts, 1);
    assert.equal(dm.durationMs, 2000);
    assert.ok(dm.pathLength !== null && Math.abs(dm.pathLength - 1.5) < 1e-9);
    assert.deepEqual(drawingMetrics(null), { durationMs: null, strokeCount: null, penLifts: null, pathLength: null });
    assert.equal(speechRateWpm("سلام دنیا امروز فردا", 60000), 4);
    assert.equal(speechRateWpm(null, 60000), null);
    assert.equal(maxRepeatedTokenRun("آب آب آب"), 3);
    const rows = buildCognitiveMetrics({ strokes, speechDurationMs: 60000, transcriptNormalized: "سلام دنیا", trail: null, sessionDurationMs: 600000 });
    const byId = new Map(rows.map((r) => [r.id, r.value]));
    assert.equal(byId.get("stroke-count"), 2);
    assert.equal(byId.get("trail-completion-time"), null);
    assert.equal(byId.get("task-completion-time"), 600000);
    for (const row of rows) assert.equal(row.validationStatus, "exploratory-not-validated");
  });

  it("فاز ۱۳: پروفایل حافظه — تأخیر از مُهرها، انحراف فقط برای داده ناقص/وقفه", () => {
    const t0 = new Date("2026-01-01T10:00:00.000Z");
    const rec = (itemKey: string, atSec: number, cueLevel: string | null = null, missing = false) => ({
      itemKey,
      domain: "registration",
      missing,
      rawResponseJson: JSON.stringify({
        verbalRecords: [{ itemKey, cueLevel, recordedAt: new Date(t0.getTime() + atSec * 1000).toISOString() }],
      }),
    });
    const profile = buildMemoryProfile([rec("registration-trial-1", 0), rec("registration-trial-2", 20), rec("registration-trial-3", 40)], {});
    assert.equal(profile.recallDelayMs, null);
    assert.ok(profile.deviations.some((d) => d.includes("یادآوری خودانگیخته")));
    const withRecall = buildMemoryProfile(
      [
        rec("registration-trial-1", 0),
        rec("registration-trial-2", 20),
        rec("registration-trial-3", 40),
        {
          itemKey: "delayed-recall-word-1",
          domain: "delayedRecall",
          missing: false,
          rawResponseJson: JSON.stringify({
            verbalRecords: [
              { itemKey: "delayed-recall-word-1", cueLevel: "spontaneous", recordedAt: new Date(t0.getTime() + 40000 + 46000).toISOString() },
            ],
            recallDelayMs: 46000,
          }),
        },
      ],
      { interruptionFlagged: true },
    );
    assert.equal(withRecall.recallDelayMs, 46000);
    assert.ok(withRecall.deviations.some((d) => d.includes("وقفه")));
    assert.equal(withRecall.spontaneousRecall?.present, true);
  });

  it("فاز ۱۳: گارد آپلود جریانی سقف را اعمال می‌کند", async () => {
    const small = new ReadableStream<Uint8Array>({
      start(c) { c.enqueue(new Uint8Array([1, 2, 3])); c.close(); },
    });
    assert.equal((await readBodyWithLimit(small, 10)).length, 3);
    const big = new ReadableStream<Uint8Array>({
      start(c) { c.enqueue(new Uint8Array(100)); c.enqueue(new Uint8Array(100)); c.close(); },
    });
    await assert.rejects(readBodyWithLimit(big, 150), BodyTooLargeError);
  });

  it("فاز ۱۴: مجوزهای منشی — پیش‌فرض محدود، ادمین کامل بی‌تغییر", () => {
    assert.equal(canAccessAdminModule({ role: "ADMIN", adminPermissions: null }, "payouts"), true);
    assert.equal(canAccessAdminModule({ role: "ADMIN", adminPermissions: JSON.stringify(["users"]) }, "payouts"), false);
    const secretary = { role: "SECRETARY", adminPermissions: serializeAdminPermissions(SECRETARY_DEFAULT_MODULES) };
    assert.equal(canAccessAdminModule(secretary, "users"), true);
    assert.equal(canAccessAdminModule(secretary, "courses"), true);
    assert.equal(canAccessAdminModule(secretary, "payouts"), false);
    assert.equal(canAccessAdminModule(secretary, "audit"), false);
    assert.equal(canAccessAdminModule({ role: "SECRETARY", adminPermissions: null }, "users"), false);
    assert.equal(canAccessAdminModule({ role: "PATIENT", adminPermissions: serializeAdminPermissions(["users"]) }, "users"), false);
    assert.deepEqual(parseAdminPermissions(JSON.stringify(["users", "bogus", 42])), ["users"]);
    assert.equal(parseAdminPermissions("not-json"), null);
    assert.equal(serializeAdminPermissions(["bogus"]), null);
    assert.ok(Object.keys(ADMIN_MODULES).length >= 15);
  });
});
