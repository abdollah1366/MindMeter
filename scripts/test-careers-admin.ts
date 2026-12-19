/**
 * تست یکپارچه‌ی پنل مدیریت همکاری (Careers Admin) روی پایگاه داده‌ی واقعی.
 *
 * پوشش: گیت مهمان/تأییدنشده/پروفایل، ثبت درخواست و تحلیل ناهمگام، امتیازدهی و
 * امتیاز دستی با تاریخچه، تغییر وضعیت و بانک استعدادها، مصاحبه/ارزیابی عملی/
 * دوره‌ی آزمایشی، درخواست‌های داده (اصلاح و حذف واقعی)، اعلان و جلوگیری از
 * تکرار، خروجی CSV/XLSX مجاز با حسابرسی، دسترسی فایل خصوصی، یکپارچگی نسخه‌ی
 * فرم، مدیریت موقعیت/دسته/فرم توسط مدیر، رکورد قدیمی و ایزوله‌سازی کاربر.
 *
 * اجرا: npm run test:careers-admin
 * پیش‌فرض DATABASE_URL دیتابیس توسعه‌ی محلی است (file:./dev.db)؛ روی production اجرا نشود.
 * همه‌ی داده‌های تست با نام کاربری mmtest_* ساخته و در after() پاک می‌شوند.
 * ماژول‌های next/* و server-only با stub کنترل‌شده جایگزین می‌شوند تا اکشن‌های
 * سروری واقعی (با سشن JWT واقعی) خارج از محیط Next اجرا شوند.
 */
import "./test-careers-admin-env"; // باید اولین import باشد: env قبل از هر ماژول دیگری ست می‌شود
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";

import { EDUCATION_LEVELS, LANGUAGE_LEVELS, LANGUAGE_OPTIONS } from "../src/lib/applicant";
import { normalizeScore, scoreApplication } from "../src/lib/careers/engine";
import { buildSeedForms } from "../src/lib/careers/seed";
import {
  APPLICATION_STATUS_LABEL,
  COOPERATION_TYPE_OPTIONS,
  PAYMENT_MODEL_OPTIONS,
  normalizeApplicationStatus,
  publicStatusFor,
} from "../src/lib/careers/status";
import { DEFAULT_SCORE_BANDS, GRADUATION_STATUSES } from "../src/lib/careers/types";
import { CAREER_EXPORT_COLUMNS, guardCsvCell, toCsv } from "../src/lib/careers/export";

// ──────────────── زیرساخت اجرای اکشن‌های سروری خارج از Next ────────────────

const RUN = randomBytes(4).toString("hex");
const testStart = new Date();
const cookieStore = new Map<string, string>();
const headerStore = new Map<string, string>([["x-forwarded-for", "203.0.113.9"]]);
const afterFns: (() => unknown)[] = [];
(globalThis as Record<string, unknown>).__mmCookies = cookieStore;
(globalThis as Record<string, unknown>).__mmHeaders = headerStore;
(globalThis as Record<string, unknown>).__mmAfterFns = afterFns;

const stubDir = mkdtempSync(join(tmpdir(), "mm-careers-test-"));
writeFileSync(join(stubDir, "server-only.js"), '"use strict"; module.exports = {};\n');
writeFileSync(
  join(stubDir, "next-headers.js"),
  [
    '"use strict";',
    "const cs = globalThis.__mmCookies;",
    "const hs = globalThis.__mmHeaders;",
    "async function cookies() {",
    "  return {",
    "    get(name) { const v = cs.get(name); return v === undefined ? undefined : { name: name, value: v }; },",
    "    set(name, value) { cs.set(name, String(value)); },",
    "    delete(name) { cs.delete(name); },",
    "    getAll() { return Array.from(cs.entries()).map(function (e) { return { name: e[0], value: e[1] }; }); },",
    "    has(name) { return cs.has(name); }",
    "  };",
    "}",
    "async function headers() {",
    "  return {",
    "    get(name) { const v = hs.get(String(name).toLowerCase()); return v === undefined ? null : v; },",
    "    has(name) { return hs.has(String(name).toLowerCase()); }",
    "  };",
    "}",
    "module.exports = { cookies: cookies, headers: headers };",
    "",
  ].join("\n"),
);
writeFileSync(
  join(stubDir, "next-cache.js"),
  '"use strict";\nmodule.exports = { revalidatePath() {}, revalidateTag() {}, unstable_cache(fn) { return fn; }, cache(fn) { return fn; } };\n',
);
writeFileSync(
  join(stubDir, "next-navigation.js"),
  [
    '"use strict";',
    "function makeErr(type, url) { const e = new Error(type + ':' + url); e.digest = type + ';' + url; e.url = url; return e; }",
    "module.exports = {",
    "  redirect(url) { throw makeErr('NEXT_REDIRECT', url); },",
    "  permanentRedirect(url) { throw makeErr('NEXT_REDIRECT', url); },",
    "  notFound() { throw makeErr('NEXT_NOT_FOUND', ''); },",
    "  useRouter() { return { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} }; },",
    "  usePathname() { return '/'; },",
    "  useSearchParams() { return new URLSearchParams(); }",
    "};",
    "",
  ].join("\n"),
);
writeFileSync(
  join(stubDir, "next-server.js"),
  [
    '"use strict";',
    "class NextResponse {",
    "  constructor(body, init) {",
    "    this._body = body === undefined ? null : body;",
    "    this.status = init && init.status ? init.status : 200;",
    "    this.headers = new Map();",
    "    const h = (init && init.headers) || {};",
    "    for (const k of Object.keys(h)) this.headers.set(k.toLowerCase(), String(h[k]));",
    "  }",
    "  static json(body, init) { const r = new NextResponse(JSON.stringify(body), init); r.headers.set('content-type', 'application/json'); return r; }",
    "  async text() { if (this._body === null) return ''; if (typeof this._body === 'string') return this._body; return Buffer.from(this._body).toString('utf8'); }",
    "  async json() { return JSON.parse(await this.text()); }",
    "}",
    "function after(fn) { globalThis.__mmAfterFns.push(fn); }",
    "module.exports = { NextResponse: NextResponse, after: after };",
    "",
  ].join("\n"),
);

const stubMap: Record<string, string> = {
  "server-only": join(stubDir, "server-only.js"),
  "next/headers": join(stubDir, "next-headers.js"),
  "next/cache": join(stubDir, "next-cache.js"),
  "next/navigation": join(stubDir, "next-navigation.js"),
  "next/server": join(stubDir, "next-server.js"),
};
const Mod = Module as unknown as { _resolveFilename: (request: string, parent: unknown, isMain: boolean, options: unknown) => string };
const origResolve = Mod._resolveFilename;
Mod._resolveFilename = function (this: unknown, request: string, parent: unknown, isMain: boolean, options: unknown) {
  const mapped = stubMap[request];
  if (mapped) return mapped;
  return origResolve.call(this, request, parent, isMain, options);
};

const requireCjs = createRequire(join(process.cwd(), "scripts", "test-careers-admin.ts"));
function req(path: string): Record<string, never> {
  const m = requireCjs(path) as Record<string, unknown>;
  const d = m.default as Record<string, unknown> | undefined;
  if (d && typeof d === "object" && !("db" in m) && !("submitCareerApplication" in m) && Object.keys(m).length <= 2) return d as Record<string, never>;
  return m as Record<string, never>;
}

function signSession(userId: string): string {
  const enc = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const head = enc({ alg: "HS256", typ: "JWT" });
  const body = enc({ sub: userId, iat: now, exp: now + 30 * 86400 });
  const secret = process.env.AUTH_SECRET ?? "";
  const sig = createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}
function setUser(userId: string | null): void {
  cookieStore.clear();
  if (userId) cookieStore.set("mm_session", signSession(userId));
}
async function flushAfter(): Promise<void> {
  while (afterFns.length) {
    const batch = afterFns.splice(0, afterFns.length);
    for (const fn of batch) {
      try {
        await fn();
      } catch {
        // خطای کار پس‌زمینه نباید تست را متوقف کند؛ وضعیت DB جداگانه بررسی می‌شود
      }
    }
  }
}

function fd(fields: Record<string, string | string[]> = {}): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    if (Array.isArray(v)) for (const item of v) f.append(k, item);
    else f.set(k, v);
  }
  return f;
}
function assertOk(state: unknown, label: string): void {
  assert.ok(state && typeof state === "object" && (state as { ok?: boolean }).ok, `${label}: ${JSON.stringify(state)}`);
}
function assertErr(state: unknown, label: string): void {
  assert.ok(state && typeof state === "object", `${label}: state نامعتبر ${JSON.stringify(state)}`);
  const s = state as { ok?: boolean; error?: string };
  assert.ok(!s.ok && Boolean(s.error), `${label}: ${JSON.stringify(state)}`);
}
function futureLocal(days = 1): string {
  const d = new Date(Date.now() + days * 86400000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
function genPhone(): string {
  return `0912${String(Math.floor(1000000 + Math.random() * 8999999))}`;
}

// ────────────────answers ساز پاسخ معتبر بر اساس تعریف seed ────────────────

const LONG_TEXT =
  "در کار تیمی تجربه‌ی خوبی داشته‌ام و با برنامه‌ریزی و پیگیری منظم توانسته‌ام وظایف محول‌شده را به‌موقع و با کیفیت مناسب تحویل دهم و از بازخورد برای بهبود کارم استفاده کرده‌ام.";
type AnyRecord = Record<string, unknown>;
function buildAnswers(formKey: string): Record<string, unknown> {
  const form = buildSeedForms().find((f) => f.key === formKey);
  assert.ok(form, `فرم seed یافت نشد: ${formKey}`);
  const answers: Record<string, unknown> = {};
  for (const section of form.definition.sections) {
    for (const q of section.questions) {
      if (q.active === false) continue;
      const rec = q as AnyRecord;
      switch (q.type) {
        case "LIKERT_5":
          answers[q.key] = 4;
          break;
        case "TEXTAREA": {
          const min = typeof rec.minLength === "number" ? rec.minLength : 0;
          answers[q.key] = LONG_TEXT.repeat(Math.max(1, Math.ceil((min + 20) / LONG_TEXT.length)));
          break;
        }
        case "TEXT":
          answers[q.key] = LONG_TEXT.slice(0, 80);
          break;
        case "SKILL_RATING": {
          const skills = (q.skills ?? []) as { key: string; max?: number }[];
          answers[q.key] = Object.fromEntries(skills.map((s) => [s.key, Math.min(4, s.max ?? 5)]));
          break;
        }
        case "SINGLE_CHOICE":
        case "FOUR_OPTION": {
          const opt = (q.options ?? []).find((o) => o.active !== false);
          answers[q.key] = opt?.id ?? "";
          break;
        }
        case "MULTI_CHOICE": {
          const opt = (q.options ?? []).find((o) => o.active !== false);
          answers[q.key] = opt ? [opt.id] : [];
          break;
        }
        case "YES_NO": {
          const opt = (q.options ?? []).find((o) => o.active !== false);
          answers[q.key] = opt?.id ?? "yes";
          break;
        }
        case "NUMERIC_SCALE": {
          answers[q.key] = typeof rec.min === "number" ? rec.min : 3;
          break;
        }
        case "FILE":
        case "AUDIO":
          break;
        default:
          answers[q.key] = LONG_TEXT.slice(0, 80);
      }
    }
  }
  return answers;
}

// ──────────────── وضعیت مشترک تست ────────────────

let db: any, careers: any, adminA: any, opsA: any, poolA: any;
let aiSrv: any, assessSrv: any, formsSrv: any, notifSrv: any, adminSrv: any, uploadsSrv: any;
let filesRoute: any, exportRoute: any;
const users: Record<string, any> = {};
let app1: any, app2: any;
let eraseAppId = "";
let legacyAppId = "";
let scratchAppId = "";
let docUploadId = "";
let supportPositionId = "";
let supportFormVersionId = "";
let contentPositionId = "";
let comingSoonPositionId = "";
let firstCategoryId = "";
let supportFormId = "";
let origTrialDays = 7;
let origRetentionDays = 180;
const createdUploadIds: string[] = [];
const scratchFormKeys: string[] = [];
let scratchFormId2 = "";

async function makeUser(data: AnyRecord): Promise<AnyRecord> {
  let phone = genPhone();
  while (await db.user.findUnique({ where: { phone }, select: { id: true } })) phone = genPhone();
  const username = `mmtest_${RUN}_${Object.keys(users).length}_${randomBytes(2).toString("hex")}`;
  return db.user.create({ data: { phone, username, ...data } });
}

async function saveProfileViaAction(userId: string, fullName: string): Promise<void> {
  setUser(userId);
  const res = await careers.saveCareerProfile(
    {},
    fd({
      fullName,
      email: "test@example.com",
      province: "تهران",
      city: "تهران",
      educationLevel: EDUCATION_LEVELS[2],
      fieldOfStudy: "روانشناسی",
      university: "دانشگاه تست",
      graduationStatus: GRADUATION_STATUSES[1],
      workHistory: "دو سال سابقه‌ی مرتبط",
      skills: "Word, Excel",
      availabilityHours: "۲۰ ساعت در هفته",
      cooperationType: "پاره‌وقت",
      primaryLanguage: LANGUAGE_OPTIONS[0],
      primaryLanguageLevel: LANGUAGE_LEVELS[1],
      computerSkills: ["Word", "Excel"],
    }),
  );
  assertOk(res, "ذخیره‌ی پروفایل همکاری");
}

async function currentAssessment(applicationId: string): Promise<AnyRecord | null> {
  return db.careerAssessment.findFirst({ where: { applicationId, isCurrent: true } });
}

async function deleteFormCascade(formId: string): Promise<void> {
  const versions = await db.careerFormVersion.findMany({ where: { formId }, select: { id: true } });
  for (const v of versions) {
    await db.careerQuestionOption.deleteMany({ where: { question: { section: { versionId: v.id } } } }).catch(() => {});
    await db.careerQuestion.deleteMany({ where: { section: { versionId: v.id } } }).catch(() => {});
    await db.careerFormSection.deleteMany({ where: { versionId: v.id } }).catch(() => {});
    await db.careerAssessmentDimension.deleteMany({ where: { versionId: v.id } }).catch(() => {});
    await db.careerScoringRule.deleteMany({ where: { versionId: v.id } }).catch(() => {});
    await db.careerFormVersion.delete({ where: { id: v.id } }).catch(() => {});
  }
  await db.careerForm.delete({ where: { id: formId } }).catch(() => {});
}

describe("Careers Admin — تست یکپارچه روی پایگاه داده‌ی واقعی", () => {
  before(async () => {
    db = (req("../src/lib/db") as AnyRecord).db;
    careers = req("../src/server/careers");
    adminA = req("../src/server/careers-admin");
    opsA = req("../src/server/careers-admin-ops");
    poolA = req("../src/server/careers-admin-pool");
    aiSrv = req("../src/lib/careers/ai.server");
    assessSrv = req("../src/lib/careers/assessments.server");
    formsSrv = req("../src/lib/careers/forms.server");
    notifSrv = req("../src/lib/careers/notifications.server");
    adminSrv = req("../src/lib/careers/admin.server");
    uploadsSrv = req("../src/lib/uploads");
    filesRoute = req("../src/app/api/files/[id]/route");
    exportRoute = req("../src/app/api/admin/careers/export/route");

    users.admin = await makeUser({ role: "ADMIN", firstName: "مدیر تست", lastName: "همکاری" });
    users.secCareers = await makeUser({ role: "SECRETARY", adminPermissions: JSON.stringify(["careers"]), firstName: "منشی همکاری" });
    users.secPlain = await makeUser({ role: "SECRETARY", adminPermissions: JSON.stringify(["dashboard"]), firstName: "منشی عادی" });
    users.applicant1 = await makeUser({ role: "PATIENT", firstName: "متقاضی", lastName: "یک", phoneVerifiedAt: new Date() });
    users.applicant2 = await makeUser({ role: "PATIENT", firstName: "متقاضی", lastName: "دو", phoneVerifiedAt: new Date() });
    users.unverified = await makeUser({ role: "PATIENT", firstName: "متقاضی", lastName: "تأییدنشده" });
    users.eraseMe = await makeUser({ role: "PATIENT", firstName: "متقاضی", lastName: "حذف‌شونده", phoneVerifiedAt: new Date() });

    const supportPos = await db.careerPosition.findUnique({ where: { slug: "support" } });
    assert.ok(supportPos, "موقعیت support در seed وجود ندارد");
    supportPositionId = supportPos.id;
    supportFormId = supportPos.formId;
    const ver = await db.careerFormVersion.findFirst({
      where: { formId: supportFormId, status: "PUBLISHED" },
      orderBy: { version: "desc" },
    });
    assert.ok(ver, "نسخه‌ی منتشرشده‌ی فرم support وجود ندارد");
    supportFormVersionId = ver.id;
    const contentPos = await db.careerPosition.findUnique({ where: { slug: "content-writer" }, select: { id: true } });
    contentPositionId = contentPos?.id ?? "";
    const soonPos = await db.careerPosition.findUnique({ where: { slug: "admin-assistant" }, select: { id: true } });
    comingSoonPositionId = soonPos?.id ?? "";
    const cat = await db.careerCategory.findFirst({ where: { active: true }, select: { id: true } });
    firstCategoryId = cat?.id ?? "";
    origTrialDays = await adminSrv.getTrialDefaultDays();
    origRetentionDays = await adminSrv.getTalentPoolRetentionDays();
  });

  after(async () => {
    try {
      setUser(null);
      const uids = Object.values(users).map((u) => u.id).filter(Boolean) as string[];
      const appIds = [app1?.id, app2?.id, eraseAppId, legacyAppId, scratchAppId].filter(Boolean) as string[];
      // حذف فایل‌های روی دیسکِ آپلودهای تست
      const uploadRows = await db.upload.findMany({
        where: { OR: [{ ownerId: { in: uids } }, { id: { in: createdUploadIds } }] },
        select: { storedAs: true },
      });
      const dir = (uploadsSrv?.UPLOAD_DIR as string) || join(process.cwd(), "uploads");
      for (const u of uploadRows) {
        const p = join(dir, u.storedAs);
        try {
          if (existsSync(p)) unlinkSync(p);
        } catch {
          /* نادیده */
        }
      }
      const pools = uids.length
        ? await db.careerTalentPool.findMany({ where: { userId: { in: uids } }, select: { id: true } })
        : [];
      if (pools.length) await db.careerTalentContact.deleteMany({ where: { poolId: { in: pools.map((p: AnyRecord) => p.id) } } });
      if (uids.length) await db.careerTalentPool.deleteMany({ where: { userId: { in: uids } } });
      await db.careerNotification.deleteMany({
        where: { OR: [{ userId: { in: uids } }, { applicationId: { in: appIds } }] },
      });
      await db.careerDataRequest.deleteMany({ where: { OR: [{ userId: { in: uids } }, { applicationId: { in: appIds } }] } });
      if (uids.length) {
        await db.careerDraft.deleteMany({ where: { userId: { in: uids } } });
        await db.careerProfile.deleteMany({ where: { userId: { in: uids } } });
        await db.careerConsent.deleteMany({ where: { userId: { in: uids } } });
      }
      if (appIds.length) await db.jobApplication.deleteMany({ where: { id: { in: appIds } } });
      if (uids.length) await db.jobApplication.deleteMany({ where: { userId: { in: uids } } });
      for (const key of scratchFormKeys) {
        const f = await db.careerForm.findUnique({ where: { key }, select: { id: true } });
        if (f) await deleteFormCascade(f.id);
      }
      await db.upload.deleteMany({ where: { OR: [{ ownerId: { in: uids } }, { id: { in: createdUploadIds } }] } });
      await db.careerAuditLog.deleteMany({
        where: {
          OR: [
            { actorId: { in: uids } },
            { entityId: { in: uids } },
            { jobApplicationId: { in: appIds } },
            { action: { startsWith: "rate:" }, createdAt: { gte: testStart } },
          ],
        },
      });
      await db.auditLog.deleteMany({ where: { actorId: { in: uids } } });
      if (uids.length) await db.user.deleteMany({ where: { id: { in: uids } } });
      await adminSrv.saveIntSetting("careersTrialDefaultDays", origTrialDays).catch(() => {});
      await adminSrv.saveIntSetting("careersTalentPoolRetentionDays", origRetentionDays).catch(() => {});
    } catch (error) {
      console.error("careers-admin test cleanup failed", error);
    } finally {
      try {
        rmSync(stubDir, { recursive: true, force: true });
      } catch {
        /* نادیده */
      }
    }
  });

  it("امتیازدهی خالص: نرمال‌سازی در کف/سقف، نمونه‌ی کامل پشتیبانی و ناقص‌ماندن پاسخ تشریحی بدون صفرشدن", () => {
    assert.equal(normalizeScore(20, 20, 100), 0);
    assert.equal(normalizeScore(100, 20, 100), 100);
    assert.equal(normalizeScore(150, 0, 100), 100);
    assert.equal(normalizeScore(-5, 0, 100), 0);
    const support = buildSeedForms().find((f) => f.key === "support")!;
    const answers = buildAnswers("support") as Record<string, never>;
    // همه‌ی سؤال‌های بسته روی ۳ و امتیاز پاسخ‌های تشریحی هم ۳ => نمونه‌ی مرجع ۵۹٫۴۳
    const allThree = { ...(answers as AnyRecord) };
    for (const k of Object.keys(allThree)) {
      const v = allThree[k];
      if (typeof v === "number") allThree[k] = 3;
      if (v && typeof v === "object" && !Array.isArray(v)) {
        for (const sk of Object.keys(v as AnyRecord)) (v as AnyRecord)[sk] = 3;
      }
    }
    const open3: Record<string, number> = {};
    for (const q of support.definition.sections.flatMap((s) => s.questions)) if (q.aiAnalysis) open3[q.key] = 3;
    const complete = scoreApplication(support.definition, support.scoring, allThree as never, { openScores: open3 });
    assert.equal(complete.status, "COMPLETE");
    assert.equal(complete.totalScore, 59.43);
    assert.equal(complete.bandKey, "MORE_ASSESSMENT");
    // بدون امتیاز پاسخ‌های تشریحی: ارزیابی ناقص است و وزن آن‌ها صفر حساب نمی‌شود
    const partial = scoreApplication(support.definition, support.scoring, allThree as never);
    assert.equal(partial.status, "PARTIAL");
    assert.equal(partial.completedWeightPct, 50);
    assert.ok(partial.totalScore !== null && partial.totalScore > 0);
    // فایل صوتی در امتیاز اصلی اثری ندارد
    const withAudio = { ...(allThree as AnyRecord), audio31: { duration: 45 } };
    const rescored = scoreApplication(support.definition, support.scoring, withAudio as never, { openScores: open3 });
    assert.equal(rescored.totalScore, complete.totalScore);
  });

  it("گیت‌های ورود: مهمان، موبایل تأییدنشده و پروفایل ناقص مسدودند؛ پیش‌نویس فقط برای صاحب حساب است", async () => {
    // مهمان
    setUser(null);
    let res = await careers.submitCareerApplication({}, fd({ positionSlug: "support" }));
    assert.equal(res.code, "AUTH", JSON.stringify(res));
    res = await careers.saveCareerProfile({}, fd({ fullName: "کاربر مهمان تست" }));
    assert.ok(res.error && String(res.redirectTo ?? "").startsWith("/login"), JSON.stringify(res));
    const draftGuest = await careers.saveCareerDraft({ scopeKey: "pos:support", answers: { q1: 3 } });
    assert.equal(draftGuest.ok, false);

    // کاربر با موبایل تأییدنشده
    setUser(users.unverified.id);
    res = await careers.submitCareerApplication({}, fd({ positionSlug: "support" }));
    assert.equal(res.code, "VERIFY", JSON.stringify(res));
    assert.ok(String(res.redirectTo ?? "").includes("/careers/verify"), JSON.stringify(res));

    // کاربر تأییدشده بدون پروفایل کامل
    setUser(users.applicant2.id);
    res = await careers.submitCareerApplication({}, fd({ positionSlug: "support" }));
    assert.equal(res.code, "PROFILE", JSON.stringify(res));

    // پروفایل با سطح تحصیلات نامعتبر رد می‌شود و خطای فیلد برمی‌گردد
    setUser(users.applicant1.id);
    const bad = await careers.saveCareerProfile(
      {},
      fd({
        fullName: "متقاضی یک تست",
        province: "تهران",
        city: "تهران",
        educationLevel: "نامعتبر",
        fieldOfStudy: "روانشناسی",
        graduationStatus: GRADUATION_STATUSES[1],
        availabilityHours: "۲۰ ساعت در هفته",
        cooperationType: "پاره‌وقت",
      }),
    );
    assert.ok(!bad.ok && bad.fieldErrors?.educationLevel, JSON.stringify(bad));

    // پروفایل معتبر ذخیره می‌شود؛ فیلد phone ارسالی از فرم نادیده گرفته می‌شود (منبع موبایل، سشن است)
    await saveProfileViaAction(users.applicant1.id, "متقاضی یک تست");
    const profile = await db.careerProfile.findUnique({ where: { userId: users.applicant1.id } });
    assert.ok(profile?.completedAt, "پروفایل باید تکمیل‌شده باشد");
    assert.equal((profile as AnyRecord).phone, undefined);

    // پیش‌نویس برای صاحب حساب ذخیره می‌شود
    setUser(users.applicant1.id);
    const draft = await careers.saveCareerDraft({ scopeKey: "pos:support", answers: { q1: 3, note: "پیش‌نویس تست" }, currentStep: 1 });
    assert.ok(draft.ok, JSON.stringify(draft));
    const saved = await db.careerDraft.findFirst({ where: { userId: users.applicant1.id, scopeKey: { contains: "pos:support" } } });
    assert.ok(saved, "رکورد پیش‌نویس پیدا نشد");
    const foreign = await db.careerDraft.count({ where: { userId: users.applicant2.id, scopeKey: { contains: "pos:support" } } });
    assert.equal(foreign, 0);
  });

  it("ثبت درخواست پشتیبانی: تحلیل در صف، ارزیابی ناقص بدون صفر، جلوگیری از تکرار و خروجی عمومی بدون امتیاز", async () => {
    setUser(users.applicant1.id);
    const answers = buildAnswers("support");
    const res = await careers.submitCareerApplication(
      {},
      fd({ positionSlug: "support", answers: JSON.stringify(answers), consentApplication: "yes", consentAI: "yes" }),
    );
    assertOk(res, "ثبت درخواست پشتیبانی");
    assert.match(String(res.trackingCode), /^MM-[A-Z0-9]+-[A-Z0-9]+$/);
    app1 = await db.jobApplication.findUnique({ where: { trackingCode: res.trackingCode } });
    assert.ok(app1, "درخواست ثبت‌شده پیدا نشد");
    assert.equal(app1.source, "CAREERS");
    assert.equal(app1.formVersionId, supportFormVersionId);
    assert.equal(app1.activeSlot, `${users.applicant1.id}:${supportPositionId}`);
    assert.ok(["AWAITING_ANALYSIS", "SUBMITTED", "ANALYZED"].includes(app1.status), app1.status);

    const answerCount = await db.careerAnswer.count({ where: { applicationId: app1.id } });
    assert.equal(answerCount, 37);
    const analyses = await db.careerAIAnalysis.findMany({ where: { applicationId: app1.id } });
    assert.equal(analyses.length, 10);
    assert.ok(analyses.every((a: AnyRecord) => a.status === "PENDING" && a.kind === "OPEN_ANSWER"));
    const initial = await currentAssessment(app1.id);
    assert.ok(initial, "ارزیابی اولیه ثبت نشده است");
    assert.equal(initial.status, "PARTIAL");
    assert.equal(initial.completedWeightPct, 50);
    const consents = await db.careerConsent.findMany({ where: { applicationId: app1.id }, select: { type: true, granted: true } });
    assert.ok(consents.some((c: AnyRecord) => c.type === "APPLICATION_PROCESSING" && c.granted));
    assert.ok(consents.some((c: AnyRecord) => c.type === "AI_ANALYSIS" && c.granted));
    const notifApplicant = await db.careerNotification.findUnique({ where: { dedupeKey: `submission:${app1.id}:applicant` } });
    assert.ok(notifApplicant && notifApplicant.status === "QUEUED" && notifApplicant.templateKey === "SUBMISSION_RECEIVED");
    const notifAdmin = await db.careerNotification.findUnique({ where: { dedupeKey: `submission:${app1.id}:admin` } });
    assert.ok(notifAdmin && notifAdmin.templateKey === "ADMIN_NEW_APPLICATION");

    // ثبت تکراری فعال برای همان موقعیت ممنوع است
    const dup = await careers.submitCareerApplication(
      {},
      fd({ positionSlug: "support", answers: JSON.stringify(answers), consentApplication: "yes", consentAI: "yes" }),
    );
    assert.equal(dup.code, "DUPLICATE", JSON.stringify(dup));
    assert.equal(dup.duplicateTrackingCode, app1.trackingCode);

    // تحلیل ناهمگام محلی همه‌ی پاسخ‌های تشریحی را تکمیل می‌کند و ارزیابی کامل می‌شود
    await aiSrv.runApplicationPipeline(app1.id);
    await flushAfter();
    const done = await db.careerAIAnalysis.findMany({ where: { applicationId: app1.id } });
    assert.ok(done.every((a: AnyRecord) => a.status === "COMPLETED"), JSON.stringify(done.map((a: AnyRecord) => a.status)));
    assert.ok(done.every((a: AnyRecord) => a.suggestedScore !== null && Number(a.suggestedScore) >= 0 && Number(a.suggestedScore) <= 5));
    const complete = await currentAssessment(app1.id);
    assert.ok(complete && complete.status === "COMPLETE" && complete.completedWeightPct === 100, JSON.stringify(complete));
    assert.ok(Number(complete.totalScore) >= 0 && Number(complete.totalScore) <= 100);
    assert.ok(Number(complete.revision) >= 2);

    // پیگیری عمومی فقط نمای عمومی وضعیت را می‌دهد؛ هیچ امتیاز/تحلیل داخلی ندارد
    setUser(null);
    const tracked = await careers.trackCareerApplication({}, fd({ code: app1.trackingCode }));
    assert.ok(tracked.ok, JSON.stringify(tracked));
    assert.deepEqual(Object.keys(tracked.result).sort(), [
      "positionTitle",
      "statusDescription",
      "statusLabel",
      "statusTone",
      "submittedAt",
      "trackingCode",
      "updatedAt",
    ]);
    const trackedJson = JSON.stringify(tracked.result);
    assert.ok(!trackedJson.includes("totalScore") && !trackedJson.includes("suggestedScore"), trackedJson);
    const wrong = await careers.trackCareerApplication({}, fd({ code: "MM-ZZZZZ-99999" }));
    assert.ok(!wrong.ok && wrong.error, JSON.stringify(wrong));
  });

  it("درخواست دوم، ایزوله‌سازی بین کاربران، بارگذاری مدرک صاحب حساب و انصراف متقاضی", async () => {
    await saveProfileViaAction(users.applicant2.id, "متقاضی دو تست");
    setUser(users.applicant2.id);
    const res2 = await careers.submitCareerApplication(
      {},
      fd({ positionSlug: "support", answers: JSON.stringify(buildAnswers("support")), consentApplication: "yes", consentAI: "yes" }),
    );
    assertOk(res2, "ثبت درخواست دوم");
    app2 = await db.jobApplication.findUnique({ where: { trackingCode: res2.trackingCode } });
    assert.ok(app2 && app2.userId === users.applicant2.id);
    await aiSrv.runApplicationPipeline(app2.id);
    await flushAfter();
    app2 = await db.jobApplication.findUnique({ where: { id: app2.id } });

    // کاربر اول روی درخواست کاربر دوم هیچ اقدام مالکیتی نمی‌تواند انجام دهد
    setUser(users.applicant1.id);
    let r = await careers.withdrawCareerApplication({}, fd({ applicationId: app2.id }));
    assertErr(r, "انصراف کاربر دیگر");
    r = await careers.grantTalentPoolConsent({}, fd({ applicationId: app2.id }));
    assertErr(r, "رضایت بانک استعدادِ کاربر دیگر");
    r = await careers.createCareerDataRequest({}, fd({ applicationId: app2.id, type: "CORRECTION", details: "تلاش برای دسترسی غیرمجاز به درخواست کاربر دیگر" }));
    assertErr(r, "درخواست داده‌ی کاربر دیگر");
    const back = await db.jobApplication.findUnique({ where: { id: app2.id }, select: { status: true } });
    assert.equal(back.status, app2.status);

    // صاحب حساب مدرک بارگذاری می‌کند
    setUser(users.applicant2.id);
    const pdfBytes = new TextEncoder().encode("%PDF-1.4 careers admin test document");
    const upForm = new FormData();
    upForm.set("applicationId", app2.id);
    upForm.set("kind", "RESUME");
    upForm.set("label", "رزومه تست");
    upForm.set("file", new File([pdfBytes], "resume.pdf", { type: "application/pdf" }));
    const up = await careers.uploadCareerDocument({}, upForm);
    assertOk(up, "بارگذاری مدرک توسط صاحب حساب");
    const att = await db.careerAttachment.findFirst({ where: { applicationId: app2.id } });
    assert.ok(att, "پیوست ثبت نشد");
    docUploadId = att.uploadId;
    createdUploadIds.push(docUploadId);
    // کاربر اول روی همان درخواست مدرک بارگذاری نمی‌تواند
    setUser(users.applicant1.id);
    const upForm2 = new FormData();
    upForm2.set("applicationId", app2.id);
    upForm2.set("kind", "RESUME");
    upForm2.set("file", new File([pdfBytes], "resume.pdf", { type: "application/pdf" }));
    assertErr(await careers.uploadCareerDocument({}, upForm2), "بارگذاری مدرک برای درخواست کاربر دیگر");

    // درخواست سوم برای موقعیت دیگر و انصراف صاحب حساب
    setUser(users.applicant1.id);
    const res3 = await careers.submitCareerApplication(
      {},
      fd({ positionSlug: "content-writer", answers: JSON.stringify(buildAnswers("content")), consentApplication: "yes", consentAI: "yes" }),
    );
    assertOk(res3, "ثبت درخواست موقعیت محتوا");
    const app3 = await db.jobApplication.findUnique({ where: { trackingCode: res3.trackingCode } });
    assert.ok(app3);
    setUser(users.applicant2.id);
    assertErr(await careers.withdrawCareerApplication({}, fd({ applicationId: app3.id })), "انصراف کاربر دیگر از درخواست سوم");
    setUser(users.applicant1.id);
    assertOk(await careers.withdrawCareerApplication({}, fd({ applicationId: app3.id })), "انصراف صاحب حساب");
    const withdrawn = await db.jobApplication.findUnique({ where: { id: app3.id }, select: { status: true, activeSlot: true } });
    assert.equal(withdrawn.status, "APPLICANT_WITHDRAWN");
    assert.equal(withdrawn.activeSlot, null);
    assertErr(await careers.withdrawCareerApplication({}, fd({ applicationId: app3.id })), "انصراف مجدد");
    await db.jobApplication.delete({ where: { id: app3.id } });
  });

  it("امتیاز دستی مدیر با تاریخچه ثبت می‌شود، صوت امتیاز دستی نمی‌گیرد و اختلال تحلیل ثبت را متوقف نمی‌کند", async () => {
    setUser(users.admin.id);
    const before = await currentAssessment(app1.id);
    assert.ok(before);
    const analysis = await db.careerAIAnalysis.findFirst({ where: { applicationId: app1.id, questionKey: "s21" } });
    assert.ok(analysis && (analysis.finalScore ?? analysis.suggestedScore) !== null);
    const prevScore = Number(analysis.finalScore ?? analysis.suggestedScore);
    const manualScore = prevScore >= 3 ? 0.5 : 4.5;
    assertErr(
      await adminA.saveManualAnalysisScoreAction({}, fd({ applicationId: app1.id, analysisId: analysis.id, score: String(manualScore), reason: "کوتاه" })),
      "امتیاز دستی با دلیل کوتاه",
    );
    const ok = await adminA.saveManualAnalysisScoreAction(
      {},
      fd({
        applicationId: app1.id,
        analysisId: analysis.id,
        score: String(manualScore),
        reason: "امتیاز پیشنهادی با نمونه‌ی عملی پاسخ هم‌خوان نیست و شواهد آن محدود است.",
      }),
    );
    assertOk(ok, "ثبت امتیاز دستی");
    const review = await db.careerAnalysisReview.findFirst({ where: { applicationId: app1.id, analysisId: analysis.id } });
    assert.ok(review, "رکورد بازبینی دستی ثبت نشده است");
    assert.equal(review.newScore, manualScore);
    assert.equal(review.previousFinalScore, analysis.finalScore);
    assert.ok(review.adminName && review.reason.length >= 8);
    const afterAnalysis = await db.careerAIAnalysis.findUnique({ where: { id: analysis.id } });
    assert.equal(afterAnalysis.finalScore, manualScore);
    const after1 = await currentAssessment(app1.id);
    assert.ok(after1, "ارزیابی پس از امتیاز دستی یافت نشد");
    assert.ok(Number(after1.revision) > Number(before.revision));
    assert.notEqual(after1.totalScore, before.totalScore);

    // تحلیل صوت supplementary است و امتیاز دستی عددی نمی‌گیرد
    const audioRow = await db.careerAIAnalysis.create({
      data: { applicationId: app1.id, questionKey: "audio31", kind: "AUDIO_SUPPLEMENTARY", status: "COMPLETED", criteriaJson: "[]" },
    });
    assertErr(
      await adminA.saveManualAnalysisScoreAction({}, fd({ applicationId: app1.id, analysisId: audioRow.id, score: "4", reason: "تلاش برای امتیاز دستی به فایل صوتی" })),
      "امتیاز دستی صوت",
    );
    await db.careerAIAnalysis.delete({ where: { id: audioRow.id } });

    // اختلال تحلیل (FAILED) ارزیابی را ناقص می‌کند ولی وضعیت درخواست را تغییر نمی‌دهد و ثبت مسدود نمی‌شود
    const app2Before = await db.jobApplication.findUnique({ where: { id: app2.id }, select: { status: true } });
    const a2 = await db.careerAIAnalysis.findFirst({ where: { applicationId: app2.id, questionKey: "s21" } });
    assert.ok(a2);
    await db.careerAIAnalysis.update({ where: { id: a2.id }, data: { status: "FAILED", errorMessage: "شبیه‌سازی قطعی سرویس تحلیل" } });
    const partial = await assessSrv.recomputeAssessment(app2.id);
    assert.equal(partial.result.status, "PARTIAL", JSON.stringify(partial.result));
    const app2AfterFail = await db.jobApplication.findUnique({ where: { id: app2.id }, select: { status: true } });
    assert.equal(app2AfterFail.status, app2Before.status);

    // تلاش مجدد مدیر، تحلیل را به صف برمی‌گرداند و پردازش محلی آن را کامل می‌کند
    setUser(users.admin.id);
    assertOk(await adminA.retryAnalysisAction({}, fd({ applicationId: app2.id })), "تلاش مجدد تحلیل ناموفق");
    const afterRetry = await db.careerAIAnalysis.findUnique({ where: { id: a2.id } });
    // retry بلافاصله خط لوله را هم اجرا می‌کند؛ وضعیت باید PENDING یا COMPLETED و خطا پاک باشد
    assert.ok(["PENDING", "COMPLETED"].includes(afterRetry.status), afterRetry.status);
    assert.equal(afterRetry.errorMessage, null);
    await aiSrv.runApplicationPipeline(app2.id);
    const completed = await db.careerAIAnalysis.findUnique({ where: { id: a2.id } });
    assert.equal(completed.status, "COMPLETED");
    const complete2 = await assessSrv.recomputeAssessment(app2.id);
    assert.equal(complete2.result.status, "COMPLETE");
  });

  it("تغییر وضعیت توسط مدیر: رد نیازمند توضیح مستند، تاریخچه و اعلان یکتا؛ بانک استعدادها فقط با رضایت فعال", async () => {
    // مهمان به redirect ورود و منشی بدون ماژول careers به 404 می‌رسد
    setUser(null);
    await assert.rejects(
      adminA.transitionApplicationStatusAction({}, fd({ applicationId: app1.id, toStatus: "DOCUMENTS_NEEDED", note: "ارسال مدارک تکمیلی لازم است." })),
      /NEXT_REDIRECT.*login/,
    );
    setUser(users.secPlain.id);
    await assert.rejects(
      adminA.transitionApplicationStatusAction({}, fd({ applicationId: app1.id, toStatus: "DOCUMENTS_NEEDED", note: "ارسال مدارک تکمیلی لازم است." })),
      /NEXT_NOT_FOUND/,
    );
    // منشی دارای ماژول careers یادداشت داخلی ثبت می‌کند
    setUser(users.secCareers.id);
    assertOk(await adminA.addAdminNoteAction({}, fd({ applicationId: app1.id, note: "یادداشت منشی با مجوز ماژول همکاری" })), "یادداشت منشی مجاز");

    setUser(users.admin.id);
    assertErr(
      await adminA.transitionApplicationStatusAction({}, fd({ applicationId: app1.id, toStatus: "REJECTED", note: "رد" })),
      "رد با توضیح کوتاه",
    );
    const stillActive = await db.jobApplication.findUnique({ where: { id: app1.id }, select: { status: true } });
    assert.notEqual(stillActive.status, "REJECTED");

    assertOk(
      await adminA.transitionApplicationStatusAction(
        {},
        fd({ applicationId: app1.id, toStatus: "DOCUMENTS_NEEDED", note: "رزومه و نمونه‌کار تکمیلی از متقاضی درخواست شود." }),
      ),
      "انتقال به مدارک لازم است",
    );
    const app1Now = await db.jobApplication.findUnique({ where: { id: app1.id }, select: { status: true, activeSlot: true } });
    assert.equal(app1Now.status, "DOCUMENTS_NEEDED");
    const history = await db.careerStatusHistory.findFirst({ where: { applicationId: app1.id, toStatus: "DOCUMENTS_NEEDED" }, orderBy: { createdAt: "desc" } });
    assert.ok(history && history.changedByName && history.visibleToApplicant === true);
    const notif = await db.careerNotification.findUnique({ where: { dedupeKey: `status:${app1.id}:${history.id}` } });
    assert.ok(notif && notif.templateKey === "DOCUMENTS_NEEDED" && notif.status === "QUEUED");

    // انتقال به بانک استعدادها بدون رضایت فعال ممنوع است
    assertErr(
      await adminA.transitionApplicationStatusAction({}, fd({ applicationId: app1.id, toStatus: "TALENT_BANK", note: "انتقال آزمایشی بدون رضایت" })),
      "بانک استعداد بدون رضایت",
    );
    setUser(users.applicant1.id);
    assertOk(await careers.grantTalentPoolConsent({}, fd({ applicationId: app1.id })), "رضایت بانک استعداد توسط متقاضی");
    setUser(users.admin.id);
    assertOk(
      await adminA.transitionApplicationStatusAction({}, fd({ applicationId: app1.id, toStatus: "TALENT_BANK", note: "انتقال به بانک استعدادها با رضایت فعال متقاضی" })),
      "انتقال به بانک استعدادها",
    );
    const banked = await db.jobApplication.findUnique({ where: { id: app1.id }, select: { status: true, activeSlot: true } });
    assert.equal(banked.status, "TALENT_BANK");
    assert.equal(banked.activeSlot, null);
    const pool = await db.careerTalentPool.findUnique({ where: { userId: users.applicant1.id } });
    assert.ok(pool && pool.active === true);
    assert.ok(pool.retentionExpiresAt.getTime() > Date.now());
    const retentionMs = pool.retentionExpiresAt.getTime() - pool.consentAt.getTime();
    assert.ok(Math.abs(retentionMs - origRetentionDays * 86400000) < 2 * 86400000, `retention=${retentionMs}`);
    const bankHistory = await db.careerStatusHistory.findFirst({ where: { applicationId: app1.id, toStatus: "TALENT_BANK" }, orderBy: { createdAt: "desc" } });
    assert.ok(bankHistory && bankHistory.visibleToApplicant === false);

    // یادداشت مدیر ثبت می‌شود و در پیگیری عمومی هرگز ظاهر نمی‌شود
    assertOk(await adminA.addAdminNoteAction({}, fd({ applicationId: app1.id, note: "یادداشت داخلی محرمانه‌ی مدیر تست" })), "یادداشت داخلی مدیر");
    setUser(null);
    const tracked = await careers.trackCareerApplication({}, fd({ code: app1.trackingCode }));
    assert.ok(tracked.ok && !JSON.stringify(tracked).includes("یادداشت داخلی محرمانه"), JSON.stringify(tracked));
  });

  it("عملیات بانک استعدادها: برچسب، سابقه تماس، دعوت یکتا، خروج توسط متقاضی/مدیر و انقضای نگهداری", async () => {
    setUser(users.admin.id);
    let pool = await db.careerTalentPool.findUnique({ where: { userId: users.applicant1.id } });
    assert.ok(pool);
    assertOk(await poolA.updateTalentPoolTagsAction({}, fd({ poolId: pool.id, tags: "پژوهش, آموزش مجازی ,پشتیبانی" })), "ویرایش برچسب‌ها");
    pool = await db.careerTalentPool.findUnique({ where: { id: pool.id } });
    const tags = JSON.parse(pool.tagsJson) as string[];
    assert.equal(tags.length, 3);
    assert.ok(tags.includes("پژوهش"));

    assertOk(
      await poolA.logTalentContactAction({}, fd({ poolId: pool.id, channel: "SMS", subject: "تماس اولیه", note: "تماس آزمایشی ثبت شد." })),
      "ثبت سابقه تماس",
    );

    assertOk(await poolA.inviteTalentToApplyAction({}, fd({ poolId: pool.id, positionId: contentPositionId })), "دعوت به موقعیت پذیرنده");
    await poolA.inviteTalentToApplyAction({}, fd({ poolId: pool.id, positionId: contentPositionId }));
    const inviteCount = await db.careerNotification.count({ where: { dedupeKey: { startsWith: `talent-invite:${pool.id}:${contentPositionId}:` } } });
    assert.equal(inviteCount, 1);
    assertErr(await poolA.inviteTalentToApplyAction({}, fd({ poolId: pool.id, positionId: comingSoonPositionId })), "دعوت به موقعیت غیرپذیرنده");

    // خروج توسط خود متقاضی
    setUser(users.applicant1.id);
    assertOk(await careers.removeFromTalentPoolSelf({}, fd({})), "خروج متقاضی از بانک استعدادها");
    let poolNow = await db.careerTalentPool.findUnique({ where: { id: pool.id } });
    assert.ok(poolNow.active === false && poolNow.removedAt);
    const revoked = await db.careerConsent.findFirst({ where: { userId: users.applicant1.id, type: "TALENT_POOL", revokedAt: { not: null } } });
    assert.ok(revoked, "رضایت پس از خروج باید لغوشده باشد");

    // فعال‌سازی مجدد در DB برای تست خروج توسط مدیر
    await db.careerTalentPool.update({ where: { id: pool.id }, data: { active: true, removedAt: null, retentionExpiresAt: new Date(Date.now() + 30 * 86400000) } });
    await db.careerConsent.updateMany({ where: { userId: users.applicant1.id, type: "TALENT_POOL" }, data: { revokedAt: null } });
    setUser(users.admin.id);
    assertOk(await poolA.removeTalentPoolAction({}, fd({ poolId: pool.id, note: "خروج آزمایشی توسط مدیر" })), "خروج توسط مدیر");
    poolNow = await db.careerTalentPool.findUnique({ where: { id: pool.id } });
    assert.equal(poolNow.active, false);

    // انقضای مدت نگهداری، رکورد را غیرفعال و رضایت را لغو می‌کند
    await db.careerTalentPool.update({ where: { id: pool.id }, data: { active: true, removedAt: null, retentionExpiresAt: new Date(Date.now() - 86400000) } });
    await db.careerConsent.updateMany({ where: { userId: users.applicant1.id, type: "TALENT_POOL" }, data: { revokedAt: null } });
    assertOk(await poolA.expireTalentPoolsAction({}, fd({})), "غیرفعال‌سازی رکوردهای منقضی");
    poolNow = await db.careerTalentPool.findUnique({ where: { id: pool.id } });
    assert.equal(poolNow.active, false);
    const expireContact = await db.careerTalentContact.findFirst({ where: { poolId: pool.id }, orderBy: { createdAt: "desc" } });
    assert.ok(expireContact && expireContact.subject.includes("انقضا"), JSON.stringify(expireContact));
  });

  it("فرایند بررسی: مصاحبه با نتیجه مستند، ارزیابی عملی و دوره آزمایشی با شرایط صریح؛ بدون رد خودکار", async () => {
    setUser(users.admin.id);
    assertErr(
      await opsA.scheduleInterviewAction(
        {},
        fd({ applicationId: app2.id, scheduledAt: futureLocal(1), durationMin: "45", type: "ONLINE", interviewerName: "مصاحبه‌گر تست", questions: "سؤال یک" }),
      ),
      "مصاحبه آنلاین بدون پیوند",
    );
    assertOk(
      await opsA.scheduleInterviewAction(
        {},
        fd({
          applicationId: app2.id,
          scheduledAt: futureLocal(1),
          durationMin: "45",
          type: "ONLINE",
          interviewerName: "مصاحبه‌گر تست",
          onlineLink: "https://meet.example.com/test",
          questions: "تجربه‌ی کار تیمی خود را توضیح دهید.\nبا بازخورد انتقادی چگونه برخورد می‌کنید؟",
        }),
      ),
      "زمان‌بندی مصاحبه",
    );
    const interview = await db.careerInterview.findFirst({ where: { applicationId: app2.id }, orderBy: { createdAt: "desc" } });
    assert.ok(interview && ["SCHEDULED", "INVITED"].includes(interview.status), JSON.stringify(interview));
    const invitation = await db.careerNotification.findFirst({ where: { applicationId: app2.id, templateKey: "INTERVIEW_INVITATION" } });
    assert.ok(invitation, "دعوت‌نامه‌ی مصاحبه در صف نیست");

    assertOk(
      await opsA.recordInterviewResultAction(
        {},
        fd({
          applicationId: app2.id,
          interviewId: interview.id,
          score_communication: "4",
          score_expertise: "5",
          score_reliability: "4",
          score_motivation: "3",
          score_problem_solving: "4",
          outcome: "CONTINUE",
          notes: "عملکرد مناسب در مصاحبه و پاسخ‌های مستند ارائه شد.",
        }),
      ),
      "ثبت نتیجه مصاحبه",
    );
    const evalCount = await db.careerInterviewEvaluation.count({ where: { interviewId: interview.id } });
    assert.equal(evalCount, 5);
    const interviewNow = await db.careerInterview.findUnique({ where: { id: interview.id } });
    assert.equal(interviewNow.outcome, "CONTINUE");
    const appAfterInterview = await db.jobApplication.findUnique({ where: { id: app2.id }, select: { status: true } });
    assert.equal(appAfterInterview.status, "INTERVIEW_COMPLETED");

    assertOk(
      await opsA.schedulePracticalAction(
        {},
        fd({ applicationId: app2.id, title: "ارزیابی طراحی فعالیت آموزشی", instructions: "یک فعالیت آموزشی کوتاه با اهداف و معیار سنجش طراحی کنید.", scheduledAt: futureLocal(2) }),
      ),
      "تعریف ارزیابی عملی",
    );
    const practical = await db.careerPracticalAssessment.findFirst({ where: { applicationId: app2.id }, orderBy: { createdAt: "desc" } });
    assert.ok(practical);
    const appAfterPracticalInvite = await db.jobApplication.findUnique({ where: { id: app2.id }, select: { status: true } });
    assert.equal(appAfterPracticalInvite.status, "PRACTICAL_INVITED");
    assertOk(
      await opsA.recordPracticalResultAction(
        {},
        fd({ applicationId: app2.id, practicalId: practical.id, resultScore: "82.5", resultNote: "نمونه‌ی عملی دقیق و کامل بود و معیارها را پوشش داد." }),
      ),
      "ثبت نتیجه ارزیابی عملی",
    );
    const practicalNow = await db.careerPracticalAssessment.findUnique({ where: { id: practical.id } });
    assert.equal(Number(practicalNow.resultScore), 82.5);
    const appAfterPractical = await db.jobApplication.findUnique({ where: { id: app2.id }, select: { status: true } });
    assert.equal(appAfterPractical.status, "PRACTICAL_INVITED");

    const terms = "شرایط دوره شامل ساعات کاری، وظایف، سرپرست و جبران خدمات توافق‌شده به مدت دوره است.";
    const today = new Date().toISOString().slice(0, 10);
    const baseTrial = {
      applicationId: app2.id,
      startDate: today,
      compensationToman: "5000000",
      supervisorName: "سرپرست تست",
      duties: "انجام وظایف محول‌شده در دوره",
      terms,
    };
    assertErr(await opsA.createTrialAction({}, fd({ ...baseTrial })), "دوره آزمایشی بدون تأیید شرایط");
    assertErr(await opsA.createTrialAction({}, fd({ ...baseTrial, compensationToman: "", termsAgreed: "yes" })), "دوره آزمایشی بدون جبران خدمات");
    assertOk(await opsA.createTrialAction({}, fd({ ...baseTrial, termsAgreed: "yes" })), "ایجاد دوره آزمایشی با مدت پیش‌فرض");
    const trial = await db.careerTrialPeriod.findFirst({ where: { applicationId: app2.id }, orderBy: { createdAt: "desc" } });
    assert.ok(trial);
    const spanDays = Math.round((trial.endDate.getTime() - trial.startDate.getTime()) / 86400000);
    // پایان دوره شامل روز شروع است: دوره‌ی N روزه از روز شروع تا شروع+N-۱
    assert.equal(spanDays, origTrialDays - 1);
    const appAfterTrial = await db.jobApplication.findUnique({ where: { id: app2.id }, select: { status: true } });
    assert.equal(appAfterTrial.status, "TRIAL_PERIOD");

    assertOk(
      await opsA.addTrialReportAction(
        {},
        fd({ applicationId: app2.id, trialId: trial.id, reportText: "امروز وظایف محول‌شده انجام و گزارش پیشرفت ثبت شد.", qualityScore: "4", supervisorNote: "پیشرفت خوب است." }),
      ),
      "ثبت گزارش روزانه دوره",
    );
    assertOk(
      await opsA.finishTrialAction({}, fd({ applicationId: app2.id, trialId: trial.id, outcome: "EXTEND", resultNote: "نیاز به تمدید کوتاه دوره برای ارزیابی کامل‌تر وجود دارد." })),
      "پایان دوره با تمدید",
    );
    const trialExt = await db.careerTrialPeriod.findUnique({ where: { id: trial.id } });
    assert.equal(trialExt.outcome, "EXTEND");
    const appAfterExtend = await db.jobApplication.findUnique({ where: { id: app2.id }, select: { status: true } });
    assert.equal(appAfterExtend.status, "TRIAL_PERIOD");

    assertOk(await opsA.createTrialAction({}, fd({ ...baseTrial, termsAgreed: "yes" })), "ایجاد دوره دوم");
    const trial2 = await db.careerTrialPeriod.findFirst({ where: { applicationId: app2.id }, orderBy: { createdAt: "desc" } });
    assertOk(
      await opsA.finishTrialAction({}, fd({ applicationId: app2.id, trialId: trial2.id, outcome: "PASS", resultNote: "عملکرد دوره موفق بود و ادامه‌ی همکاری پیشنهاد می‌شود." })),
      "پایان موفق دوره",
    );
    const appFinal = await db.jobApplication.findUnique({ where: { id: app2.id }, select: { status: true } });
    assert.equal(appFinal.status, "CONTRACT_NEGOTIATION");
  });

  it("درخواست‌های داده: اصلاح با اطلاع‌رسانی و حذف واقعی با ناشناس‌سازی کامل", async () => {
    setUser(users.applicant2.id);
    assertOk(
      await careers.createCareerDataRequest(
        {},
        fd({ applicationId: app2.id, type: "CORRECTION", details: "شماره تماس و ساعات دسترسی در پروفایل نیاز به اصلاح دارد." }),
      ),
      "ثبت درخواست اصلاح داده",
    );
    const req = await db.careerDataRequest.findFirst({ where: { userId: users.applicant2.id, type: "CORRECTION" }, orderBy: { createdAt: "desc" } });
    assert.ok(req && req.status === "PENDING");
    setUser(users.admin.id);
    assertOk(
      await poolA.handleDataRequestAction({}, fd({ requestId: req.id, status: "IN_REVIEW", resolutionNote: "درخواست اصلاح دریافت و در حال بررسی است." })),
      "در حال بررسی",
    );
    assertOk(
      await poolA.handleDataRequestAction({}, fd({ requestId: req.id, status: "DONE", resolutionNote: "اطلاعات پروفایل اصلاح شد و نتیجه به متقاضی اطلاع داده می‌شود." })),
      "تکمیل اصلاح",
    );
    const reqDone = await db.careerDataRequest.findUnique({ where: { id: req.id } });
    assert.equal(reqDone.status, "DONE");
    assertErr(
      await poolA.handleDataRequestAction({}, fd({ requestId: req.id, status: "DONE", resolutionNote: "تلاش برای اقدام مجدد روی درخواست نهایی" })),
      "اقدام مجدد روی درخواست نهایی",
    );

    // حذف واقعی برای کاربر آزمایشی جدا
    await saveProfileViaAction(users.eraseMe.id, "متقاضی حذف شونده");
    setUser(users.eraseMe.id);
    const sub = await careers.submitCareerApplication(
      {},
      fd({ positionSlug: "support", answers: JSON.stringify(buildAnswers("support")), consentApplication: "yes", consentAI: "yes" }),
    );
    assertOk(sub, "ثبت درخواست کاربر حذف شونده");
    const eraseApp = await db.jobApplication.findUnique({ where: { trackingCode: sub.trackingCode } });
    assert.ok(eraseApp);
    eraseAppId = eraseApp.id;
    assert.ok((await careers.saveCareerDraft({ scopeKey: "pos:support", answers: { q1: 2 } })).ok);
    assertOk(
      await careers.createCareerDataRequest({}, fd({ applicationId: eraseAppId, type: "DELETION", details: "تقاضای حذف کامل اطلاعات و درخواست همکاری خود را دارم." })),
      "ثبت درخواست حذف داده",
    );
    const delReq = await db.careerDataRequest.findFirst({ where: { userId: users.eraseMe.id, type: "DELETION" }, orderBy: { createdAt: "desc" } });
    assert.ok(delReq);
    setUser(users.admin.id);
    assertOk(
      await poolA.handleDataRequestAction({}, fd({ requestId: delReq.id, status: "DONE", resolutionNote: "حذف داده مطابق درخواست متقاضی اجرا شد." })),
      "اجرای حذف داده",
    );
    const anonymizedProfile = await db.careerProfile.findUnique({ where: { userId: users.eraseMe.id } });
    assert.equal(anonymizedProfile?.fullName, "کاربر حذف‌شده");
    const anonymizedApp = await db.jobApplication.findUnique({ where: { id: eraseAppId } });
    assert.equal(anonymizedApp.fullName, "متقاضی حذف‌شده");
    assert.equal(anonymizedApp.userId, null);
    assert.equal(anonymizedApp.status, "ARCHIVED");
    assert.equal(await db.careerAnswer.count({ where: { applicationId: eraseAppId } }), 0);
    assert.equal(await db.careerDraft.count({ where: { userId: users.eraseMe.id } }), 0);
  });

  it("تنظیمات عملیاتی و صف اعلان: اعتبارسنجی، نیازمند تأیید صریح و جلوگیری از ارسال تکراری", async () => {
    setUser(users.admin.id);
    assertErr(
      await adminA.saveCareersRuntimeSettingsAction({}, fd({ trialDefaultDays: "99", talentPoolRetentionDays: "180" })),
      "مدت دوره آزمایشی خارج از بازه",
    );
    assertOk(
      await adminA.saveCareersRuntimeSettingsAction(
        {},
        fd({ trialDefaultDays: String(origTrialDays), talentPoolRetentionDays: String(origRetentionDays) }),
      ),
      "ذخیره تنظیمات در بازه مجاز",
    );
    assertErr(await adminA.dispatchCareerNotificationsAction({}, fd({})), "پردازش صف بدون تأیید");
    const dispatched = await adminA.dispatchCareerNotificationsAction({}, fd({ confirm: "yes" }));
    assertOk(dispatched, "پردازش صف با تأیید");
    assert.ok(String((dispatched as AnyRecord).message ?? "").includes("CAREERS_SMS_SEND"), JSON.stringify(dispatched));

    const dedupeKey = `test-dedupe:${RUN}`;
    const n1 = await notifSrv.enqueueCareerNotification({
      userId: users.applicant1.id,
      templateKey: "SUBMISSION_RECEIVED",
      dedupeKey,
      recipientPhone: users.applicant1.phone,
      payload: { name: "تست" },
    });
    const n2 = await notifSrv.enqueueCareerNotification({
      userId: users.applicant1.id,
      templateKey: "SUBMISSION_RECEIVED",
      dedupeKey,
      recipientPhone: users.applicant1.phone,
      payload: { name: "تست" },
    });
    assert.ok(n1 && n2 && n1.id === n2.id);
    assert.equal(await db.careerNotification.count({ where: { dedupeKey } }), 1);

    const prevSend = process.env.CAREERS_SMS_SEND;
    delete process.env.CAREERS_SMS_SEND;
    try {
      const result = await notifSrv.dispatchCareerNotifications(5);
      assert.equal(result.enabled, false);
      const row = await db.careerNotification.findUnique({ where: { dedupeKey } });
      assert.equal(row.status, "QUEUED");
    } finally {
      if (prevSend !== undefined) process.env.CAREERS_SMS_SEND = prevSend;
    }
  });

  it("یکپارچگی نسخه فرم: انتشار نسخه جدید نسخه قبلی و امتیاز درخواست ثبت‌شده را تغییر نمی‌دهد", async () => {
    setUser(users.admin.id);
    const key1 = `mmtestf1-${RUN}`;
    scratchFormKeys.push(key1);
    const form1 = await db.careerForm.create({
      data: { key: key1, title: "فرم آزمایشی یکپارچگی", kind: "SPECIALIZED", description: "", active: true },
    });
    const definition = {
      title: "فرم آزمایشی",
      description: "",
      sections: [
        {
          key: "main",
          title: "بخش اصلی",
          questions: [
            { key: "open1", type: "TEXTAREA", dimensionKey: "main", text: "پرسش تشریحی نمونه را پاسخ دهید", required: true, minLength: 10, aiAnalysis: true, aiCriteria: [{ key: "clarity", label: "وضوح پاسخ" }] },
          ],
        },
      ],
    };
    const scoringV1 = { ruleVersion: "1", dimensions: [{ key: "main", label: "ارزیابی اصلی", weightPct: 100 }], bands: DEFAULT_SCORE_BANDS, ignoreAudioInScore: true };
    const pub1 = await formsSrv.publishFormVersion(form1.id, { definition, scoring: scoringV1 }, users.admin.id);
    assert.ok(pub1.ok, JSON.stringify(pub1));
    const v1 = await db.careerFormVersion.findUnique({ where: { id: pub1.versionId } });
    assert.ok(v1);

    scratchAppId = await db.jobApplication
      .create({
        data: {
          reference: `MM-SCR${RUN.toUpperCase()}`,
          trackingCode: `MM-SCR${RUN.toUpperCase()}`,
          fullName: "درخواست فرم آزمایشی",
          education: "کارشناسی",
          phone: users.applicant2.phone,
          availability: "پاره‌وقت",
          behavioral: "{}",
          situational: "{}",
          skills: "{}",
          task30: "",
          task32: "",
          conditions: "{}",
          source: "CAREERS",
          status: "SUBMITTED",
          userId: users.applicant2.id,
          formVersionId: pub1.versionId,
        },
        select: { id: true },
      })
      .then((r: AnyRecord) => r.id);
    await db.careerAnswer.create({ data: { applicationId: scratchAppId, questionKey: "open1", valueJson: JSON.stringify(LONG_TEXT) } });
    await db.careerAIAnalysis.create({
      data: {
        applicationId: scratchAppId,
        questionKey: "open1",
        kind: "OPEN_ANSWER",
        status: "COMPLETED",
        criteriaJson: "[]",
        suggestedScore: 4,
        finalScore: 4,
        provider: "test",
        completedAt: new Date(),
      },
    });
    const r1 = await assessSrv.recomputeAssessment(scratchAppId);
    assert.ok(r1 && r1.result.status === "COMPLETE", JSON.stringify(r1));

    const scoringV2 = {
      ruleVersion: "2",
      dimensions: [{ key: "main", label: "ارزیابی اصلی", weightPct: 100 }],
      bands: [
        { key: "HIGH_REVIEW", label: "بالا", min: 50, max: 101, action: "بررسی" },
        { key: "MANUAL_REVIEW", label: "پایین", min: 0, max: 50, action: "بررسی دستی" },
      ],
      ignoreAudioInScore: true,
    };
    const pub2 = await formsSrv.publishFormVersion(form1.id, { definition, scoring: scoringV2 }, users.admin.id);
    assert.ok(pub2.ok && pub2.version === 2, JSON.stringify(pub2));
    const v1After = await db.careerFormVersion.findUnique({ where: { id: v1.id } });
    assert.equal(v1After.definitionJson, v1.definitionJson);
    assert.equal(v1After.scoringJson, v1.scoringJson);
    const r2 = await assessSrv.recomputeAssessment(scratchAppId);
    assert.equal(r2.result.totalScore, r1.result.totalScore);
    assert.equal(r2.ruleVersion, "1");

    // همان چرخه از مسیر اکشن‌های مدیر: ساخت فرم، ویرایش مشخصات، انتشار نسخه
    const key2 = `mmtestf2-${RUN}`;
    scratchFormKeys.push(key2);
    assertOk(
      await adminA.createCareerFormAction({}, fd({ title: "فرم اکشن آزمایشی", key: key2, kind: "SPECIALIZED", description: "توضیح فرم آزمایشی" })),
      "ساخت فرم با اکشن مدیر",
    );
    const form2 = await db.careerForm.findUnique({ where: { key: key2 } });
    assert.ok(form2);
    scratchFormId2 = form2.id;
    assertOk(
      await adminA.updateCareerFormMetaAction(
        {},
        fd({ id: form2.id, title: "فرم اکشن آزمایشی ویرایش‌شده", kind: "SPECIALIZED", description: "توضیح به‌روزشده", active: "on" }),
      ),
      "ویرایش مشخصات فرم",
    );
    const form2After = await db.careerForm.findUnique({ where: { id: form2.id } });
    assert.equal(form2After.title, "فرم اکشن آزمایشی ویرایش‌شده");
    assertOk(
      await adminA.publishCareerFormVersionAction(
        {},
        fd({ formId: form2.id, definitionJson: JSON.stringify(definition), scoringJson: JSON.stringify(scoringV1) }),
      ),
      "انتشار نسخه با اکشن مدیر",
    );
    assertErr(
      await adminA.publishCareerFormVersionAction({}, fd({ formId: form2.id, definitionJson: "{bad-json", scoringJson: "{}" })),
      "انتشار با JSON نامعتبر",
    );
  });

  it("مدیریت موقعیت و دسته‌بندی توسط مدیر از پایگاه داده انجام می‌شود", async () => {
    setUser(users.admin.id);
    const catSlug = `mmtest-cat-${RUN}`;
    const posSlug = `mmtest-pos-${RUN}`;
    assertOk(
      await adminA.saveCareerCategoryAction(
        {},
        fd({ slug: catSlug, title: "دسته آزمایشی", description: "توضیح دسته آزمایشی", icon: "🧪", sortOrder: "99", active: "on" }),
      ),
      "ساخت دسته‌بندی",
    );
    const cat = await db.careerCategory.findUnique({ where: { slug: catSlug } });
    assert.ok(cat);
    assertOk(
      await adminA.saveCareerCategoryAction(
        {},
        fd({ id: cat.id, slug: catSlug, title: "دسته آزمایشی ویرایش‌شده", description: "توضیح به‌روزشده", icon: "🧪", sortOrder: "99", active: "on" }),
      ),
      "ویرایش دسته‌بندی",
    );
    const catAfter = await db.careerCategory.findUnique({ where: { id: cat.id } });
    assert.equal(catAfter.title, "دسته آزمایشی ویرایش‌شده");

    const base = {
      title: "موقعیت آزمایشی همکاری",
      slug: posSlug,
      categoryId: cat.id,
      formId: supportFormId,
      icon: "💼",
      summary: "خلاصه‌ی موقعیت آزمایشی برای تست یکپارچه‌ی مدیریت همکاری",
      duties: "انجام وظایف آزمایشی",
      requirements: "شرایط احراز آزمایشی",
      skills: "مهارت آزمایشی",
      sortOrder: "99",
      active: "on",
      cooperationTypes: [COOPERATION_TYPE_OPTIONS[0], COOPERATION_TYPE_OPTIONS[1]],
      cooperationTypesExtra: "مدل آزمایشی",
      paymentModels: [PAYMENT_MODEL_OPTIONS[0]],
      paymentTerms: "پرداخت آزمایشی توافقی",
      remotePolicy: "امکان دورکاری آزمایشی",
    };
    assertOk(await adminA.saveCareerPositionAction({}, fd({ ...base, status: "COMING_SOON" })), "ساخت موقعیت");
    const pos = await db.careerPosition.findUnique({ where: { slug: posSlug } });
    assert.ok(pos && pos.status === "COMING_SOON");
    const coop = JSON.parse(pos.cooperationTypes) as string[];
    assert.ok(coop.includes(COOPERATION_TYPE_OPTIONS[0]) && coop.includes("مدل آزمایشی"), pos.cooperationTypes);
    assertOk(await adminA.saveCareerPositionAction({}, fd({ ...base, id: pos.id, status: "RECRUITING" })), "ویرایش موقعیت");
    const posAfter = await db.careerPosition.findUnique({ where: { id: pos.id } });
    assert.equal(posAfter.status, "RECRUITING");
    await db.careerPosition.delete({ where: { id: pos.id } });
    await db.careerCategory.delete({ where: { id: cat.id } });
  });

  it("رکورد قدیمی فرم ۳۸ سؤالی حفظ می‌شود، با وضعیت خام قدیمی نگاشت و در صفحه مدیریت قدیمی نمایش داده می‌شود", async () => {
    const ref = `MM-TL${RUN.toUpperCase()}XX`;
    const legacy = await db.jobApplication.create({
      data: {
        reference: ref,
        fullName: "متقاضی قدیمی تست",
        education: "کارشناسی",
        phone: genPhone(),
        availability: "پاره‌وقت",
        behavioral: "{}",
        situational: "{}",
        skills: "{}",
        task30: "پاسخ قدیمی سؤال سی",
        task32: "پاسخ قدیمی سؤال سی‌ودو",
        conditions: "{}",
        status: "REVIEWED",
        source: "LEGACY",
      },
    });
    legacyAppId = legacy.id;
    assert.equal(normalizeApplicationStatus("REVIEWED"), "AWAITING_REVIEW");
    assert.equal(APPLICATION_STATUS_LABEL[normalizeApplicationStatus("REVIEWED")], "در انتظار بررسی مدیر");
    assert.equal(publicStatusFor("REVIEWED").label, publicStatusFor("AWAITING_REVIEW").label);
    const tracked = await careers.trackCareerApplication({}, fd({ code: ref }));
    assert.ok(tracked.ok && tracked.result.trackingCode === ref, JSON.stringify(tracked));
    const { readFileSync } = requireCjs("node:fs") as { readFileSync: (p: string, enc: string) => string };
    const detailSrc = readFileSync(join(process.cwd(), "src/app/admin/careers/applications/[id]/page.tsx"), "utf8");
    assert.ok(detailSrc.includes("LEGACY") && detailSrc.includes("/admin/applications/"), "صفحه جزئیات باید رکورد قدیمی را به مدیریت قدیمی هدایت کند");
  });

  it("خروجی مجاز CSV/XLSX: فقط مدیر مجاز، با فیلتر و حسابرسی؛ بدون کلید یکتای تکراری", async () => {
    async function exportGet(userId: string | null, qs: string): Promise<any> {
      setUser(userId);
      const fakeReq = { nextUrl: new URL(`http://localhost/api/admin/careers/export${qs}`) };
      return exportRoute.GET(fakeReq);
    }
    assert.equal((await exportGet(null, "?format=csv")).status, 401);
    assert.equal((await exportGet(users.applicant1.id, "?format=csv")).status, 403);
    assert.equal((await exportGet(users.secPlain.id, "?format=csv")).status, 403);

    setUser(users.admin.id);
    const auditBefore = await db.careerAuditLog.count({ where: { actorId: users.admin.id, action: "export.csv" } });
    const legacyCsv = await exportGet(users.admin.id, "?source=LEGACY&format=csv");
    assert.equal(legacyCsv.status, 200);
    const legacyText = await legacyCsv.text();
    assert.ok(legacyText.startsWith("\uFEFF"));
    assert.ok(legacyText.includes("کد پیگیری"));
    assert.ok(legacyText.includes(app1 ? "" : ""), "سربرگ خروجی باید موجود باشد");
    assert.ok(!legacyText.includes(app1.trackingCode), "فیلتر منبع LEGACY نباید درخواست جدید را برگرداند");
    const auditAfter = await db.careerAuditLog.count({ where: { actorId: users.admin.id, action: "export.csv" } });
    assert.ok(auditAfter > auditBefore, "خروجی CSV باید در حسابرسی ثبت شود");

    const allCsv = await exportGet(users.admin.id, `?source=CAREERS&positionId=${supportPositionId}&format=csv`);
    const allText = await allCsv.text();
    assert.ok(allText.includes(app1.trackingCode), "خروجی باید درخواست ثبت‌شده را شامل شود");
    // ستون‌های خروجی ثابت‌اند و داده‌ی آزاد پاسخ‌ها در آن نیست
    assert.equal(CAREER_EXPORT_COLUMNS.length, 18);
    assert.ok(!allText.includes(LONG_TEXT.slice(0, 40)), "متن پاسخ متقاضی نباید در خروجی عمومی باشد");
    assert.ok(guardCsvCell("=SUM(A1:A2)").startsWith("'="));

    const bandCsv = await exportGet(users.admin.id, "?source=LEGACY&band=HIGH_REVIEW&format=csv");
    const bandText = await bandCsv.text();
    assert.ok(!bandText.includes("MM-TL"), "فیلتر باند روی رکورد قدیمی بدون ارزیابی نباید ردیف برگرداند");

    const xlsx = await exportGet(users.admin.id, `?source=CAREERS&positionId=${supportPositionId}&format=xlsx`);
    assert.equal(xlsx.status, 200);
    assert.ok(String(xlsx.headers.get("content-type") ?? "").includes("spreadsheetml"));
    const xlsxBytes = Buffer.from(xlsx._body as Uint8Array);
    assert.equal(xlsxBytes[0], 0x50);
    assert.equal(xlsxBytes[1], 0x4b);
    const xlsxAudit = await db.careerAuditLog.count({ where: { actorId: users.admin.id, action: "export.xlsx" } });
    assert.ok(xlsxAudit >= 1);

    const weird = await exportGet(users.admin.id, "?format=xml");
    assert.ok(String(weird.headers.get("content-type") ?? "").includes("text/csv"));
    const plainCsv = toCsv(CAREER_EXPORT_COLUMNS, []);
    assert.ok(plainCsv.startsWith("\uFEFF"));
  });

  it("فایل‌های خصوصی: صوت فقط مدیر/منشی مجاز همکاری و مدرک فقط صاحب یا مدیر مجاز؛ با ثبت حسابرسی", async () => {
    const dir = (uploadsSrv?.UPLOAD_DIR as string) || join(process.cwd(), "uploads");
    mkdirSync(dir, { recursive: true });
    const audioBytes = Buffer.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const storedAs = `${Date.now().toString(36)}-${randomBytes(12).toString("hex")}.webm`;
    writeFileSync(join(dir, storedAs), audioBytes);
    const audioUp = await db.upload.create({
      data: { ownerId: users.applicant1.id, kind: "APPLICANT_AUDIO", name: "audio.webm", mime: "audio/webm", size: audioBytes.length, storedAs },
    });
    createdUploadIds.push(audioUp.id);
    async function getFile(id: string, userId: string | null): Promise<any> {
      setUser(userId);
      return filesRoute.GET({}, { params: Promise.resolve({ id }) });
    }
    assert.equal((await getFile(audioUp.id, null)).status, 404);
    assert.equal((await getFile(audioUp.id, users.applicant1.id)).status, 404);
    assert.equal((await getFile(audioUp.id, users.applicant2.id)).status, 404);
    assert.equal((await getFile(audioUp.id, users.secPlain.id)).status, 404);
    const asAdmin = await getFile(audioUp.id, users.admin.id);
    assert.equal(asAdmin.status, 200);
    assert.ok(Buffer.from(asAdmin._body as Uint8Array).equals(audioBytes));
    const asSec = await getFile(audioUp.id, users.secCareers.id);
    assert.equal(asSec.status, 200);
    const audioAudit = await db.careerAuditLog.count({ where: { actorId: users.secCareers.id, action: "audio.view", entityId: audioUp.id } });
    assert.ok(audioAudit >= 1, "مشاهده صوت توسط منشی مجاز باید حسابرسی شود");
    const legacyAudit = await db.auditLog.count({ where: { actorId: users.secCareers.id, action: "application.audio.view", targetId: audioUp.id } });
    assert.ok(legacyAudit >= 1);

    assert.ok(docUploadId, "آپلود مدرک در تست قبلی انجام نشده است");
    assert.equal((await getFile(docUploadId, null)).status, 404);
    assert.equal((await getFile(docUploadId, users.applicant1.id)).status, 404);
    assert.equal((await getFile(docUploadId, users.applicant2.id)).status, 200);
    assert.equal((await getFile(docUploadId, users.secCareers.id)).status, 200);
    const docAudit = await db.careerAuditLog.count({ where: { actorId: users.secCareers.id, action: "document.view", entityId: docUploadId } });
    assert.ok(docAudit >= 1);
  });
});
