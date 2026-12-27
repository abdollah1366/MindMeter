"use server";

/**
 * اکشن‌های سامانه کانرز: ساخت آزمودنی/جلسه توسط متخصص، پاسخ‌دهی پاسخ‌دهنده
 * (پیش‌نویس و تکمیل) و چرخه پیش‌نویس/تأیید تفسیر.
 * نمره‌گذاری فقط در سرور و با هسته قطعی (conners.server) انجام می‌شود.
 */

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireClinician, requireUser } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { workflowToken, workflowTokenHash } from "@/lib/workflow-token";
import { normalizeIranMobile } from "@/lib/validation";
import { sendTestLinkSms } from "@/lib/sms";
import { absoluteUrl } from "@/lib/site";
import { getTest } from "@/data/tests";
import {
  CONNERS_META,
  CONNERS_SLUGS,
  CONNERS_TIMEPOINTS,
  isConnersSlug,
  type ConnersDefinitionMeta,
  type ConnersRespondentType,
  type ConnersSlug,
} from "@/lib/conners/types";
import {
  clinicianCanAccessConnersSubject,
  completeConnersSessionCore,
  getApprovedClinicianProfile,
  getConnersGateState,
  hasCaarsSvLicensedFile,
  hasConnersLicensedFile,
  logConnersReview,
  normalizeConnersSex,
  parseConnersDate,
  type ConnersDemographicsInput,
} from "@/lib/conners/conners.server";
import { clinicianFullName } from "@/lib/clinicians";
import { buildDeterministicInterpretation } from "@/lib/conners/interpretation";
import { mchatAgeMonths } from "@/lib/mchat/scoring";
import { buildConnersLongitudinal } from "@/lib/conners/longitudinal";
import { compareParentTeacher } from "@/lib/conners/compare";
import type { ConnersScaleScore } from "@/lib/conners/scoring";

export type ConnersActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
  link?: string | null;
  link2?: string | null;
  sessionId?: string;
  resultId?: string;
};

function str(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}
function clamp(v: string, max: number): string {
  return v.slice(0, max);
}
function actorNameOf(user: { firstName?: string | null; lastName?: string | null; username?: string | null }): string {
  const full = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
  return full || user.username || "کاربر";
}
function fail(message: string): ConnersActionState {
  return { ok: false, error: message };
}

const EXPIRE_CHOICES = [24, 72, 168];

async function requireApprovedClinician() {
  return requireClinician();
}

async function assertSubjectAccess(
  userId: string,
  profileId: string,
  subject: { createdById: string; patientUserId: string | null },
): Promise<boolean> {
  return clinicianCanAccessConnersSubject(profileId, userId, subject);
}

async function createSessionRecord(args: {
  subjectId: string;
  slug: string;
  respondentUserId: string | null;
  respondentName: string | null;
  administrationMode: "IN_PERSON" | "REMOTE_LINK" | "SELF";
  expiresHours: number | null;
  timepoint: string;
  timepointLabel: string | null;
  interventionStartDate: Date | null;
  medicationNote: string | null;
  createdById: string;
  actorName: string;
}): Promise<{ sessionId: string; link: string | null }> {
  const meta = CONNERS_META[args.slug as ConnersSlug] as ConnersDefinitionMeta | undefined;
  let tokenHash: string | null = null;
  let plainToken: string | null = null;
  let expiresAt: Date | null = null;
  if (args.administrationMode === "REMOTE_LINK") {
    const t = workflowToken();
    plainToken = t.token;
    tokenHash = t.tokenHash;
    const hours = args.expiresHours && EXPIRE_CHOICES.includes(args.expiresHours) ? args.expiresHours : 72;
    expiresAt = new Date(Date.now() + hours * 3600_000);
  }
  const session = await db.connersSession.create({
    data: {
      subjectId: args.subjectId,
      testSlug: args.slug,
      respondentType: meta?.respondentType ?? "PARENT",
      respondentName: args.respondentName,
      respondentUserId: args.respondentUserId,
      tokenHash,
      expiresAt,
      status: "PENDING",
      administrationMode: args.administrationMode,
      timepoint: args.timepoint,
      timepointLabel: args.timepointLabel,
      interventionStartDate: args.interventionStartDate,
      medicationNote: args.medicationNote,
      createdById: args.createdById,
    },
    select: { id: true },
  });
  await logConnersReview(db, {
    sessionId: session.id,
    actorId: args.createdById,
    actorName: args.actorName,
    action: "CREATE",
    note: `${args.slug} · ${args.administrationMode}`,
  });
  await audit(args.createdById, "conners.session.create", {
    targetType: "ConnersSession",
    targetId: session.id,
    meta: { test: args.slug, mode: args.administrationMode },
  });
  return { sessionId: session.id, link: plainToken ? `/conners/session/${plainToken}` : null };
}

/**
 * ارسال پیامکی لینک جلسه کانرز به موبایل پاسخ‌دهنده (بدون نیاز به ثبت‌نام پاسخ‌دهنده).
 * فقط وقتی متخصص شماره وارد کرده باشد؛ خروجی متن کوتاه وضعیت برای نمایش کنار لینک است.
 */
async function sendConnersLinkSms(args: {
  clinicianUserId: string;
  sessionId: string;
  slug: string;
  phoneRaw: string;
  link: string | null;
}): Promise<string | null> {
  if (!args.link) return null;
  const raw = args.phoneRaw.trim();
  if (!raw) return null;
  const phone = normalizeIranMobile(raw.length <= 30 ? raw : "");
  if (!phone) return "شماره موبایل پاسخ‌دهنده معتبر نیست؛ پیامک ارسال نشد (لینک را کپی کنید).";
  const recentCount = await db.connersSession.count({
    where: { createdById: args.clinicianUserId, createdAt: { gt: new Date(Date.now() - 24 * 3600_000) } },
  });
  if (recentCount > 50) return "سقف ارسال روزانه لینک پیامکی رسیده است؛ لینک را دستی ارسال کنید.";
  const title = getTest(args.slug)?.title ?? args.slug;
  const clinician = await db.clinicianProfile.findUnique({
    where: { userId: args.clinicianUserId },
    select: { title: true, user: { select: { firstName: true, lastName: true } } },
  });
  const doctorName = (clinician ? clinicianFullName(clinician, clinician.user) : "") || "پزشک شما";
  const sent = await sendTestLinkSms(phone, {
    title,
    doctorName,
    url: absoluteUrl(args.link),
  });
  await audit(args.clinicianUserId, "conners.session.sms", {
    targetType: "ConnersSession",
    targetId: args.sessionId,
    meta: { test: args.slug, sent, phoneLast4: phone.slice(-4) },
  });
  return sent ? "پیامک لینک نیز برای پاسخ‌دهنده ارسال شد." : "پیامک ارسال نشد؛ لینک را کپی و ارسال کنید.";
}

function parseTimepoint(form: FormData): { timepoint: string; timepointLabel: string | null } | null {
  const timepoint = str(form, "timepoint") || "BASELINE";
  if (!CONNERS_TIMEPOINTS.some((t) => t.key === timepoint)) return null;
  const label = clamp(str(form, "timepointLabel"), 80) || null;
  if (timepoint === "CUSTOM" && (!label || label.length < 2)) return null;
  return { timepoint, timepointLabel: timepoint === "CUSTOM" ? label : null };
}

export async function createConnersSubjectAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const { user } = await requireApprovedClinician();
  try {
    const displayName = clamp(str(form, "displayName"), 80);
    if (displayName.length < 2) return fail("نام یا شناسه آزمودنی را وارد کنید.");
    const birthDate = parseConnersDate(str(form, "birthDate"));
    if (!birthDate) return fail("تاریخ تولد معتبر نیست.");
    const sex = normalizeConnersSex(str(form, "sex") || null);
    const grade = clamp(str(form, "grade"), 60) || null;
    let patientUserId: string | null = null;
    const phoneRaw = str(form, "patientPhone");
    if (phoneRaw) {
      const phone = normalizeIranMobile(phoneRaw);
      if (!phone) return fail("شماره موبایل مراجع معتبر نیست.");
      const found = await db.user.findUnique({ where: { phone }, select: { id: true } });
      if (found) patientUserId = found.id;
    }
    const subject = await db.connersSubject.create({
      data: { displayName, birthDate, sex, grade, patientUserId, createdById: user.id },
      select: { id: true },
    });
    await audit(user.id, "conners.subject.create", { targetType: "ConnersSubject", targetId: subject.id });
    redirect(`/panel/conners/${subject.id}`);
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("createConnersSubjectAction failed", error);
    return fail("ساخت آزمودنی انجام نشد.");
  }
}

export async function createConnersSessionAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const { user, profile } = await requireApprovedClinician();
  try {
    const subjectId = str(form, "subjectId");
    const slugRaw = str(form, "testSlug");
    if (!isConnersSlug(slugRaw) && slugRaw !== "m-chat-rf") return fail("فرم انتخاب‌شده معتبر نیست.");
    const meta = CONNERS_META[slugRaw as ConnersSlug] as ConnersDefinitionMeta | undefined;
    if (isConnersSlug(slugRaw) && !hasConnersLicensedFile(slugRaw)) {
      return fail("محتوای رسمی این فرم هنوز روی سرور ثبت نشده است (فایل گویه‌های دارای مجوز یافت نشد).");
    }
    const subject = await db.connersSubject.findUnique({ where: { id: subjectId } });
    if (!subject) return fail("آزمودنی یافت نشد.");
    if (!(await assertSubjectAccess(user.id, profile.id, subject))) return fail("به این آزمودنی دسترسی ندارید.");

    const tp = parseTimepoint(form);
    if (!tp) return fail("نقطه زمانی معتبر نیست.");
    const modeRaw = str(form, "administrationMode");
    const administrationMode = modeRaw === "IN_PERSON" ? "IN_PERSON" : "REMOTE_LINK";
    const expiresHours = Number(str(form, "expiresHours")) || 72;
    const respondentName = clamp(str(form, "respondentName"), 120) || null;

    let respondentUserId: string | null = null;
    if (meta?.respondentType === "TEACHER") {
      respondentUserId = null; // معلم فقط با لینک توکنی پاسخ می‌دهد
    } else {
      const uid = str(form, "respondentUserId");
      if (uid) {
        const u = await db.user.findUnique({ where: { id: uid }, select: { id: true } });
        if (!u) return fail("کاربر پاسخ‌دهنده یافت نشد.");
        respondentUserId = uid;
      }
    }

    const created = await createSessionRecord({
      subjectId: subject.id,
      slug: slugRaw,
      respondentUserId,
      respondentName,
      administrationMode: administrationMode as "IN_PERSON" | "REMOTE_LINK",
      expiresHours: administrationMode === "REMOTE_LINK" ? expiresHours : null,
      timepoint: tp.timepoint,
      timepointLabel: tp.timepointLabel,
      interventionStartDate: parseConnersDate(str(form, "interventionStartDate")),
      medicationNote: clamp(str(form, "medicationNote"), 1000) || null,
      createdById: user.id,
      actorName: actorNameOf(user),
    });
    const smsNote = await sendConnersLinkSms({
      clinicianUserId: user.id,
      sessionId: created.sessionId,
      slug: slugRaw,
      phoneRaw: str(form, "respondentPhone"),
      link: created.link,
    });
    return {
      ok: true,
      message: `${created.link ? "لینک پاسخ‌دهنده ساخته شد؛ آن را فقط یک‌بار مشاهده و کپی کنید." : "جلسه حضوری ساخته شد."}${smsNote ? ` ${smsNote}` : ""}`,
      link: created.link,
      sessionId: created.sessionId,
    };
  } catch (error) {
    console.error("createConnersSessionAction failed", error);
    return fail("ساخت جلسه انجام نشد.");
  }
}

export async function createConnersPairAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const { user, profile } = await requireApprovedClinician();
  try {
    const subjectId = str(form, "subjectId");
    const subject = await db.connersSubject.findUnique({ where: { id: subjectId } });
    if (!subject) return fail("آزمودنی یافت نشد.");
    if (!(await assertSubjectAccess(user.id, profile.id, subject))) return fail("به این آزمودنی دسترسی ندارید.");
    if (!hasConnersLicensedFile("conners-parent")) {
      return fail("محتوای رسمی فرم والدین هنوز روی سرور ثبت نشده است (فایل گویه‌های دارای مجوز یافت نشد).");
    }
    if (!hasConnersLicensedFile("conners-teacher")) {
      return fail("محتوای رسمی فرم معلمان هنوز روی سرور ثبت نشده است (فایل گویه‌های دارای مجوز یافت نشد).");
    }
    const tp = parseTimepoint(form);
    if (!tp) return fail("نقطه زمانی معتبر نیست.");
    const expiresHours = Number(str(form, "expiresHours")) || 72;
    const interventionStartDate = parseConnersDate(str(form, "interventionStartDate"));
    const medicationNote = clamp(str(form, "medicationNote"), 1000) || null;
    const common = {
      subjectId: subject.id,
      administrationMode: "REMOTE_LINK" as const,
      expiresHours,
      timepoint: tp.timepoint,
      timepointLabel: tp.timepointLabel,
      interventionStartDate,
      medicationNote,
      createdById: user.id,
      actorName: actorNameOf(user),
    };
    const parent = await createSessionRecord({
      ...common,
      slug: "conners-parent",
      respondentUserId: null,
      respondentName: clamp(str(form, "respondentNameParent"), 120) || null,
    });
    const teacher = await createSessionRecord({
      ...common,
      slug: "conners-teacher",
      respondentUserId: null,
      respondentName: clamp(str(form, "respondentNameTeacher"), 120) || null,
    });
    const parentSmsNote = await sendConnersLinkSms({
      clinicianUserId: user.id,
      sessionId: parent.sessionId,
      slug: "conners-parent",
      phoneRaw: str(form, "respondentPhoneParent"),
      link: parent.link,
    });
    const teacherSmsNote = await sendConnersLinkSms({
      clinicianUserId: user.id,
      sessionId: teacher.sessionId,
      slug: "conners-teacher",
      phoneRaw: str(form, "respondentPhoneTeacher"),
      link: teacher.link,
    });
    const smsNotes = [parentSmsNote && `والد: ${parentSmsNote}`, teacherSmsNote && `معلم: ${teacherSmsNote}`].filter(Boolean);
    return {
      ok: true,
      message: `هر دو لینک والد و معلم ساخته شد؛ هر لینک فقط یک‌بار نمایش داده می‌شود.${smsNotes.length ? ` ${smsNotes.join(" ")}` : ""}`,
      link: parent.link,
      link2: teacher.link,
      sessionId: parent.sessionId,
    };
  } catch (error) {
    console.error("createConnersPairAction failed", error);
    return fail("ساخت لینک‌های والد و معلم انجام نشد.");
  }
}

export async function cancelConnersSessionAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const { user, profile } = await requireApprovedClinician();
  try {
    const sessionId = str(form, "sessionId");
    const session = await db.connersSession.findUnique({
      where: { id: sessionId },
      include: { subject: true },
    });
    if (!session) return fail("جلسه یافت نشد.");
    if (!(await assertSubjectAccess(user.id, profile.id, session.subject))) return fail("به این جلسه دسترسی ندارید.");
    if (session.status === "COMPLETED") return fail("جلسه تکمیل شده و قابل لغو نیست.");
    await db.connersSession.update({ where: { id: session.id }, data: { status: "CANCELLED" } });
    await logConnersReview(db, {
      sessionId: session.id,
      actorId: user.id,
      actorName: actorNameOf(user),
      action: "CANCEL",
      note: clamp(str(form, "note"), 500) || null,
    });
    await audit(user.id, "conners.session.cancel", { targetType: "ConnersSession", targetId: session.id });
    return { ok: true, message: "جلسه لغو شد." };
  } catch (error) {
    console.error("cancelConnersSessionAction failed", error);
    return fail("لغو جلسه انجام نشد.");
  }
}

/** دسترسی پاسخ‌دهنده: توکن لینک یا کاربر واردشده‌ی منطبق */
export async function resolveConnersRespondentSession(sessionId: string, token: string | null, userId: string | null) {
  const session = await db.connersSession.findUnique({
    where: { id: sessionId },
    include: { subject: true },
  });
  if (!session) return null;
  if (token) {
    const hash = workflowTokenHash(token);
    if (!hash || session.tokenHash !== hash) return null;
    if (session.expiresAt && session.expiresAt.getTime() <= Date.now()) return null;
    return session;
  }
  if (!userId) return null;
  if (session.respondentUserId === userId || session.createdById === userId) return session;
  return null;
}

const DEMO_KEYS = [
  "subjectName",
  "birthDate",
  "sex",
  "grade",
  "respondentName",
  "respondentRelation",
  "teacherAcquaintance",
  "observationConditions",
  "adultEducation",
  "adultEmployment",
  "maritalStatus",
  "fieldOfStudy",
  "priorDiagnosis",
  "medicationStatus",
] as const;

function cleanDemographics(input: Record<string, unknown> | undefined | null): ConnersDemographicsInput {
  const out: ConnersDemographicsInput = {};
  if (!input || typeof input !== "object") return out;
  for (const key of DEMO_KEYS) {
    const v = input[key];
    if (typeof v === "string") (out as Record<string, unknown>)[key] = v.slice(0, 1000);
  }
  return out;
}

export type ConnersDraftInput = {
  sessionId: string;
  token?: string | null;
  answers: Record<string, unknown>;
  demographics?: Record<string, unknown>;
  currentIndex?: number;
};

export async function saveConnersDraftAction(input: ConnersDraftInput): Promise<{ ok: boolean; error?: string; updatedAt?: string }> {
  try {
    const user = await getCurrentUser();
    const session = await resolveConnersRespondentSession(input.sessionId, input.token ?? null, user?.id ?? null);
    if (!session) return { ok: false, error: "دسترسی به این جلسه ممکن نیست." };
    if (session.status === "COMPLETED" || session.status === "CANCELLED") return { ok: false, error: "این جلسه دیگر قابل ویرایش نیست." };
    if (session.expiresAt && session.expiresAt.getTime() <= Date.now()) return { ok: false, error: "مهلت این لینک به پایان رسیده است." };

    const test = getTest(session.testSlug);
    if (!test) return { ok: false, error: "تعریف آزمون یافت نشد." };
    const values = new Set(test.options.map((o) => o.value));
    const questionIds = new Set(test.questions.map((q) => q.id));
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(input.answers ?? {})) {
      if (questionIds.has(k) && typeof v === "number" && Number.isInteger(v) && values.has(v)) clean[k] = v;
    }
    const demographics = cleanDemographics(input.demographics);
    const currentIndex = Number.isInteger(input.currentIndex) ? Math.min(999, Math.max(0, input.currentIndex as number)) : 0;

    const draft = await db.connersResponseDraft.upsert({
      where: { sessionId: session.id },
      create: {
        sessionId: session.id,
        answersJson: JSON.stringify(clean),
        demographicsJson: JSON.stringify(demographics),
        currentIndex,
      },
      update: {
        answersJson: JSON.stringify(clean),
        demographicsJson: JSON.stringify(demographics),
        currentIndex,
      },
      select: { updatedAt: true },
    });
    if (session.status === "PENDING") {
      await db.connersSession.update({
        where: { id: session.id },
        data: { status: "IN_PROGRESS", startedAt: session.startedAt ?? new Date() },
      });
      await logConnersReview(db, {
        sessionId: session.id,
        actorId: user?.id ?? null,
        actorName: user ? actorNameOf(user) : session.respondentName ?? "پاسخ‌دهنده",
        action: "START",
      });
    }
    return { ok: true, updatedAt: draft.updatedAt.toISOString() };
  } catch (error) {
    console.error("saveConnersDraftAction failed", error);
    return { ok: false, error: "ذخیره پیش‌نویس انجام نشد." };
  }
}

export async function completeConnersSessionAction(input: {
  sessionId: string;
  token?: string | null;
  answers: Record<string, unknown>;
  demographics?: Record<string, unknown>;
}): Promise<{ ok: boolean; error?: string; resultId?: string }> {
  try {
    const user = await getCurrentUser();
    const session = await resolveConnersRespondentSession(input.sessionId, input.token ?? null, user?.id ?? null);
    if (!session) return { ok: false, error: "دسترسی به این جلسه ممکن نیست." };
    const result = await completeConnersSessionCore({
      sessionId: session.id,
      answers: input.answers ?? {},
      demographics: cleanDemographics(input.demographics),
      actorUserId: user?.id ?? session.respondentUserId ?? session.createdById,
      actorName: user ? actorNameOf(user) : session.respondentName ?? "پاسخ‌دهنده",
    });
    if (!result.ok) return { ok: false, error: result.error, ...(result.missingIds ? {} : {}) };
    return { ok: true, resultId: result.resultId };
  } catch (error) {
    console.error("completeConnersSessionAction failed", error);
    return { ok: false, error: "ثبت نتیجه انجام نشد." };
  }
}

/** ساخت جلسه خوداجرایی بزرگسال توسط کاربر واردشده (بدون متخصص) */
export async function createSelfConnersSessionAction(): Promise<ConnersActionState> {
  const user = await requireUser("/conners/adult");
  try {
    if (!hasCaarsSvLicensedFile()) return fail("محتوای رسمی آزمون بزرگسالان هنوز روی سرور ثبت نشده است.");
    const gate = await getConnersGateState("conners-adult");
    if (!gate.enabled) return fail("آزمون بزرگسالان در حال حاضر فعال نیست.");
    if (!user.birthDate) return fail("تاریخ تولد در پروفایل شما ثبت نشده است؛ ابتدا پروفایل را تکمیل کنید.");
    let subject = await db.connersSubject.findFirst({
      where: { patientUserId: user.id, createdById: user.id },
      orderBy: { createdAt: "desc" },
    });
    if (!subject) {
      subject = await db.connersSubject.create({
        data: {
          displayName: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || "خودم",
          birthDate: user.birthDate,
          sex: normalizeConnersSex(user.sex),
          grade: user.education ?? null,
          patientUserId: user.id,
          createdById: user.id,
        },
      });
    }
    const created = await createSessionRecord({
      subjectId: subject.id,
      slug: "conners-adult",
      respondentUserId: user.id,
      respondentName: actorNameOf(user),
      administrationMode: "SELF",
      expiresHours: null,
      timepoint: "BASELINE",
      timepointLabel: null,
      interventionStartDate: null,
      medicationNote: null,
      createdById: user.id,
      actorName: actorNameOf(user),
    });
    return { ok: true, sessionId: created.sessionId, message: "جلسه ساخته شد." };
  } catch (error) {
    console.error("createSelfConnersSessionAction failed", error);
    return fail("ساخت جلسه انجام نشد.");
  }
}

async function clinicianSessionOrThrow(sessionId: string) {
  const user = await getCurrentUser();
  if (!user) return null;
  const session = await db.connersSession.findUnique({
    where: { id: sessionId },
    include: { subject: true, result: true },
  });
  if (!session) return null;
  if (user.role === "ADMIN") return { user, session };
  const profile = await getApprovedClinicianProfile(user.id);
  if (!profile || profile.status !== "APPROVED") return null;
  const ok = await clinicianCanAccessConnersSubject(profile.id, user.id, session.subject);
  return ok ? { user, session } : null;
}

export async function generateConnersInterpretationAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const access = await clinicianSessionOrThrow(str(form, "sessionId"));
  if (!access) return fail("دسترسی به این جلسه ممکن نیست.");
  try {
    const { user, session } = access;
    if (!session.result) return fail("ابتدا جلسه را کامل کنید.");
    const existing = await db.connersInterpretation.findUnique({ where: { sessionId: session.id } });
    if (existing?.status === "APPROVED") return fail("تفسیر این نتیجه تأیید شده است و پیش‌نویس جدید ساخته نمی‌شود.");
    const scores = JSON.parse(session.result.scoresJson) as ConnersScaleScore[];

    // مقایسه والد–معلم فقط روی آخرین نتیجه هر دو نوع (نمره استاندارد)
    let comparisonRows: ReturnType<typeof compareParentTeacher> | null = null;
    const [latestParent, latestTeacher] = await Promise.all([
      db.connersResult.findFirst({ where: { subjectId: session.subjectId, respondentType: "PARENT" }, orderBy: { completedAt: "desc" } }),
      db.connersResult.findFirst({ where: { subjectId: session.subjectId, respondentType: "TEACHER" }, orderBy: { completedAt: "desc" } }),
    ]);
    if (latestParent && latestTeacher) {
      comparisonRows = compareParentTeacher(
        JSON.parse(latestParent.scoresJson) as ConnersScaleScore[],
        JSON.parse(latestTeacher.scoresJson) as ConnersScaleScore[],
      );
    }

    // خلاصه طولی نسبت به اجرای قبلی هم‌گروه
    let longitudinalSummary: string | null = null;
    const previous = await db.connersResult.findFirst({
      where: {
        subjectId: session.subjectId,
        testSlug: session.testSlug,
        respondentType: session.respondentType,
        completedAt: { lt: session.result.completedAt },
      },
      orderBy: { completedAt: "desc" },
      include: { session: { select: { timepoint: true, timepointLabel: true } } },
    });
    if (previous) {
      const built = buildConnersLongitudinal([
        {
          resultId: previous.id,
          sessionId: previous.sessionId,
          testSlug: previous.testSlug,
          respondentType: previous.respondentType,
          timepoint: previous.session.timepoint,
          definitionVersion: previous.definitionVersion,
          normSource: previous.normSource,
          completedAt: previous.completedAt,
          scales: JSON.parse(previous.scoresJson) as ConnersScaleScore[],
        },
        {
          resultId: session.result.id,
          sessionId: session.id,
          testSlug: session.testSlug,
          respondentType: session.respondentType,
          timepoint: session.timepoint,
          definitionVersion: session.result.definitionVersion,
          normSource: session.result.normSource,
          completedAt: session.result.completedAt,
          scales: scores,
        },
      ]);
      const points = built.groups[0]?.points ?? [];
      const last = points[points.length - 1];
      if (last?.deltaVsPrevious) {
        const changed = Object.entries(last.deltaVsPrevious.tDelta)
          .filter(([, v]) => v !== null)
          .map(([k, v]) => `${k}: ${v! > 0 ? "+" : ""}${v}`);
        longitudinalSummary = last.deltaVsPrevious.comparable
          ? `تغییر نمره استاندارد نسبت به اجرای قبلی: ${changed.join("، ") || "بدون تغییر قابل مقایسه"}.`
          : "اجرای قبلی با این اجرا هم‌نسخه/هم‌هنجار نیست؛ مقایسه طولی مستقیم انجام نشد.";
      }
    }

    const test = getTest(session.testSlug);
    const content = buildDeterministicInterpretation({
      testTitle: test?.title ?? session.testSlug,
      respondentType: session.respondentType as ConnersRespondentType,
      scores,
      licenseStatus: session.result.licenseStatus,
      complete: scores.every((s) => s.raw !== null),
      ageOutOfRange: session.subjectAgeYears === null || session.subjectAgeYears < (CONNERS_META[session.testSlug as ConnersSlug]?.ageMin ?? 0),
      comparisonRows,
      longitudinalSummary,
    });
    await db.connersInterpretation.upsert({
      where: { sessionId: session.id },
      create: { sessionId: session.id, status: "DRAFT", contentJson: JSON.stringify(content), createdById: user.id },
      update: { status: "DRAFT", contentJson: JSON.stringify(content), approvedById: null, approvedAt: null },
    });
    await logConnersReview(db, {
      sessionId: session.id,
      actorId: user.id,
      actorName: actorNameOf(user),
      action: "INTERPRETATION_GENERATE",
    });
    await audit(user.id, "conners.interpretation.generate", { targetType: "ConnersSession", targetId: session.id });
    return { ok: true, message: "پیش‌نویس تفسیر ساخته شد؛ پیش از تأیید آن را بازبینی و ویرایش کنید." };
  } catch (error) {
    console.error("generateConnersInterpretationAction failed", error);
    return fail("ساخت پیش‌نویس تفسیر انجام نشد.");
  }
}

export async function updateConnersInterpretationAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const access = await clinicianSessionOrThrow(str(form, "sessionId"));
  if (!access) return fail("دسترسی به این جلسه ممکن نیست.");
  try {
    const { user, session } = access;
    const summary = clamp(str(form, "summary"), 3000);
    if (summary.length < 10) return fail("خلاصه تفسیر کوتاه است.");
    const specialistNote = clamp(str(form, "specialistNote"), 2000) || null;
    const existing = await db.connersInterpretation.findUnique({ where: { sessionId: session.id } });
    if (!existing) return fail("ابتدا پیش‌نویس تفسیر بسازید.");
    if (existing.status === "APPROVED") return fail("تفسیر تأیید شده قابل ویرایش نیست.");
    const content = JSON.parse(existing.contentJson || "{}") as Record<string, unknown>;
    content.summary = summary;
    await db.connersInterpretation.update({
      where: { id: existing.id },
      data: { contentJson: JSON.stringify(content), specialistNote },
    });
    await audit(user.id, "conners.interpretation.update", { targetType: "ConnersSession", targetId: session.id });
    return { ok: true, message: "پیش‌نویس ذخیره شد." };
  } catch (error) {
    console.error("updateConnersInterpretationAction failed", error);
    return fail("ذخیره پیش‌نویس انجام نشد.");
  }
}

export async function approveConnersInterpretationAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const access = await clinicianSessionOrThrow(str(form, "sessionId"));
  if (!access) return fail("دسترسی به این جلسه ممکن نیست.");
  try {
    const { user, session } = access;
    const existing = await db.connersInterpretation.findUnique({ where: { sessionId: session.id } });
    if (!existing) return fail("پیش‌نویس تفسیری وجود ندارد.");
    if (existing.status === "APPROVED") return { ok: true, message: "این تفسیر قبلاً تأیید شده است." };
    await db.connersInterpretation.update({
      where: { id: existing.id },
      data: { status: "APPROVED", approvedById: user.id, approvedAt: new Date() },
    });
    await logConnersReview(db, {
      sessionId: session.id,
      actorId: user.id,
      actorName: actorNameOf(user),
      action: "INTERPRETATION_APPROVE",
    });
    await audit(user.id, "conners.interpretation.approve", { targetType: "ConnersSession", targetId: session.id });
    return { ok: true, message: "تفسیر تأیید شد و در گزارش نهایی نمایش داده می‌شود." };
  } catch (error) {
    console.error("approveConnersInterpretationAction failed", error);
    return fail("تأیید تفسیر انجام نشد.");
  }
}

/** ساخت جلسه خوداجرایی فرم والدین توسط والد واردشده (کودک آزمودنی جدید) */
export async function createSelfParentConnersSessionAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const user = await requireUser("/conners/parent/start");
  try {
    if (!hasConnersLicensedFile("conners-parent")) return fail("محتوای رسمی فرم والدین هنوز روی سرور ثبت نشده است.");
    const gate = await getConnersGateState("conners-parent");
    if (!gate.enabled) return fail("فرم والدین در حال حاضر فعال نیست.");
    const displayName = clamp(str(form, "childName"), 80);
    if (displayName.length < 2) return fail("نام کودک را وارد کنید.");
    const birthDate = parseConnersDate(str(form, "birthDate"));
    if (!birthDate) return fail("تاریخ تولد کودک معتبر نیست.");
    const sex = normalizeConnersSex(str(form, "sex") || null);
    const grade = clamp(str(form, "grade"), 60) || null;
    const subject = await db.connersSubject.create({
      data: { displayName, birthDate, sex, grade, patientUserId: null, createdById: user.id },
      select: { id: true },
    });
    const created = await createSessionRecord({
      subjectId: subject.id,
      slug: "conners-parent",
      respondentUserId: user.id,
      respondentName: actorNameOf(user),
      administrationMode: "SELF",
      expiresHours: null,
      timepoint: "BASELINE",
      timepointLabel: null,
      interventionStartDate: null,
      medicationNote: null,
      createdById: user.id,
      actorName: actorNameOf(user),
    });
    return { ok: true, sessionId: created.sessionId, message: "جلسه ساخته شد." };
  } catch (error) {
    console.error("createSelfParentConnersSessionAction failed", error);
    return fail("ساخت جلسه انجام نشد.");
  }
}

/** ساخت جلسه خوداجرایی M-CHAT-R/F توسط والد واردشده (کودک ۱۶ تا ۳۰ ماهه) */
export async function createSelfMchatSessionAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const user = await requireUser("/conners/mchat/start");
  try {
    const gate = await getConnersGateState("m-chat-rf");
    if (!gate.enabled) return fail("آزمون غربالگری اوتیسم در حال حاضر فعال نیست.");
    const displayName = clamp(str(form, "childName"), 80);
    if (displayName.length < 2) return fail("نام کودک را وارد کنید.");
    const birthDate = parseConnersDate(str(form, "birthDate"));
    if (!birthDate) return fail("تاریخ تولد کودک معتبر نیست.");
    const months = mchatAgeMonths(birthDate, new Date());
    if (months < 16 || months > 30) return fail("این آزمون برای کودکان ۱۶ تا ۳۰ ماهه است.");
    const sex = normalizeConnersSex(str(form, "sex") || null);
    const relation = clamp(str(form, "respondentRelation"), 80) || null;
    const subject = await db.connersSubject.create({
      data: { displayName, birthDate, sex, patientUserId: null, createdById: user.id },
      select: { id: true },
    });
    const created = await createSessionRecord({
      subjectId: subject.id,
      slug: "m-chat-rf",
      respondentUserId: user.id,
      respondentName: actorNameOf(user),
      administrationMode: "SELF",
      expiresHours: null,
      timepoint: "BASELINE",
      timepointLabel: null,
      interventionStartDate: null,
      medicationNote: null,
      createdById: user.id,
      actorName: actorNameOf(user),
    });
    if (relation) {
      await db.connersSession.update({ where: { id: created.sessionId }, data: { respondentRelation: relation } });
    }
    return { ok: true, sessionId: created.sessionId, message: "جلسه ساخته شد." };
  } catch (error) {
    console.error("createSelfMchatSessionAction failed", error);
    return fail("ساخت جلسه انجام نشد.");
  }
}

/** ثبت نتیجه مصاحبه پیگیری M-CHAT توسط متخصص (فقط گویه‌های دارای امتیاز یک) */
export async function saveMchatFollowUpAction(_prev: ConnersActionState, form: FormData): Promise<ConnersActionState> {
  const access = await clinicianSessionOrThrow(str(form, "sessionId"));
  if (!access) return fail("دسترسی به این جلسه ممکن نیست.");
  try {
    const { user, session } = access;
    if (session.testSlug !== "m-chat-rf" || !session.result) return fail("نتیجه غربالگری برای این جلسه یافت نشد.");
    const scoreObj = JSON.parse(session.result.scoresJson) as { elevatedItems?: number[] };
    const elevated = Array.isArray(scoreObj.elevatedItems) ? scoreObj.elevatedItems : [];
    if (!elevated.length) return fail("گویه نیازمند پیگیری وجود ندارد.");
    const answers: Record<string, string> = {};
    let failCount = 0;
    for (const itemId of elevated) {
      const v = str(form, `fu_${itemId}`).toUpperCase();
      if (v !== "PASS" && v !== "FAIL") {
        return fail("برای همه گویه‌های نیازمند پیگیری، نتیجه مصاحبه (قبول/رد) را مشخص کنید.");
      }
      answers[String(itemId)] = v;
      if (v === "FAIL") failCount += 1;
    }
    const finalStatus = failCount >= 2 ? "POSITIVE" : "NEGATIVE";
    const notes = clamp(str(form, "notes"), 2000) || null;
    await db.mchatFollowUp.upsert({
      where: { resultId: session.result.id },
      create: {
        resultId: session.result.id,
        answersJson: JSON.stringify(answers),
        score: failCount,
        finalStatus,
        notes,
        createdById: user.id,
      },
      update: { answersJson: JSON.stringify(answers), score: failCount, finalStatus, notes, createdById: user.id },
    });
    await logConnersReview(db, {
      sessionId: session.id,
      actorId: user.id,
      actorName: actorNameOf(user),
      action: "FOLLOWUP_SAVE",
      note: `score=${failCount} ${finalStatus}`,
    });
    await audit(user.id, "conners.followup.save", { targetType: "ConnersResult", targetId: session.result.id, meta: { score: failCount, finalStatus } });
    return {
      ok: true,
      message:
        finalStatus === "POSITIVE"
          ? "نتیجه نهایی مصاحبه: غربالگری مثبت — ارجاع برای ارزیابی تخصصی توصیه می‌شود."
          : "نتیجه نهایی مصاحبه: غربالگری منفی.",
    };
  } catch (error) {
    console.error("saveMchatFollowUpAction failed", error);
    return fail("ثبت مصاحبه پیگیری انجام نشد.");
  }
}
