import "server-only";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { workflowTransaction } from "@/lib/workflow-transaction";
import { planUsable, sortPlansForUse } from "@/lib/clinician-plans";
import { getTest } from "@/data/tests";
import {
  CONNERS_DEFINITION_VERSION,
  CONNERS_ENGINE_VERSION,
  CONNERS_KEY_VERSION,
  CONNERS_META,
  type ConnersDefinitionMeta,
  type ConnersSex,
  type ConnersSlug,
} from "./types";
import {
  ageYearsAt,
  pickConnersNormGroup,
  scoreConners,
  type ConnersNormResolver,
} from "./scoring";
import { mchatAgeMonths, scoreMCHAT } from "@/lib/mchat/scoring";

export type ConnersDemographicsInput = {
  subjectName?: string | null;
  birthDate?: string | null;
  sex?: string | null;
  grade?: string | null;
  respondentName?: string | null;
  respondentRelation?: string | null;
  teacherAcquaintance?: string | null;
  observationConditions?: string | null;
  adultEducation?: string | null;
  adultEmployment?: string | null;
  maritalStatus?: string | null;
  fieldOfStudy?: string | null;
  priorDiagnosis?: string | null;
  medicationStatus?: string | null;
};

export function normalizeConnersSex(v: string | null | undefined): ConnersSex {
  const s = (v ?? "").toUpperCase();
  if (s === "MALE" || s === "FEMALE" || s === "OTHER") return s;
  return "UNKNOWN";
}

export function parseConnersDate(v: unknown): Date | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const raw = v.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (m) {
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return Number.isFinite(d.getTime()) ? d : null;
  }
  const d = new Date(raw);
  return Number.isFinite(d.getTime()) ? d : null;
}

function clampText(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().slice(0, max);
  return t || null;
}

export async function getApprovedClinicianProfile(userId: string) {
  return db.clinicianProfile.findUnique({
    where: { userId },
    select: { id: true, userId: true, status: true, kind: true },
  });
}

/** دسترسی متخصص به آزمودنی کانرز: سازنده، یا دارنده‌ی رضایت فعال نسبت به کاربرِ متصل آزمودنی */
export async function clinicianCanAccessConnersSubject(
  clinicianProfileId: string,
  userId: string,
  subject: { createdById: string; patientUserId: string | null },
): Promise<boolean> {
  if (subject.createdById === userId) return true;
  if (!subject.patientUserId) return false;
  const grant = await db.accessGrant.findUnique({
    where: { patientId_clinicianId: { patientId: subject.patientUserId, clinicianId: clinicianProfileId } },
    select: { revokedAt: true },
  });
  return Boolean(grant && !grant.revokedAt);
}

export type ActiveNormInfo = {
  resolver: ConnersNormResolver;
  normSet: { id: string; version: string; source: string; licenseStatus: string } | null;
};

/** لود جدول هنجار فعال یک فرم و ساخت resolver نمایشی/رسمی بر اساس گروه جنس+سن */
export async function loadActiveConnersNorm(testSlug: string): Promise<ActiveNormInfo> {
  const set = await db.connersNormSet.findFirst({
    where: { testSlug, isActive: true },
    orderBy: { createdAt: "desc" },
    include: { groups: { include: { entries: true } } },
  });
  if (!set) {
    return { resolver: () => null, normSet: null };
  }
  const entryByKey = new Map<string, { tScore: number; percentile: number | null }>();
  for (const g of set.groups) {
    for (const e of g.entries) {
      entryByKey.set(`${g.id}|${e.scaleKey}|${e.rawScore}`, { tScore: e.tScore, percentile: e.percentile });
    }
  }
  const resolver: ConnersNormResolver = ({ scaleKey, rawScore, sex, ageYears }) => {
    const group = pickConnersNormGroup(set.groups, sex, ageYears);
    if (!group) return null;
    const hit = entryByKey.get(`${group.id}|${scaleKey}|${rawScore}`);
    if (!hit) return null;
    return {
      tScore: hit.tScore,
      percentile: hit.percentile,
      groupLabel: `${group.sex === "ALL" ? "همه" : group.sex === "MALE" ? "مرد" : "زن"} ${group.ageMin} تا ${group.ageMax} سال`,
      isDemo: set.licenseStatus === "DEMO_ONLY",
    };
  };
  return {
    resolver,
    normSet: { id: set.id, version: set.version, source: set.source, licenseStatus: set.licenseStatus },
  };
}

const DEMO_NORM_VERSION = "demo-norms-v1";
const DEMO_NORM_SOURCE = "DEMO_SYNTHETIC_NOT_FOR_CLINICAL_USE";

function demoBandsFor(slug: ConnersSlug): [number, number][] {
  return slug === "conners-adult"
    ? [[18, 29], [30, 39], [40, 49], [50, 64], [65, 99]]
    : [[3, 5], [6, 8], [9, 11], [12, 14], [15, 17]];
}

/** ساخت هنجار نمایشی مصنوعی (فقط برای توسعه زیرساخت؛ با منبع DEMO و هرگز برای گزارش بالینی واقعی) */
export async function seedDemoConnersNorms(createdById: string): Promise<{ created: number; skipped: number }> {
  let created = 0;
  let skipped = 0;
  for (const slug of Object.keys(CONNERS_META) as ConnersSlug[]) {
    // بزرگسالان (CAARS-S:SV): هنجار نمایشی ساخته نمی‌شود؛ فقط هنجار دارای مجوز فعال می‌شود
    if (slug === "conners-adult") {
      skipped += 1;
      continue;
    }
    const meta = CONNERS_META[slug];
    const existing = await db.connersNormSet.findUnique({
      where: { testSlug_version: { testSlug: slug, version: DEMO_NORM_VERSION } },
      select: { id: true },
    });
    if (existing) {
      skipped += 1;
      continue;
    }
    await workflowTransaction(async (tx) => {
      await tx.connersNormSet.updateMany({ where: { testSlug: slug, isActive: true }, data: { isActive: false } });
      const set = await tx.connersNormSet.create({
        data: {
          testSlug: slug,
          version: DEMO_NORM_VERSION,
          source: DEMO_NORM_SOURCE,
          licenseStatus: "DEMO_ONLY",
          isActive: true,
          createdById,
        },
      });
      for (const sex of ["ALL", "MALE", "FEMALE"] as const) {
        for (const [ageMin, ageMax] of demoBandsFor(slug)) {
          const group = await tx.connersNormGroup.create({
            data: { normSetId: set.id, sex, ageMin, ageMax },
          });
          for (const plan of meta.scales) {
            const maxRaw = plan.itemIds.length * 3;
            const mean = maxRaw * 0.35;
            const sd = Math.max(1, maxRaw * 0.18);
            const rows = Array.from({ length: maxRaw + 1 }, (_, raw) => ({
              groupId: group.id,
              scaleKey: plan.key,
              rawScore: raw,
              tScore: Math.round(Math.min(100, Math.max(20, 50 + 10 * ((raw - mean) / sd))) * 10) / 10,
              percentile: null,
            }));
            await tx.connersNormEntry.createMany({ data: rows });
          }
        }
      }
    });
    created += 1;
  }
  return { created, skipped };
}

const NO_CREDIT = new Error("conners-no-credit");
const NO_ACCESS = new Error("conners-no-access");
const NO_PAYMENT = new Error("conners-no-payment");

/** مصرف اعتبار متخصص دقیقاً با همان ترتیب تکمیل اجرای بالینی موجود (اشتراک ← پلن) */
async function consumeClinicianCreditTx(
  tx: Parameters<Parameters<typeof workflowTransaction>[0]>[0],
  clinicianProfileId: string,
): Promise<string | null> {
  const now = new Date();
  await tx.clinicianTestPlan.updateMany({
    where: { clinicianId: clinicianProfileId, status: "ACTIVE", expiresAt: { lte: now } },
    data: { status: "EXPIRED" },
  });
  const subscriptions = await tx.clinicianSubscription.findMany({
    where: { clinicianId: clinicianProfileId, status: "ACTIVE", endsAt: { gt: now }, testQuota: { gt: 0 } },
    orderBy: { endsAt: "asc" },
  });
  for (const sub of subscriptions) {
    if (sub.usedTests >= sub.testQuota) continue;
    const consumed = await tx.clinicianSubscription.updateMany({
      where: { id: sub.id, status: "ACTIVE", usedTests: sub.usedTests, endsAt: { gt: now } },
      data: { usedTests: { increment: 1 } },
    });
    if (consumed.count) return null;
  }
  const plans = sortPlansForUse(
    await tx.clinicianTestPlan.findMany({ where: { clinicianId: clinicianProfileId, status: "ACTIVE" } }),
  );
  for (const plan of plans) {
    if (!planUsable(plan, now)) continue;
    const consumed = await tx.clinicianTestPlan.updateMany({
      where: { id: plan.id, status: "ACTIVE", usedTests: plan.usedTests, expiresAt: plan.expiresAt },
      data: {
        usedTests: { increment: 1 },
        ...(plan.totalTests !== null && plan.usedTests + 1 >= plan.totalTests ? { status: "EXHAUSTED" as const } : {}),
      },
    });
    if (consumed.count) return plan.id;
  }
  throw NO_CREDIT;
}

type TxClient = Parameters<Parameters<typeof workflowTransaction>[0]>[0];

export async function logConnersReview(
  client: TxClient | typeof db,
  input: { sessionId: string; actorId: string | null; actorName: string | null; action: string; note?: string | null },
): Promise<void> {
  await client.connersReviewLog.create({
    data: {
      sessionId: input.sessionId,
      actorId: input.actorId,
      actorName: input.actorName,
      action: input.action,
      note: input.note ?? null,
    },
  });
}

export function cleanConnersAnswers(
  testSlug: string,
  answers: Record<string, unknown>,
): { clean: Record<string, number>; missingIds: string[] } {
  const test = getTest(testSlug);
  const clean: Record<string, number> = {};
  const missingIds: string[] = [];
  if (!test) return { clean, missingIds: [] };
  const values = new Set(test.options.map((o) => o.value));
  for (const q of test.questions) {
    const v = answers[q.id];
    if (typeof v === "number" && Number.isInteger(v) && values.has(v)) clean[q.id] = v;
    else missingIds.push(q.id);
  }
  return { clean, missingIds };
}

export type CompleteConnersResult =
  | { ok: true; resultId: string }
  | { ok: false; error: string; missingIds?: string[] };

/**
 * تکمیل جلسه: نمره‌گذاری سروری با نسخه پین‌شده، مصرف یک‌باره اعتبار/خرید،
 * ثبت نتیجه و حذف پیش‌نویس — همه در یک تراکنش. تکمیل مجدد، همان نتیجه قبلی را برمی‌گرداند.
 */
export async function completeConnersSessionCore(args: {
  sessionId: string;
  answers: Record<string, unknown>;
  demographics: ConnersDemographicsInput;
  actorUserId: string;
  actorName: string;
}): Promise<CompleteConnersResult> {
  const session = await db.connersSession.findUnique({
    where: { id: args.sessionId },
    include: { subject: true, result: { select: { id: true } } },
  });
  if (!session) return { ok: false, error: "جلسه یافت نشد." };
  if (session.status === "COMPLETED" && session.result) return { ok: true, resultId: session.result.id };
  if (session.status === "CANCELLED") return { ok: false, error: "این جلسه لغو شده است." };
  if (session.expiresAt && session.expiresAt.getTime() <= Date.now()) {
    return { ok: false, error: "مهلت این لینک به پایان رسیده است." };
  }
  const test = getTest(session.testSlug);
  const isMchat = session.testSlug === "m-chat-rf";
  const meta = CONNERS_META[session.testSlug as ConnersSlug] as ConnersDefinitionMeta | undefined;
  if (!test || (!meta && !isMchat)) return { ok: false, error: "تعریف آزمون یافت نشد." };

  const { clean, missingIds } = cleanConnersAnswers(session.testSlug, args.answers);
  if (missingIds.length) {
    return {
      ok: false,
      error: `پاسخ همه گویه‌ها لازم است؛ ${missingIds.length} گویه بدون پاسخ مانده است.`,
      missingIds,
    };
  }

  const demo = args.demographics;
  const birthDate = parseConnersDate(demo.birthDate) ?? session.subject.birthDate;
  const sex = normalizeConnersSex(demo.sex ?? session.subjectSex ?? session.subject.sex);
  const ageYears = birthDate ? ageYearsAt(birthDate, new Date()) : null;
  let scoresJson: string;
  let normSetId: string | null = null;
  let normSource: string;
  let licenseStatus: string;
  let definitionVersion: string;
  let scoringKeyVersion: string;
  let scoringEngineVersion: string;
  let childAgeMonths: number | null = null;
  let completeFlag = true;
  const gateState = await getConnersGateState(session.testSlug);
  if (isMchat) {
    if (!birthDate) return { ok: false, error: "تاریخ تولد کودک ثبت نشده است." };
    childAgeMonths = mchatAgeMonths(birthDate, new Date());
    if (childAgeMonths < 16 || childAgeMonths > 30) {
      return { ok: false, error: "این آزمون برای کودکان ۱۶ تا ۳۰ ماهه است." };
    }
    const numericAnswers: Record<number, "YES" | "NO"> = {};
    for (let i = 1; i <= 20; i++) {
      const rawVal = clean[`q${i}`];
      const isReverse = i === 2 || i === 5 || i === 12;
      numericAnswers[i] = isReverse ? (rawVal === 1 ? "YES" : "NO") : (rawVal === 1 ? "NO" : "YES");
    }
    const mchatOut = scoreMCHAT(numericAnswers);
    scoresJson = JSON.stringify(mchatOut);
    normSource = "RAW_ONLY_NO_NORMS";
    licenseStatus = gateState.licenseStatus;
    definitionVersion = "m-chat-rf-v1";
    scoringKeyVersion = "mchat-key-v1";
    scoringEngineVersion = "mchat-engine-v1";
  } else {
    const { resolver, normSet } = await loadActiveConnersNorm(session.testSlug);
    const scoring = scoreConners(test, meta!, clean, { ageYears, sex }, resolver);
    scoresJson = JSON.stringify(scoring.scales);
    normSetId = normSet?.id ?? null;
    normSource = normSet?.source ?? "NO_NORM_SET";
    licenseStatus = gateState.licenseStatus;
    definitionVersion = meta!.definitionVersion;
    scoringKeyVersion = meta!.scoringKeyVersion;
    scoringEngineVersion = CONNERS_ENGINE_VERSION;
    completeFlag = scoring.complete;
  }

  const demoSnapshot = {
    subjectNameSnapshot: clampText(demo.subjectName, 120),
    subjectBirthDate: birthDate,
    subjectSex: sex === "UNKNOWN" ? null : sex,
    subjectAgeYears: ageYears,
    gradeSnapshot: clampText(demo.grade, 60),
    respondentRelation: clampText(demo.respondentRelation, 80),
    teacherAcquaintance: clampText(demo.teacherAcquaintance, 120),
    observationConditions: clampText(demo.observationConditions, 1000),
    adultEducation: clampText(demo.adultEducation, 120),
    adultEmployment: clampText(demo.adultEmployment, 120),
    maritalStatus: clampText(demo.maritalStatus, 60),
    fieldOfStudy: clampText(demo.fieldOfStudy, 120),
    priorDiagnosis: clampText(demo.priorDiagnosis, 500),
    medicationStatus: clampText(demo.medicationStatus, 120),
    respondentName: clampText(demo.respondentName, 120) ?? session.respondentName,
  };

  try {
    return await workflowTransaction(async (tx) => {
      const now = new Date();
      const claimed = await tx.connersSession.updateMany({
        where: {
          id: session.id,
          status: { in: ["PENDING", "IN_PROGRESS"] },
        },
        data: { status: "COMPLETED", completedAt: now, startedAt: session.startedAt ?? now, ...demoSnapshot, ...(childAgeMonths !== null ? { childAgeMonths } : {}) },
      });
      if (!claimed.count) {
        const existing = await tx.connersResult.findUnique({
          where: { sessionId: session.id },
          select: { id: true },
        });
        if (existing) return { ok: true as const, resultId: existing.id };
        throw NO_ACCESS;
      }

      // اعتبار: سازنده متخصص (اشتراک/پلن) یا خرید تکی کاربر در حالت خوداجرایی
      const creatorProfile = await tx.clinicianProfile.findUnique({
        where: { userId: session.createdById },
        select: { id: true, status: true },
      });
      let purchaseId: string | null = null;
      if (creatorProfile && session.administrationMode !== "SELF") {
        if (creatorProfile.status !== "APPROVED") throw NO_ACCESS;
        await consumeClinicianCreditTx(tx, creatorProfile.id);
      } else {
        const price = (await tx.testSetting.findUnique({ where: { slug: session.testSlug }, select: { price: true } }))?.price ?? 0;
        if (price > 0) {
          const purchase = await tx.testPurchase.findFirst({
            where: { userId: args.actorUserId, testSlug: session.testSlug, status: "PAID" },
            orderBy: { createdAt: "asc" },
            select: { id: true },
          });
          if (!purchase) throw NO_PAYMENT;
          const used = await tx.testPurchase.updateMany({
            where: { id: purchase.id, status: "PAID" },
            data: { status: "USED", usedAt: now },
          });
          if (!used.count) throw NO_PAYMENT;
          purchaseId = purchase.id;
        }
      }

      const result = await tx.connersResult.create({
        data: {
          sessionId: session.id,
          subjectId: session.subjectId,
          testSlug: session.testSlug,
          respondentType: session.respondentType,
          answersJson: JSON.stringify(clean),
          scoresJson,
          definitionVersion,
          scoringKeyVersion,
          scoringEngineVersion,
          normSetId,
          normSource,
          licenseStatus,
          completedAt: now,
        },
      });
      if (purchaseId) {
        await tx.testPurchase.update({ where: { id: purchaseId }, data: { resultId: result.id } });
      }
      await tx.connersResponseDraft.deleteMany({ where: { sessionId: session.id } });
      await logConnersReview(tx, {
        sessionId: session.id,
        actorId: args.actorUserId,
        actorName: args.actorName,
        action: "COMPLETE",
        note: `${session.testSlug} · ${completeFlag ? "complete" : "partial"}`,
      });
      await tx.auditLog.create({
        data: {
          actorId: args.actorUserId,
          action: "conners.complete",
          targetType: "ConnersResult",
          targetId: result.id,
          patientId: session.subject.patientUserId,
          meta: JSON.stringify({ test: session.testSlug, sessionId: session.id }),
        },
      });
      return { ok: true as const, resultId: result.id };
    });
  } catch (error) {
    if (error === NO_CREDIT) return { ok: false, error: "اعتبار آزمون متخصص کافی نیست." };
    if (error === NO_PAYMENT) return { ok: false, error: "برای این آزمون خرید معتبری یافت نشد." };
    if (error === NO_ACCESS) return { ok: false, error: "دسترسی یا وضعیت جلسه معتبر نیست." };
    console.error("completeConnersSessionCore failed", error);
    return { ok: false, error: "ثبت نتیجه انجام نشد. لطفاً دوباره تلاش کنید." };
  }
}

export async function touchConnersAudit(sessionId: string, actorId: string, action: string, meta?: Record<string, unknown>) {
  await audit(actorId, action, { targetType: "ConnersSession", targetId: sessionId, meta });
}

// ───────────────────────────── گیت مجوز/فعال‌سازی ─────────────────────────────

export const CONNERS_LICENSE_SETTING_PREFIX = "connersLicense:";
export const CONNERS_SPECIALIST_SETTING_PREFIX = "connersSpecialistApproved:";

export type ConnersGateState = {
  licenseStatus: string;
  specialistApprovedBy: string | null;
  enabled: boolean;
  price: number;
  activeNormSet: { id: string; version: string; source: string; licenseStatus: string } | null;
};

export async function getConnersGateState(slug: string): Promise<ConnersGateState> {
  const [lic, spec, setting, activeNorm] = await Promise.all([
    db.siteSetting.findUnique({ where: { key: `${CONNERS_LICENSE_SETTING_PREFIX}${slug}` }, select: { value: true } }),
    db.siteSetting.findUnique({ where: { key: `${CONNERS_SPECIALIST_SETTING_PREFIX}${slug}` }, select: { value: true } }),
    db.testSetting.findUnique({ where: { slug }, select: { enabled: true, price: true } }),
    db.connersNormSet.findFirst({
      where: { testSlug: slug, isActive: true },
      orderBy: { createdAt: "desc" },
      select: { id: true, version: true, source: true, licenseStatus: true },
    }),
  ]);
  return {
    licenseStatus: lic?.value === "AUTHORIZED" ? "AUTHORIZED" : "DEMO_ONLY",
    specialistApprovedBy: spec?.value || null,
    enabled: setting?.enabled ?? false,
    price: setting?.price ?? 0,
    activeNormSet: activeNorm,
  };
}

/** موانع فعال‌سازی عمومی آزمون؛ تا رفع همه آن‌ها، فعال‌سازی ممکن نیست (fail-closed). نبود هنجار مانع نیست: در آن صورت گزارش خام ارائه می‌شود. */
export function connersActivationBlockers(gate: ConnersGateState): string[] {
  const blockers: string[] = [];
  if (gate.licenseStatus !== "AUTHORIZED") blockers.push("مجوز انتشار دیجیتال ثبت نشده است.");
  if (!gate.specialistApprovedBy) blockers.push("تأیید متخصص ناظر ثبت نشده است.");
  return blockers;
}

// ───────────────────────────── لودر صفحه اجرا ─────────────────────────────

export type ConnersRunnerLoad = {
  session: {
    id: string;
    testSlug: string;
    respondentType: string;
    status: string;
    subjectDisplayName: string;
    subjectBirthDate: string | null;
    subjectSex: string;
    grade: string | null;
    respondentName: string | null;
    expiresAt: string | null;
  };
  test: {
    slug: string;
    title: string;
    instructions: string;
    estimatedMinutes: number;
    questions: { id: string; text: string; options?: { label: string; value: number }[] }[];
    options: { label: string; value: number }[];
  };
  draft: { answers: Record<string, number>; demographics: Record<string, string>; currentIndex: number } | null;
  completedResultId: string | null;
  canViewResult: boolean;
};

function parseJsonRecord(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * بارگذاری جلسه برای صفحه اجرا. دسترسی: توکن معتبر لینک، یا کاربر واردشده‌ی منطبق
 * (پاسخ‌دهنده ثبت‌شده/سازنده/آزمودنیِ متصل/مدیر). در غیر این صورت null.
 */
/** مسیر فایل گویه‌های دارای مجوز CAARS-S:SV روی سرور (خارج از گیت) */
export function caarsSvLicensedFilePath(): string {
  const dir = process.env.LICENSED_TESTS_DIR || path.join(process.cwd(), "licensed-tests");
  return path.join(dir, "conners-items", "caars-sv-items.json");
}

export function hasCaarsSvLicensedFile(): boolean {
  try {
    return existsSync(caarsSvLicensedFilePath());
  } catch {
    return false;
  }
}

/**
 * خواندن متن گویه‌ها و دستورالعمل CAARS-S:SV از فایل دارای مجوز روی سرور.
 * ساختار فایل: { "instructions"?: string, "items": { "q1": "...", ... } }
 * در نبود فایل، null برمی‌گردد و تعریف کد (بدون متن واقعی) استفاده می‌شود.
 */
export function loadCaarsSvItemTexts(): { instructions?: string; items: Record<string, string> } | null {
  try {
    const raw = readFileSync(caarsSvLicensedFilePath(), "utf8");
    const parsed = JSON.parse(raw) as { instructions?: unknown; items?: unknown };
    if (!parsed || typeof parsed !== "object" || !parsed.items || typeof parsed.items !== "object" || Array.isArray(parsed.items)) return null;
    const items: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed.items as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) items[k] = v.trim();
    }
    if (!Object.keys(items).length) return null;
    return {
      instructions: typeof parsed.instructions === "string" && parsed.instructions.trim() ? parsed.instructions.trim() : undefined,
      items,
    };
  } catch {
    return null;
  }
}

/**
 * ذخیره متن گویه‌های CAARS-S:SV روی سرور از پنل مدیریت.
 * متن‌ها فقط توسط مدیر (مالک) وارد می‌شوند و در مخزن گیت قرار نمی‌گیرند.
 */
export function saveCaarsSvItemTexts(input: { instructions?: string; items: Record<string, string> }): { filled: number } {
  const items: Record<string, string> = {};
  for (let i = 1; i <= 30; i++) {
    const v = input.items[`q${i}`];
    if (typeof v === "string" && v.trim()) items[`q${i}`] = v.trim().slice(0, 1000);
  }
  const targetPath = caarsSvLicensedFilePath();
  mkdirSync(path.dirname(targetPath), { recursive: true });
  const payload = {
    instructions: input.instructions?.trim() ? input.instructions.trim().slice(0, 3000) : undefined,
    items,
  };
  writeFileSync(targetPath, JSON.stringify(payload, null, 2) + "\n", "utf8");
  return { filled: Object.keys(items).length };
}

/** نام فایل گویه‌های دارای مجوز هر فرم روی سرور (خارج از گیت) */
export function connersLicensedFileName(slug: string): string | null {
  if (slug === "conners-adult") return "caars-sv-items.json";
  if (slug === "conners-parent") return "conners-parent-items.json";
  if (slug === "conners-teacher") return "conners-teacher-items.json";
  return null;
}

export function hasConnersLicensedFile(slug: string): boolean {
  const name = connersLicensedFileName(slug);
  if (!name) return false;
  try {
    return existsSync(path.join(process.env.LICENSED_TESTS_DIR || path.join(process.cwd(), "licensed-tests"), "conners-items", name));
  } catch {
    return false;
  }
}

/** خواندن متن گویه‌ها و دستورالعمل یک فرم کانرز از فایل دارای مجوز روی سرور */
export function loadConnersItemTexts(slug: string): { instructions?: string; items: Record<string, string> } | null {
  const name = connersLicensedFileName(slug);
  if (!name) return null;
  try {
    const raw = readFileSync(
      path.join(process.env.LICENSED_TESTS_DIR || path.join(process.cwd(), "licensed-tests"), "conners-items", name),
      "utf8",
    );
    const parsed = JSON.parse(raw) as { instructions?: unknown; items?: unknown };
    if (!parsed || typeof parsed !== "object" || !parsed.items || typeof parsed.items !== "object" || Array.isArray(parsed.items)) return null;
    const items: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed.items as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) items[k] = v.trim();
    }
    if (!Object.keys(items).length) return null;
    return {
      instructions: typeof parsed.instructions === "string" && parsed.instructions.trim() ? parsed.instructions.trim() : undefined,
      items,
    };
  } catch {
    return null;
  }
}

/** ذخیره متن گویه‌های یک فرم کانرز روی سرور (فقط از پنل مدیریت؛ متن‌ها توسط مالک وارد می‌شوند) */
export function saveConnersItemTexts(
  slug: string,
  input: { instructions?: string; items: Record<string, string> },
  maxItems: number,
): { filled: number } {
  const name = connersLicensedFileName(slug);
  if (!name) throw new Error("unsupported slug");
  const items: Record<string, string> = {};
  for (let i = 1; i <= maxItems; i++) {
    const v = input.items[`q${i}`];
    if (typeof v === "string" && v.trim()) items[`q${i}`] = v.trim().slice(0, 1000);
  }
  const targetPath = path.join(process.env.LICENSED_TESTS_DIR || path.join(process.cwd(), "licensed-tests"), "conners-items", name);
  mkdirSync(path.dirname(targetPath), { recursive: true });
  const payload = {
    instructions: input.instructions?.trim() ? input.instructions.trim().slice(0, 3000) : undefined,
    items,
  };
  writeFileSync(targetPath, JSON.stringify(payload, null, 2) + "\n", "utf8");
  return { filled: Object.keys(items).length };
}

export async function loadConnersRunnerSession(args: {
  sessionId?: string;
  tokenHash?: string | null;
  userId?: string | null;
  userRole?: string | null;
}): Promise<ConnersRunnerLoad | null> {
  const session = args.tokenHash
    ? await db.connersSession.findFirst({
        where: { tokenHash: args.tokenHash },
        include: { subject: true, draft: true, result: { select: { id: true } } },
      })
    : args.sessionId
      ? await db.connersSession.findUnique({
          where: { id: args.sessionId },
          include: { subject: true, draft: true, result: { select: { id: true } } },
        })
      : null;
  if (!session) return null;
  if (session.expiresAt && session.expiresAt.getTime() <= Date.now() && session.status !== "COMPLETED") return null;
  const uid = args.userId ?? null;
  const isAdmin = args.userRole === "ADMIN";
  const linked =
    isAdmin ||
    (uid !== null &&
      (session.respondentUserId === uid || session.createdById === uid || session.subject.patientUserId === uid));
  if (args.tokenHash) {
    // دسترسی با توکن: خود توکن مجوز پاسخ‌دهی است؛ مشاهده نتیجه فقط برای افراد لینک‌شده
  } else if (!linked) {
    return null;
  }

  const test = getTest(session.testSlug);
  if (!test) return null;
  const svTexts = loadConnersItemTexts(session.testSlug);
  const draftAnswers = parseJsonRecord(session.draft?.answersJson);
  const answers: Record<string, number> = {};
  for (const [k, v] of Object.entries(draftAnswers)) if (typeof v === "number") answers[k] = v;
  const demoRaw = parseJsonRecord(session.draft?.demographicsJson);
  const demographics: Record<string, string> = {};
  for (const [k, v] of Object.entries(demoRaw)) if (typeof v === "string") demographics[k] = v;

  return {
    session: {
      id: session.id,
      testSlug: session.testSlug,
      respondentType: session.respondentType,
      status: session.status,
      subjectDisplayName: session.subject.displayName,
      subjectBirthDate: session.subject.birthDate.toISOString().slice(0, 10),
      subjectSex: session.subject.sex,
      grade: session.subject.grade,
      respondentName: session.respondentName,
      expiresAt: session.expiresAt ? session.expiresAt.toISOString() : null,
    },
    test: {
      slug: test.slug,
      title: test.title,
      instructions: svTexts?.instructions ?? test.instructions,
      estimatedMinutes: test.estimatedMinutes,
      questions: test.questions.map((q) => ({
        id: q.id,
        text: svTexts?.items[q.id] ?? q.text,
        options: q.options?.map((o) => ({ label: o.label, value: o.value })),
      })),
      options: test.options.map((o) => ({ label: o.label, value: o.value })),
    },
    draft: session.draft ? { answers, demographics, currentIndex: session.draft.currentIndex } : null,
    completedResultId: session.result?.id ?? null,
    canViewResult: linked,
  };
}
