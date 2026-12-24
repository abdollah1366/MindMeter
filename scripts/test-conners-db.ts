/**
 * تست یکپارچه جریان واقعی کانرز روی پایگاه داده توسعه:
 * متخصص ← آزمودنی ← لینک والد/معلم ← پاسخ‌دهنده ← نمره‌گذاری سروری ← تفسیر و تأیید.
 * اجرا: npm run test:conners-db (پیش‌فرض DATABASE_URL دیتابیس توسعه محلی؛ روی production اجرا نشود)
 * همه داده‌های تست با پیشوند mmconners ساخته و در after() پاک می‌شوند.
 */
import "./test-careers-admin-env"; // اولین import: env امن قبل از ماژول‌های دیگر
// پیامک واقعی در تست DB ارسال نمی‌شود: کلیدهای کاوه‌نگار خالی می‌شوند تا sendTextSms بدون شبکه false برگرداند
process.env.KAVENEGAR_API_KEY = "";
process.env.KAVENEGAR_SENDER = "";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";

const RUN = randomBytes(3).toString("hex");
const cookieStore = new Map<string, string>();
const headerStore = new Map<string, string>([["x-forwarded-for", "203.0.113.9"]]);
const g = globalThis as Record<string, unknown>;
g.__mmCookies = cookieStore;
g.__mmHeaders = headerStore;
g.__mmAfterFns = [];

const stubDir = mkdtempSync(join(tmpdir(), "mm-conners-test-"));
writeFileSync(join(stubDir, "server-only.js"), '"use strict"; module.exports = {};\n');
writeFileSync(
  join(stubDir, "next-headers.js"),
  [
    '"use strict";',
    "const cs = globalThis.__mmCookies; const hs = globalThis.__mmHeaders;",
    "async function cookies(){ return { get(n){ const v=cs.get(n); return v===undefined?undefined:{name:n,value:v}; }, set(n,v){ cs.set(n,String(v)); }, delete(n){ cs.delete(n); } }; }",
    "async function headers(){ return { get(n){ return hs.get(String(n).toLowerCase()) ?? null; } }; }",
    "module.exports = { cookies, headers };",
    "",
  ].join("\n"),
);
writeFileSync(join(stubDir, "next-cache.js"), '"use strict";\nmodule.exports = { revalidatePath(){}, revalidateTag(){}, unstable_cache(f){ return f; } };\n');
writeFileSync(
  join(stubDir, "next-navigation.js"),
  [
    '"use strict";',
    "function makeErr(type, url){ const e = new Error(type + ':' + url); e.digest = type + ';' + url; e.url = url; return e; }",
    "module.exports = { redirect(url){ throw makeErr('NEXT_REDIRECT', url); }, permanentRedirect(url){ throw makeErr('NEXT_REDIRECT', url); }, notFound(){ throw makeErr('NEXT_NOT_FOUND',''); }, useRouter(){ return { push(){}, replace(){}, refresh(){} }; }, usePathname(){ return '/'; }, useSearchParams(){ return new URLSearchParams(); } };",
    "",
  ].join("\n"),
);
writeFileSync(
  join(stubDir, "next-server.js"),
  '"use strict";\nclass NextResponse { constructor(body, init){ this._body = body ?? null; this.status = init?.status ?? 200; this.headers = new Map(Object.entries(init?.headers || {}).map(([k,v]) => [k.toLowerCase(), String(v)])); } static json(b, i){ return new NextResponse(JSON.stringify(b), i); } async text(){ return typeof this._body === "string" ? this._body : this._body == null ? "" : Buffer.from(this._body).toString("utf8"); } }\nfunction after(fn){ globalThis.__mmAfterFns.push(fn); }\nmodule.exports = { NextResponse, after };\n',
);
const stubMap: Record<string, string> = {
  "server-only": join(stubDir, "server-only.js"),
  "next/headers": join(stubDir, "next-headers.js"),
  "next/cache": join(stubDir, "next-cache.js"),
  "next/navigation": join(stubDir, "next-navigation.js"),
  "next/server": join(stubDir, "next-server.js"),
};
const Mod = Module as unknown as { _resolveFilename: (r: string, p: unknown, m: boolean, o: unknown) => string };
const origResolve = Mod._resolveFilename;
Mod._resolveFilename = function (this: unknown, request: string, parent: unknown, isMain: boolean, options: unknown) {
  const mapped = stubMap[request];
  if (mapped) return mapped;
  return origResolve.call(this, request, parent, isMain, options);
};
const requireCjs = createRequire(join(process.cwd(), "scripts", "test-conners-db.ts"));
function req(path: string): Record<string, never> {
  const m = requireCjs(path) as Record<string, unknown>;
  const d = m.default as Record<string, unknown> | undefined;
  if (d && typeof d === "object" && !("db" in m) && Object.keys(m).length <= 2) return d as Record<string, never>;
  return m as Record<string, never>;
}

function signSession(userId: string): string {
  const enc = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const head = enc({ alg: "HS256", typ: "JWT" });
  const body = enc({ sub: userId, iat: now, exp: now + 3600 });
  const sig = createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}
function setUser(userId: string | null): void {
  cookieStore.clear();
  if (userId) cookieStore.set("mm_session", signSession(userId));
}
function fd(fields: Record<string, string> = {}): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}
function genPhone(): string {
  return `0912${String(Math.floor(1000000 + Math.random() * 8999999))}`;
}

let db: any, actions: any, connersServer: any, getTest: any;
const users: Record<string, any> = {};
let subjectId = "";
let parentSessionId = "";
let teacherSessionId = "";
let parentToken = "";
let teacherToken = "";
let parentResultId = "";
const extraSessionIds: string[] = [];

async function makeClinician(tag: string) {
  let phone = genPhone();
  while (await db.user.findUnique({ where: { phone }, select: { id: true } })) phone = genPhone();
  const user = await db.user.create({
    data: {
      phone,
      username: `mmconners_${RUN}_${tag}`,
      role: "PSYCHOLOGIST",
      firstName: "متخصص",
      lastName: "تست کانرز",
      phoneVerifiedAt: new Date(),
    },
  });
  const profile = await db.clinicianProfile.create({
    data: {
      userId: user.id,
      kind: "PSYCHOLOGIST",
      title: "دکتر",
      specialty: "روان‌شناسی بالینی",
      licenseNumber: `TEST-${RUN}-${tag}`,
      status: "APPROVED",
    },
  });
  return { user, profile };
}

function fullAnswers(slug: string, value: (id: string) => number): Record<string, number> {
  const def = getTest(slug);
  const out: Record<string, number> = {};
  for (const q of def.questions) out[q.id] = value(q.id);
  return out;
}

describe("Conners DB integration (demo norms, blocked activation)", () => {
  before(async () => {
    db = (req("../src/lib/db") as unknown as { db: unknown }).db;
    actions = req("../src/server/conners");
    connersServer = req("../src/lib/conners/conners.server");
    getTest = (req("../src/data/tests") as unknown as { getTest: (s: string) => unknown }).getTest;

    const c1 = await makeClinician("clin1");
    users.clin1 = c1.user;
    users.profile1 = c1.profile;
    const c2 = await makeClinician("clin2");
    users.clin2 = c2.user;
    users.profile2 = c2.profile;

    let patientPhone = genPhone();
    while (await db.user.findUnique({ where: { phone: patientPhone }, select: { id: true } })) patientPhone = genPhone();
    users.patient = await db.user.create({
      data: {
        phone: patientPhone,
        username: `mmconners_${RUN}_patient`,
        role: "PATIENT",
        firstName: "والد",
        lastName: "تست",
        phoneVerifiedAt: new Date(),
      },
    });
    await db.testSetting.upsert({
      where: { slug: "conners-parent" },
      create: { slug: "conners-parent", enabled: true, price: 0 },
      update: { enabled: true },
    });

    await db.clinicianTestPlan.create({
      data: {
        clinicianId: c1.profile.id,
        kind: "PACK_50",
        totalTests: 50,
        usedTests: 0,
        amount: 0,
        status: "ACTIVE",
        expiresAt: new Date(Date.now() + 365 * 86400000),
      },
    });
    await connersServer.seedDemoConnersNorms(c1.user.id);
    // فایل گویه‌های والدین برای محیط تست (محلی و gitignore‌شده)
    connersServer.saveConnersItemTexts(
      "conners-parent",
      { items: Object.fromEntries(Array.from({ length: 26 }, (_, i) => [`q${i + 1}`, `متن گویه تست ${i + 1}`])) },
      26,
    );
    connersServer.saveConnersItemTexts(
      "conners-teacher",
      { items: Object.fromEntries(Array.from({ length: 38 }, (_, i) => [`q${i + 1}`, `متن گویه تست معلم ${i + 1}`])) },
      38,
    );
  });

  after(async () => {
    try {
      const uids = Object.values(users)
        .map((u) => u?.id)
        .filter(Boolean) as string[];
      const sessionIds = [parentSessionId, teacherSessionId, ...extraSessionIds].filter(Boolean);
      if (sessionIds.length) await db.connersSession.deleteMany({ where: { id: { in: sessionIds } } });
      if (subjectId) await db.connersSubject.deleteMany({ where: { id: subjectId } });
      if (uids.length) await db.connersSubject.deleteMany({ where: { createdById: { in: uids } } });
      await db.testSetting.updateMany({ where: { slug: "conners-parent" }, data: { enabled: false } }).catch(() => {});
      if (users.profile1?.id) await db.clinicianTestPlan.deleteMany({ where: { clinicianId: users.profile1.id } });
      await db.auditLog.deleteMany({ where: { actorId: { in: uids } } });
      if (uids.length) await db.user.deleteMany({ where: { id: { in: uids } } });
    } catch (e) {
      console.error("conners-db cleanup failed", e);
    } finally {
      try {
        rmSync(stubDir, { recursive: true, force: true });
      } catch {}
    }
  });

  it("متخصص آزمودنی و لینک والد+معلم می‌سازد و پاسخ‌دهنده با توکن تکمیل می‌کند", async () => {
    setUser(users.clin1.id);
    let redirectUrl = "";
    try {
      await actions.createConnersSubjectAction(
        {},
        fd({ displayName: "کودک تست کانرز", birthDate: "2016-03-10", sex: "MALE", grade: "سوم ابتدایی" }),
      );
    } catch (e: any) {
      redirectUrl = String(e?.url ?? "");
    }
    assert.ok(redirectUrl.includes("/panel/conners/"), redirectUrl);
    subjectId = redirectUrl.split("/panel/conners/")[1];
    assert.ok(subjectId, "subjectId از redirect استخراج نشد");

    const pair = await actions.createConnersPairAction(
      {},
      fd({ subjectId, timepoint: "BASELINE", expiresHours: "72", respondentNameParent: "والد تست", respondentNameTeacher: "معلم تست" }),
    );
    assert.ok(pair.ok, JSON.stringify(pair));
    parentToken = String(pair.link).split("/").pop() ?? "";
    teacherToken = String(pair.link2).split("/").pop() ?? "";
    assert.ok(parentToken.length >= 40 && teacherToken.length >= 40);
    parentSessionId = pair.sessionId;
    const teacherSession = await db.connersSession.findFirst({ where: { subjectId, testSlug: "conners-teacher" } });
    assert.ok(teacherSession);
    teacherSessionId = teacherSession.id;

    // والد: پیش‌نویس سپس تکمیل با همه ۲
    setUser(null);
    const demo = {
      subjectName: "کودک تست کانرز",
      birthDate: "2016-03-10",
      sex: "MALE",
      grade: "سوم ابتدایی",
      respondentName: "والد تست",
      respondentRelation: "مادر",
    };
    const partialAnswers = fullAnswers("conners-parent", () => 2);
    delete partialAnswers.q26;
    const draft = await actions.saveConnersDraftAction({
      sessionId: parentSessionId,
      token: parentToken,
      answers: partialAnswers,
      demographics: demo,
      currentIndex: 3,
    });
    assert.ok(draft.ok, JSON.stringify(draft));

    const incomplete = await actions.completeConnersSessionAction({
      sessionId: parentSessionId,
      token: parentToken,
      answers: partialAnswers,
      demographics: demo,
    });
    assert.equal(incomplete.ok, false);

    const completed = await actions.completeConnersSessionAction({
      sessionId: parentSessionId,
      token: parentToken,
      answers: fullAnswers("conners-parent", () => 2),
      demographics: demo,
    });
    assert.ok(completed.ok, JSON.stringify(completed));
    parentResultId = completed.resultId;
    const result = await db.connersResult.findUnique({ where: { id: parentResultId } });
    assert.ok(result);
    assert.equal(result.licenseStatus, "DEMO_ONLY");
    const scores = JSON.parse(result.scoresJson) as { key: string; raw: number | null; tScore: number | null; bandKey: string | null }[];
    const opp = scores.find((s) => s.key === "oppositional")!;
    assert.equal(opp.raw, 12);
    assert.ok(opp.tScore !== null && opp.tScore >= 60 && opp.tScore <= 75, JSON.stringify(opp));
    const plan = await db.clinicianTestPlan.findFirst({ where: { clinicianId: users.profile1.id } });
    assert.equal(plan.usedTests, 1);
    assert.equal(await db.connersResponseDraft.count({ where: { sessionId: parentSessionId } }), 0);

    // تکرار تکمیل: همان نتیجه و بدون کسر اعتبار دوم
    const again = await actions.completeConnersSessionAction({
      sessionId: parentSessionId,
      token: parentToken,
      answers: fullAnswers("conners-parent", () => 0),
      demographics: demo,
    });
    assert.ok(again.ok && again.resultId === parentResultId, JSON.stringify(again));
    const planAfter = await db.clinicianTestPlan.findFirst({ where: { clinicianId: users.profile1.id } });
    assert.equal(planAfter.usedTests, 1);
  });

  it("معلم با توکن جدا تکمیل می‌کند؛ توکن اشتباه و کاربر دیگر رد می‌شوند", async () => {
    setUser(null);
    const wrong = await actions.completeConnersSessionAction({
      sessionId: teacherSessionId,
      token: "x".repeat(43),
      answers: fullAnswers("conners-teacher", () => 1),
      demographics: {},
    });
    assert.equal(wrong.ok, false);

    const done = await actions.completeConnersSessionAction({
      sessionId: teacherSessionId,
      token: teacherToken,
      answers: fullAnswers("conners-teacher", () => 1),
      demographics: {
        subjectName: "کودک تست کانرز",
        birthDate: "2016-03-10",
        sex: "MALE",
        grade: "سوم ابتدایی",
        respondentName: "معلم تست",
        teacherAcquaintance: "بیش از شش ماه",
        observationConditions: "کلاس حضوری",
      },
    });
    assert.ok(done.ok, JSON.stringify(done));
    const teacherResult = await db.connersResult.findUnique({ where: { id: done.resultId } });
    const tScores = JSON.parse(teacherResult.scoresJson) as { key: string; raw: number | null }[];
    assert.equal(tScores.find((s) => s.key === "classroom_behavior")!.raw, 21);
    assert.equal(tScores.find((s) => s.key === "total_score")!.raw, 38);
  });

  it("پیش‌نویس تفسیر ساخته، ویرایش و تأیید می‌شود؛ متخصص دیگر دسترسی ندارد", async () => {
    // متخصص دوم نمی‌تواند برای این جلسه تفسیر بسازد
    setUser(users.clin2.id);
    const denied = await actions.generateConnersInterpretationAction({}, fd({ sessionId: parentSessionId }));
    assert.equal(denied.ok, false);

    setUser(users.clin1.id);
    const gen = await actions.generateConnersInterpretationAction({}, fd({ sessionId: parentSessionId }));
    assert.ok(gen.ok, JSON.stringify(gen));
    let interp = await db.connersInterpretation.findUnique({ where: { sessionId: parentSessionId } });
    assert.equal(interp.status, "DRAFT");
    const content = JSON.parse(interp.contentJson) as { limitations: string[]; comparisonNote: string | null };
    assert.ok(content.limitations.some((l: string) => l.includes("DEMO_ONLY")));
    assert.ok(content.comparisonNote && content.comparisonNote.length > 0);

    const upd = await actions.updateConnersInterpretationAction(
      {},
      fd({ sessionId: parentSessionId, summary: "خلاصه ویرایش‌شده توسط متخصص تست برای بررسی در پنل.", specialistNote: "نیازمند مشاهده در مدرسه" }),
    );
    assert.ok(upd.ok, JSON.stringify(upd));

    const appr = await actions.approveConnersInterpretationAction({}, fd({ sessionId: parentSessionId }));
    assert.ok(appr.ok, JSON.stringify(appr));
    interp = await db.connersInterpretation.findUnique({ where: { sessionId: parentSessionId } });
    assert.equal(interp.status, "APPROVED");
    assert.equal(interp.approvedById, users.clin1.id);

    const regen = await actions.generateConnersInterpretationAction({}, fd({ sessionId: parentSessionId }));
    assert.equal(regen.ok, false);
  });

  it("جلسه تکی ساخته و با پاسخ ناقص تکمیل نمی‌شود", async () => {
    setUser(users.clin1.id);
    const created = await actions.createConnersSessionAction(
      {},
      fd({ subjectId, testSlug: "conners-teacher", timepoint: "POST", administrationMode: "REMOTE_LINK", expiresHours: "24" }),
    );
    assert.ok(created.ok && created.sessionId, JSON.stringify(created));
    extraSessionIds.push(created.sessionId);
    const token = String(created.link).split("/").pop() ?? "";
    setUser(null);
    const incomplete = await actions.completeConnersSessionAction({
      sessionId: created.sessionId,
      token,
      answers: { q1: 1 },
      demographics: {},
    });
    assert.equal(incomplete.ok, false);
    const session = await db.connersSession.findUnique({ where: { id: created.sessionId }, select: { status: true } });
    assert.notEqual(session.status, "COMPLETED");
  });

  it("والد واردشده جلسه خوداجرایی والدین می‌سازد", async () => {
    setUser(users.patient.id);
    const res = await actions.createSelfParentConnersSessionAction(
      {},
      fd({ childName: "کودک والد تست", birthDate: "2016-03-10", sex: "FEMALE", grade: "سوم ابتدایی" }),
    );
    assert.ok(res.ok && res.sessionId, JSON.stringify(res));
    const session = await db.connersSession.findUnique({ where: { id: res.sessionId } });
    assert.equal(session.testSlug, "conners-parent");
    assert.equal(session.respondentUserId, users.patient.id);
    assert.equal(session.respondentType, "PARENT");
  });

  it("ساخت جلسه با شماره موبایل نامعتبر: جلسه و لینک ساخته می‌شود و پیامک رد می‌شود", async () => {
    setUser(users.clin1.id);
    const created = await actions.createConnersSessionAction(
      {},
      fd({ subjectId, testSlug: "conners-parent", timepoint: "BASELINE", administrationMode: "REMOTE_LINK", expiresHours: "72", respondentPhone: "123" }),
    );
    assert.ok(created.ok && created.sessionId && created.link, JSON.stringify(created));
    extraSessionIds.push(created.sessionId);
    assert.ok(String(created.message).includes("معتبر نیست"), JSON.stringify(created));
  });

  it("ساخت جلسه با موبایل معتبر و کاوه‌نگار خاموش: لینک ساخته می‌شود و وضعیت پیامک گزارش می‌شود", async () => {
    setUser(users.clin1.id);
    const created = await actions.createConnersSessionAction(
      {},
      fd({ subjectId, testSlug: "conners-teacher", timepoint: "BASELINE", administrationMode: "REMOTE_LINK", expiresHours: "72", respondentPhone: "09120000000" }),
    );
    assert.ok(created.ok && created.sessionId && created.link, JSON.stringify(created));
    extraSessionIds.push(created.sessionId);
    assert.ok(String(created.message).includes("پیامک ارسال نشد"), JSON.stringify(created));
  });

  it("جلسه M-CHAT با لینک والد تکمیل و نمره‌گذاری می‌شود", async () => {
    setUser(users.clin1.id);
    let mchatSubjectId = "";
    try {
      await actions.createConnersSubjectAction(
        {},
        fd({ displayName: "کودک تست اوتیسم", birthDate: "2024-06-15", sex: "FEMALE" }),
      );
    } catch (e: any) {
      mchatSubjectId = String(e?.url ?? "").split("/panel/conners/")[1] ?? "";
    }
    assert.ok(mchatSubjectId, "subject M-CHAT ساخته نشد");
    const created = await actions.createConnersSessionAction(
      {},
      fd({ subjectId: mchatSubjectId, testSlug: "m-chat-rf", timepoint: "BASELINE", administrationMode: "REMOTE_LINK", expiresHours: "72", respondentName: "والد تست" }),
    );
    assert.ok(created.ok && created.sessionId, JSON.stringify(created));
    const token = String(created.link).split("/").pop() ?? "";
    setUser(null);
    const answers: Record<string, number> = {};
    for (let i = 1; i <= 20; i++) answers[`q${i}`] = [2, 5, 12].includes(i) ? 1 : 0;
    const done = await actions.completeConnersSessionAction({
      sessionId: created.sessionId,
      token,
      answers,
      demographics: { subjectName: "کودک تست اوتیسم", birthDate: "2024-06-15", sex: "FEMALE", respondentName: "والد تست", respondentRelation: "مادر" },
    });
    assert.ok(done.ok, JSON.stringify(done));
    const result = await db.connersResult.findUnique({ where: { id: done.resultId } });
    const parsed = JSON.parse(result.scoresJson) as { totalScore: number; riskLevel: string; screeningStatus: string; elevatedItems: number[] };
    assert.equal(parsed.totalScore, 3);
    assert.equal(parsed.riskLevel, "MODERATE");
    assert.equal(parsed.screeningStatus, "FOLLOW_UP_REQUIRED");
    assert.deepEqual(parsed.elevatedItems, [2, 5, 12]);
    const sess = await db.connersSession.findUnique({ where: { id: created.sessionId }, select: { childAgeMonths: true } });
    assert.equal(sess.childAgeMonths, 30);
  });

  it("کاربر با پروفایل متخصص ردشده هم جلسه خوداجرایی والدین را کامل می‌کند", async () => {
    let phone = genPhone();
    while (await db.user.findUnique({ where: { phone }, select: { id: true } })) phone = genPhone();
    const rejectedUser = await db.user.create({
      data: {
        phone,
        username: `mmconners_${RUN}_rejected`,
        role: "PATIENT",
        firstName: "والد",
        lastName: "ردشده",
        phoneVerifiedAt: new Date(),
      },
    });
    users.rejected = rejectedUser;
    await db.clinicianProfile.create({
      data: {
        userId: rejectedUser.id,
        kind: "PSYCHOLOGIST",
        title: "خانم",
        specialty: "روان‌شناسی",
        licenseNumber: `TEST-REJ-${RUN}`,
        status: "REJECTED",
      },
    });
    setUser(rejectedUser.id);
    const created = await actions.createSelfParentConnersSessionAction(
      {},
      fd({ childName: "کودک والد ردشده", birthDate: "2016-03-10", sex: "MALE", grade: "سوم ابتدایی" }),
    );
    assert.ok(created.ok && created.sessionId, JSON.stringify(created));
    const answers: Record<string, number> = {};
    for (let i = 1; i <= 26; i++) answers[`q${i}`] = 1;
    const done = await actions.completeConnersSessionAction({
      sessionId: created.sessionId,
      answers,
      demographics: { subjectName: "کودک والد ردشده", birthDate: "2016-03-10", sex: "MALE", respondentName: "والد ردشده", respondentRelation: "مادر" },
    });
    assert.ok(done.ok, JSON.stringify(done));
    const result = await db.connersResult.findUnique({ where: { id: done.resultId } });
    assert.ok(result);
  });
});
