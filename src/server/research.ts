"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/guards";
import { audit } from "@/lib/audit";
import { normalizeIranMobile } from "@/lib/validation";
import { requireStudyManager } from "@/lib/research-access";
import {
  DEFAULT_RESEARCH_PROTOCOL,
  RESEARCH_SCORING_VERSION,
  RESEARCH_SESSION_LABEL,
  isResearchTaskKey,
  normalizeProtocolConfig,
  validateProtocolConfig,
  type ResearchTaskKey,
} from "@/lib/research-types";
import { generateResearchPlan } from "@/lib/research-plan";
import { TRAINING_PROGRAM_CODE, TRAINING_SESSIONS_TOTAL, validateTrainingMetrics } from "@/lib/research-training";
import { abandonResearchRun, recomputeResearchRun } from "@/lib/research-run";

function back(path: string, params: Record<string, string> = {}): never {
  const query = new URLSearchParams(params).toString();
  const separator = path.includes("?") ? "&" : "?";
  redirect(query ? `${path}${separator}${query}` : path);
}

function trimmed(form: FormData, key: string, max = 500) {
  return String(form.get(key) ?? "").trim().slice(0, max);
}

async function findUserByIdentifier(identifier: string) {
  const raw = identifier.trim().replace(/^@/, "");
  if (!raw) return null;
  const phone = normalizeIranMobile(raw);
  return db.user.findFirst({
    where: { OR: [{ username: raw.toLowerCase() }, ...(phone ? [{ phone }] : [])] },
    select: { id: true, username: true, role: true },
  });
}

async function requireStudyCreator() {
  const user = await requireUser("/research/panel");
  if (user.role === "ADMIN") return user;
  const pi = await db.researchMember.findFirst({ where: { userId: user.id, role: "PI" }, select: { id: true } });
  if (!pi) redirect("/research/panel?error=" + encodeURIComponent("برای ساخت مطالعه باید مدیر پژوهش یا مدیر سایت باشید."));
  return user;
}

export async function createResearchStudy(form: FormData) {
  const user = await requireStudyCreator();
  const code = trimmed(form, "code", 30).toUpperCase();
  const title = trimmed(form, "title", 160);
  const description = trimmed(form, "description", 2000);
  if (!/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(code)) {
    back("/research/panel", { error: "کد مطالعه باید ۳ تا ۳۰ نویسه و شامل حروف لاتین، عدد یا خط تیره باشد." });
  }
  if (!title) back("/research/panel", { error: "عنوان مطالعه الزامی است." });
  if (await db.researchStudy.findUnique({ where: { code } })) {
    back("/research/panel", { error: "کد مطالعه تکراری است." });
  }
  const study = await db.researchStudy.create({
    data: {
      code,
      title,
      description,
      status: "DRAFT",
      collectionEnabled: false,
      blindMode: true,
      participantScoreVisible: false,
      members: { create: { userId: user.id, role: "PI", canViewGroup: true } },
      protocols: {
        create: {
          version: 1,
          status: "DRAFT",
          configJson: JSON.stringify(DEFAULT_RESEARCH_PROTOCOL),
          scoringVersion: RESEARCH_SCORING_VERSION,
        },
      },
    },
  });
  await audit(user.id, "research.study.create", { targetType: "ResearchStudy", targetId: study.id });
  revalidatePath("/research/panel");
  back(`/research/panel/studies/${study.id}`, { ok: "مطالعه ایجاد شد. پیش از فعال‌سازی جمع‌آوری، پروتکل را بازبینی و فعال کنید." });
}

export async function updateResearchStudy(form: FormData) {
  const studyId = trimmed(form, "studyId", 60);
  const { user } = await requireStudyManager(studyId);
  const title = trimmed(form, "title", 160);
  const description = trimmed(form, "description", 2000);
  const status = trimmed(form, "status", 20) || "DRAFT";
  const blindMode = form.get("blindMode") === "on";
  const collectionEnabled = form.get("collectionEnabled") === "on";
  const participantScoreVisible = form.get("participantScoreVisible") === "on";
  if (!title) back(`/research/panel/studies/${studyId}`, { error: "عنوان مطالعه الزامی است." });
  if (!["DRAFT", "ACTIVE", "PAUSED", "CLOSED"].includes(status)) {
    back(`/research/panel/studies/${studyId}`, { error: "وضعیت مطالعه نامعتبر است." });
  }
  if (collectionEnabled) {
    const active = await db.researchProtocolVersion.findFirst({ where: { studyId, status: "ACTIVE" } });
    if (!active) {
      back(`/research/panel/studies/${studyId}`, { error: "بدون نسخه‌ی پروتکل فعال نمی‌توان جمع‌آوری رسمی را فعال کرد." });
    }
  }
  await db.researchStudy.update({
    where: { id: studyId },
    data: { title, description, status, blindMode, collectionEnabled, participantScoreVisible },
  });
  await audit(user.id, "research.study.update", {
    targetType: "ResearchStudy",
    targetId: studyId,
    meta: { collectionEnabled, blindMode, participantScoreVisible, status },
  });
  revalidatePath(`/research/panel/studies/${studyId}`);
  revalidatePath("/research/panel");
  back(`/research/panel/studies/${studyId}`, {
    ok: collectionEnabled ? "تنظیمات ذخیره شد؛ جمع‌آوری رسمی فعال است." : "تنظیمات ذخیره شد؛ جمع‌آوری رسمی خاموش است.",
  });
}

export async function addResearchMember(form: FormData) {
  const studyId = trimmed(form, "studyId", 60);
  const { user } = await requireStudyManager(studyId);
  const identifier = trimmed(form, "identifier", 120);
  const role = trimmed(form, "role", 20);
  if (!["PI", "RESEARCHER", "BLIND_ASSESSOR"].includes(role)) {
    back(`/research/panel/studies/${studyId}`, { error: "نقش پژوهش نامعتبر است." });
  }
  const target = await findUserByIdentifier(identifier);
  if (!target) back(`/research/panel/studies/${studyId}`, { error: "کاربری با این نام کاربری یا موبایل یافت نشد." });
  const canViewGroup = role === "BLIND_ASSESSOR" ? false : form.get("canViewGroup") === "on";
  await db.researchMember.upsert({
    where: { studyId_userId: { studyId, userId: target.id } },
    update: { role, canViewGroup },
    create: { studyId, userId: target.id, role, canViewGroup },
  });
  await audit(user.id, "research.member.add", {
    targetType: "ResearchMember",
    targetId: target.id,
    meta: { studyId, role, canViewGroup },
  });
  revalidatePath(`/research/panel/studies/${studyId}`);
  back(`/research/panel/studies/${studyId}`, { ok: "عضو پژوهش ذخیره شد." });
}

export async function saveResearchProtocol(form: FormData) {
  const studyId = trimmed(form, "studyId", 60);
  const { user } = await requireStudyManager(studyId);
  const raw = trimmed(form, "configJson", 60_000) || JSON.stringify(DEFAULT_RESEARCH_PROTOCOL);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    back(`/research/panel/studies/${studyId}`, { error: "تنظیمات پروتکل JSON معتبر نیست." });
  }
  const validation = validateProtocolConfig(parsed);
  if (!validation.ok) {
    back(`/research/panel/studies/${studyId}`, { error: validation.errors.join(" ") });
  }
  const activate = form.get("activate") === "on";
  const max = await db.researchProtocolVersion.aggregate({ where: { studyId }, _max: { version: true } });
  const version = (max._max.version ?? 0) + 1;
  await db.$transaction(async (tx) => {
    if (activate) {
      await tx.researchProtocolVersion.updateMany({ where: { studyId, status: "ACTIVE" }, data: { status: "ARCHIVED" } });
    }
    await tx.researchProtocolVersion.create({
      data: {
        studyId,
        version,
        status: activate ? "ACTIVE" : "DRAFT",
        configJson: JSON.stringify(validation.config),
        scoringVersion: RESEARCH_SCORING_VERSION,
        activatedAt: activate ? new Date() : null,
      },
    });
  });
  await audit(user.id, "research.protocol.save", {
    targetType: "ResearchProtocolVersion",
    targetId: studyId,
    meta: { version, activate },
  });
  revalidatePath(`/research/panel/studies/${studyId}`);
  back(`/research/panel/studies/${studyId}`, { ok: `نسخه‌ی ${version} پروتکل ثبت شد${activate ? " و فعال است" : ""}.` });
}

export async function activateResearchProtocol(form: FormData) {
  const studyId = trimmed(form, "studyId", 60);
  const protocolId = trimmed(form, "protocolId", 60);
  const { user } = await requireStudyManager(studyId);
  const protocol = await db.researchProtocolVersion.findFirst({ where: { id: protocolId, studyId } });
  if (!protocol) back(`/research/panel/studies/${studyId}`, { error: "نسخه‌ی پروتکل یافت نشد." });
  await db.$transaction([
    db.researchProtocolVersion.updateMany({ where: { studyId, status: "ACTIVE" }, data: { status: "ARCHIVED" } }),
    db.researchProtocolVersion.update({
      where: { id: protocolId },
      data: { status: "ACTIVE", activatedAt: new Date() },
    }),
  ]);
  await audit(user.id, "research.protocol.activate", { targetType: "ResearchProtocolVersion", targetId: protocolId });
  revalidatePath(`/research/panel/studies/${studyId}`);
  back(`/research/panel/studies/${studyId}`, { ok: `نسخه‌ی ${protocol.version} فعال شد.` });
}

export async function createResearchParticipant(form: FormData) {
  const studyId = trimmed(form, "studyId", 60);
  const { user } = await requireStudyManager(studyId);
  const identifier = trimmed(form, "identifier", 120);
  const researchCode = trimmed(form, "researchCode", 60);
  const groupCode = trimmed(form, "groupCode", 40) || null;
  if (!/^[\p{L}\p{N}_-]{2,60}$/u.test(researchCode)) {
    back(`/research/panel/studies/${studyId}`, { error: "کد پژوهشی باید ۲ تا ۶۰ نویسه و بدون فاصله باشد." });
  }
  const target = await findUserByIdentifier(identifier);
  if (!target) back(`/research/panel/studies/${studyId}`, { error: "کاربری با این نام کاربری یا موبایل یافت نشد." });
  const duplicate = await db.researchParticipant.findFirst({
    where: { studyId, OR: [{ researchCode }, { userId: target.id }] },
    select: { id: true },
  });
  if (duplicate) back(`/research/panel/studies/${studyId}`, { error: "این کاربر یا کد پژوهشی قبلاً به مطالعه اضافه شده است." });
  const participant = await db.researchParticipant.create({
    data: { studyId, userId: target.id, researchCode, groupCode },
  });
  await audit(user.id, "research.participant.create", {
    targetType: "ResearchParticipant",
    targetId: participant.id,
    meta: { studyId, researchCode },
  });
  revalidatePath(`/research/panel/studies/${studyId}`);
  back(`/research/panel/studies/${studyId}`, { ok: "شرکت‌کننده به مطالعه اضافه شد." });
}

export async function setParticipantGroup(form: FormData) {
  const participantId = trimmed(form, "participantId", 60);
  const participant = await db.researchParticipant.findUnique({ where: { id: participantId } });
  if (!participant) back("/research/panel", { error: "شرکت‌کننده یافت نشد." });
  const { user } = await requireStudyManager(participant.studyId);
  const groupCode = trimmed(form, "groupCode", 40) || null;
  await db.researchParticipant.update({ where: { id: participantId }, data: { groupCode } });
  await audit(user.id, "research.participant.create", {
    targetType: "ResearchParticipant",
    targetId: participantId,
    meta: { groupCode },
  });
  revalidatePath(`/research/panel/studies/${participant.studyId}`);
  back(`/research/panel/studies/${participant.studyId}`, { ok: "تخصیص گروه ذخیره شد." });
}

export async function setInterventionDate(form: FormData) {
  const participantId = trimmed(form, "participantId", 60);
  const participant = await db.researchParticipant.findUnique({ where: { id: participantId } });
  if (!participant) back("/research/panel", { error: "شرکت‌کننده یافت نشد." });
  const { user } = await requireStudyManager(participant.studyId);
  const raw = trimmed(form, "lastInterventionAt", 40);
  const date = raw ? new Date(raw) : null;
  if (raw && (!date || Number.isNaN(date.getTime()))) {
    back(`/research/panel/studies/${participant.studyId}`, { error: "تاریخ آخرین جلسه‌ی مداخله معتبر نیست." });
  }
  await db.researchParticipant.update({
    where: { id: participantId },
    data: { lastInterventionAt: date },
  });
  await audit(user.id, "research.participant.create", {
    targetType: "ResearchParticipant",
    targetId: participantId,
    meta: { lastInterventionAt: date?.toISOString() ?? null },
  });
  revalidatePath(`/research/panel/studies/${participant.studyId}`);
  back(`/research/panel/studies/${participant.studyId}`, { ok: "تاریخ مداخله ذخیره شد." });
}

export async function createResearchSession(form: FormData) {
  const participantId = trimmed(form, "participantId", 60);
  const participant = await db.researchParticipant.findUnique({ where: { id: participantId } });
  if (!participant) back("/research/panel", { error: "شرکت‌کننده یافت نشد." });
  const { user } = await requireStudyManager(participant.studyId);
  const label = trimmed(form, "label", 20);
  const sequenceRaw = Number(trimmed(form, "sequence", 6) || "1");
  const sequence = Number.isInteger(sequenceRaw) && sequenceRaw > 0 && sequenceRaw <= 100 ? sequenceRaw : 1;
  const scheduledRaw = trimmed(form, "scheduledAt", 40);
  const scheduledAt = scheduledRaw ? new Date(scheduledRaw) : null;
  if (!(label in RESEARCH_SESSION_LABEL)) {
    back(`/research/panel/studies/${participant.studyId}`, { error: "نوع نوبت ارزیابی نامعتبر است." });
  }
  if (scheduledAt && Number.isNaN(scheduledAt.getTime())) {
    back(`/research/panel/studies/${participant.studyId}`, { error: "تاریخ نوبت معتبر نیست." });
  }
  const duplicate = await db.researchSession.findFirst({ where: { participantId, label, sequence }, select: { id: true } });
  if (duplicate) {
    back(`/research/panel/studies/${participant.studyId}`, { error: "این نوبت با همین شماره قبلاً ثبت شده است." });
  }
  const session = await db.researchSession.create({
    data: { studyId: participant.studyId, participantId, label, sequence, scheduledAt, status: "SCHEDULED" },
  });
  await audit(user.id, "research.session.create", { targetType: "ResearchSession", targetId: session.id });
  revalidatePath(`/research/panel/studies/${participant.studyId}`);
  back(`/research/panel/studies/${participant.studyId}`, { ok: "نوبت ارزیابی ایجاد شد." });
}

export async function assignResearchTasks(form: FormData) {
  const sessionId = trimmed(form, "sessionId", 60);
  const session = await db.researchSession.findUnique({
    where: { id: sessionId },
    include: { participant: true },
  });
  if (!session) back("/research/panel", { error: "نوبت ارزیابی یافت نشد." });
  const { user } = await requireStudyManager(session.studyId);
  const active = await db.researchProtocolVersion.findFirst({
    where: { studyId: session.studyId, status: "ACTIVE" },
    orderBy: { version: "desc" },
  });
  if (!active) back(`/research/panel/studies/${session.studyId}`, { error: "نسخه‌ی پروتکل فعال وجود ندارد." });
  const config = normalizeProtocolConfig(JSON.parse(active.configJson));
  const requested = [...new Set(form.getAll("taskKeys").map(String).filter(isResearchTaskKey))];
  const allowed = requested.filter((key) => config.taskOrder.includes(key));
  if (!allowed.length) back(`/research/panel/studies/${session.studyId}`, { error: "حداقل یک تکلیف معتبر انتخاب کنید." });
  for (const [index, taskKey] of allowed.entries()) {
    const existing = await db.researchAssignment.findFirst({ where: { sessionId, taskKey } });
    if (existing) {
      await db.researchAssignment.update({ where: { id: existing.id }, data: { order: index } });
    } else {
      await db.researchAssignment.create({
        data: { studyId: session.studyId, participantId: session.participantId, sessionId, kind: "ASSESSMENT", taskKey, order: index },
      });
    }
  }
  await audit(user.id, "research.assignment.create", {
    targetType: "ResearchSession",
    targetId: sessionId,
    meta: { tasks: allowed },
  });
  revalidatePath(`/research/panel/studies/${session.studyId}`);
  back(`/research/panel/studies/${session.studyId}`, { ok: "تکالیف ارزیابی برای این نوبت ثبت شد." });
}

export async function assignTrainingHook(form: FormData) {
  const participantId = trimmed(form, "participantId", 60);
  const participant = await db.researchParticipant.findUnique({ where: { id: participantId } });
  if (!participant) back("/research/panel", { error: "شرکت‌کننده یافت نشد." });
  const { user } = await requireStudyManager(participant.studyId);
  const programCode = trimmed(form, "programCode", 60);
  const sessionNoRaw = Number(trimmed(form, "sessionNo", 6) || "1");
  if (!programCode || !Number.isInteger(sessionNoRaw) || sessionNoRaw < 1 || sessionNoRaw > 1000) {
    back(`/research/panel/studies/${participant.studyId}`, { error: "کد برنامه و شماره جلسه‌ی تمرین معتبر نیست." });
  }
  const existing = await db.researchAssignment.findFirst({
    where: { participantId, kind: "TRAINING", programCode, sessionNo: sessionNoRaw },
  });
  if (!existing) {
    await db.researchAssignment.create({
      data: {
        studyId: participant.studyId,
        participantId,
        kind: "TRAINING",
        taskKey: programCode,
        programCode,
        sessionNo: sessionNoRaw,
        order: 0,
        status: "ASSIGNED",
      },
    });
  }
  await audit(user.id, "research.training.assign", {
    targetType: "ResearchParticipant",
    targetId: participantId,
    meta: { programCode, sessionNo: sessionNoRaw },
  });
  revalidatePath(`/research/panel/studies/${participant.studyId}`);
  back(`/research/panel/studies/${participant.studyId}`, {
    ok: "اتصال تمرین ثبت شد.",
  });
}

/** ثبت برنامه‌ی کامل توانبخشی شناختی: ۱۲ جلسه‌ی متوالی (هر جلسه یک تخصیص TRAINING). */
export async function assignTrainingProgram(form: FormData) {
  const participantId = trimmed(form, "participantId", 60);
  const participant = await db.researchParticipant.findUnique({ where: { id: participantId } });
  if (!participant) back("/research/panel", { error: "شرکت‌کننده یافت نشد." });
  const { user } = await requireStudyManager(participant.studyId);
  let created = 0;
  for (let sessionNo = 1; sessionNo <= TRAINING_SESSIONS_TOTAL; sessionNo++) {
    const existing = await db.researchAssignment.findFirst({
      where: { participantId, kind: "TRAINING", programCode: TRAINING_PROGRAM_CODE, sessionNo },
      select: { id: true },
    });
    if (!existing) {
      await db.researchAssignment.create({
        data: {
          studyId: participant.studyId,
          participantId,
          kind: "TRAINING",
          taskKey: TRAINING_PROGRAM_CODE,
          programCode: TRAINING_PROGRAM_CODE,
          sessionNo,
          order: sessionNo,
          status: "ASSIGNED",
        },
      });
      created++;
    }
  }
  await audit(user.id, "research.training.assign", {
    targetType: "ResearchParticipant",
    targetId: participantId,
    meta: { programCode: TRAINING_PROGRAM_CODE, sessions: TRAINING_SESSIONS_TOTAL, created },
  });
  revalidatePath(`/research/panel/studies/${participant.studyId}`);
  back(`/research/panel/studies/${participant.studyId}`, {
    ok: `برنامه‌ی تمرین شناختی ثبت شد؛ ${created} جلسه‌ی جدید افزوده شد (مجموع ${TRAINING_SESSIONS_TOTAL} جلسه).`,
  });
}

export async function startTrainingSession(form: FormData) {
  const assignmentId = trimmed(form, "assignmentId", 60);
  const user = await requireUser("/research");
  const assignment = await db.researchAssignment.findUnique({
    where: { id: assignmentId },
    include: { participant: true },
  });
  if (!assignment || assignment.kind !== "TRAINING") {
    redirect("/research?error=" + encodeURIComponent("جلسه‌ی تمرین یافت نشد."));
  }
  if (assignment.participant.userId !== user.id && user.role !== "ADMIN") {
    redirect("/research?error=" + encodeURIComponent("این جلسه به حساب شما مربوط نیست."));
  }
  if (assignment.status === "COMPLETED") {
    back("/research", { error: "این جلسه‌ی تمرین قبلاً تکمیل شده است." });
  }
  if (assignment.status !== "IN_PROGRESS") {
    await db.researchAssignment.update({
      where: { id: assignmentId },
      data: { status: "IN_PROGRESS", startedAt: new Date(), completedAt: null, scoreMain: null },
    });
    await audit(user.id, "research.training.start", { targetType: "ResearchAssignment", targetId: assignmentId });
  }
  revalidatePath("/research");
  redirect(`/research/training/${assignmentId}`);
}

export async function completeTrainingSession(form: FormData) {
  const assignmentId = trimmed(form, "assignmentId", 60);
  const user = await requireUser("/research");
  const assignment = await db.researchAssignment.findUnique({
    where: { id: assignmentId },
    include: { participant: true },
  });
  if (!assignment || assignment.kind !== "TRAINING") {
    redirect("/research?error=" + encodeURIComponent("جلسه‌ی تمرین یافت نشد."));
  }
  if (assignment.participant.userId !== user.id && user.role !== "ADMIN") {
    redirect("/research?error=" + encodeURIComponent("این جلسه به حساب شما مربوط نیست."));
  }
  if (assignment.status !== "IN_PROGRESS") {
    back("/research", { error: "این جلسه در حال اجرا نیست و قابل تکمیل نیست." });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed(form, "metricsJson", 60_000));
  } catch {
    back("/research", { error: "داده‌ی نتیجه‌ی تمرین معتبر نیست." });
  }
  const validation = validateTrainingMetrics(parsed);
  if (!validation.ok) {
    back("/research", { error: "داده‌ی نتیجه‌ی تمرین با ساختار مورد انتظار همخوان نیست." });
  }
  await db.researchAssignment.update({
    where: { id: assignmentId },
    data: {
      status: "COMPLETED",
      scoreMain: validation.score,
      metricsJson: JSON.stringify(validation.metrics),
      completedAt: new Date(),
    },
  });
  await audit(user.id, "research.training.complete", {
    targetType: "ResearchAssignment",
    targetId: assignmentId,
    meta: { score: validation.score },
  });
  revalidatePath("/research");
  back("/research", { ok: "جلسه‌ی تمرین شناختی تکمیل و ثبت شد. آفرین!" });
}

export async function startResearchRun(form: FormData) {
  const assignmentId = trimmed(form, "assignmentId", 60);
  const user = await requireUser("/research");
  const assignment = await db.researchAssignment.findUnique({
    where: { id: assignmentId },
    include: { participant: true, study: true, session: true },
  });
  if (!assignment) redirect("/research?error=" + encodeURIComponent("تخصیص آزمون یافت نشد."));
  const isAdmin = user.role === "ADMIN";
  if (!isAdmin && assignment.participant.userId !== user.id) {
    redirect("/research?error=" + encodeURIComponent("این تخصیص به حساب شما مربوط نیست."));
  }
  const sessionPath = assignment.sessionId ? `/research/session/${assignment.sessionId}` : "/research";
  if (assignment.kind !== "ASSESSMENT") back(sessionPath, { error: "این فعالیت از نوع تمرین است و در نسخه‌ی فعلی اجرا نمی‌شود." });
  if (!assignment.study.collectionEnabled && !isAdmin) {
    back(sessionPath, { error: "جمع‌آوری رسمی این مطالعه هنوز در پنل محقق فعال نشده است." });
  }
  if (!isResearchTaskKey(assignment.taskKey)) back(sessionPath, { error: "نوع آزمون نامعتبر است." });
  const protocol = await db.researchProtocolVersion.findFirst({
    where: { studyId: assignment.studyId, status: "ACTIVE" },
    orderBy: { version: "desc" },
  });
  if (!protocol) back(sessionPath, { error: "نسخه‌ی پروتکل فعال برای این مطالعه وجود ندارد." });
  const config = normalizeProtocolConfig(JSON.parse(protocol.configJson));
  const taskKey = assignment.taskKey as ResearchTaskKey;
  if (!config.taskOrder.includes(taskKey)) back(sessionPath, { error: "این آزمون در پروتکل فعال نیست." });

  // اجرای در حال اجرای قبلی رها می‌شود؛ ادامه در میانه‌ی کوشش مجاز نیست.
  const running = await db.researchRun.findMany({ where: { assignmentId, status: "RUNNING" }, select: { id: true } });
  for (const item of running) {
    await abandonResearchRun(item.id, "شروع اجرای جدید پیش از تکمیل اجرای قبلی");
  }

  const seed = randomBytes(16).toString("hex");
  const plan = generateResearchPlan(taskKey, config, seed);
  const run = await db.researchRun.create({
    data: {
      studyId: assignment.studyId,
      participantId: assignment.participantId,
      sessionId: assignment.sessionId,
      assignmentId,
      taskKey,
      protocolVersionId: protocol.id,
      protocolSnapshot: JSON.stringify(config),
      scoringVersion: protocol.scoringVersion,
      seed,
      planJson: JSON.stringify(plan),
      status: "RUNNING",
      deviceType: "",
      inputType: "",
    },
  });
  await db.$transaction([
    db.researchAssignment.update({ where: { id: assignmentId }, data: { status: "IN_PROGRESS", completedAt: null } }),
    ...(assignment.sessionId
      ? [
          db.researchSession.update({
            where: { id: assignment.sessionId },
            data: { status: "IN_PROGRESS", startedAt: assignment.session?.startedAt ?? new Date() },
          }),
        ]
      : []),
  ]);
  await audit(user.id, "research.run.start", {
    targetType: "ResearchRun",
    targetId: run.id,
    meta: { taskKey, protocolVersion: protocol.version, adminTest: isAdmin && assignment.participant.userId !== user.id },
  });
  revalidatePath(sessionPath);
  redirect(`/research/run/${run.id}`);
}

export async function abandonResearchRunAction(form: FormData) {
  const runId = trimmed(form, "runId", 60);
  const run = await db.researchRun.findUnique({ where: { id: runId }, include: { participant: true } });
  if (!run) redirect("/research");
  const user = await requireUser("/research");
  if (run.participant.userId !== user.id && user.role !== "ADMIN") redirect("/research");
  await abandonResearchRun(runId, trimmed(form, "reason", 300) || "رها شدن اجرا توسط کاربر");
  await audit(user.id, "research.run.abandon", { targetType: "ResearchRun", targetId: runId });
  revalidatePath(run.sessionId ? `/research/session/${run.sessionId}` : "/research");
  redirect(run.sessionId ? `/research/session/${run.sessionId}` : "/research");
}

export async function selectResearchRun(form: FormData) {
  const runId = trimmed(form, "runId", 60);
  const selected = form.get("selected") !== "false";
  const run = await db.researchRun.findUnique({ where: { id: runId } });
  if (!run) back("/research/panel", { error: "اجرا یافت نشد." });
  const { user } = await requireStudyManager(run.studyId);
  if (selected && run.status !== "COMPLETED") {
    back(`/research/panel?studyId=${run.studyId}`, { error: "فقط اجرای تکمیل‌شده را می‌توان برای تحلیل انتخاب کرد." });
  }
  if (selected) {
    await db.$transaction([
      db.researchRun.updateMany({
        where: {
          participantId: run.participantId,
          sessionId: run.sessionId,
          taskKey: run.taskKey,
          id: { not: run.id },
        },
        data: { selectedForAnalysis: false },
      }),
      db.researchRun.update({ where: { id: run.id }, data: { selectedForAnalysis: true } }),
    ]);
  } else {
    await db.researchRun.update({ where: { id: run.id }, data: { selectedForAnalysis: false } });
  }
  await audit(user.id, "research.run.select", {
    targetType: "ResearchRun",
    targetId: runId,
    meta: { selected, taskKey: run.taskKey },
  });
  revalidatePath("/research/panel");
  back(`/research/panel?studyId=${run.studyId}`, { ok: selected ? "اجرای منتخب تحلیل ثبت شد." : "انتخاب اجرا برداشته شد." });
}

export async function markResearchRunIncomplete(form: FormData) {
  const runId = trimmed(form, "runId", 60);
  const run = await db.researchRun.findUnique({ where: { id: runId } });
  if (!run) back("/research/panel", { error: "اجرا یافت نشد." });
  const { user } = await requireStudyManager(run.studyId);
  const reason = trimmed(form, "reason", 300) || "علامت‌گذاری دستی محقق";
  await db.$transaction([
    db.researchRun.update({
      where: { id: runId },
      data: { status: "INCOMPLETE", selectedForAnalysis: false, abandonReason: reason, completedAt: new Date() },
    }),
    db.researchAssignment.update({ where: { id: run.assignmentId }, data: { status: "INCOMPLETE" } }),
  ]);
  await audit(user.id, "research.run.incomplete", { targetType: "ResearchRun", targetId: runId, meta: { reason } });
  revalidatePath("/research/panel");
  back(`/research/panel?studyId=${run.studyId}`, { ok: "اجرا ناتمام علامت‌گذاری شد." });
}

export async function recomputeResearchRunAction(form: FormData) {
  const runId = trimmed(form, "runId", 60);
  const run = await db.researchRun.findUnique({ where: { id: runId } });
  if (!run) back("/research/panel", { error: "اجرا یافت نشد." });
  const { user } = await requireStudyManager(run.studyId);
  const result = await recomputeResearchRun(runId);
  await audit(user.id, "research.run.recompute", { targetType: "ResearchRun", targetId: runId });
  revalidatePath("/research/panel");
  back(`/research/panel?studyId=${run.studyId}`, {
    ok: result.ok ? "نمره از داده‌ی خام دوباره محاسبه شد." : "محاسبه‌ی مجدد ممکن نشد.",
  });
}
