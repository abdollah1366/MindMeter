import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatTehran } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";
import JalaliDatePicker from "@/components/JalaliDatePicker";
import { requireStudyViewer } from "@/lib/research-access";
import {
  DEFAULT_RESEARCH_PROTOCOL,
  RESEARCH_MEMBER_ROLE,
  RESEARCH_QUALITY_LABEL,
  RESEARCH_RUN_STATUS_LABEL,
  RESEARCH_SCORING_VERSION,
  RESEARCH_SESSION_LABEL,
  RESEARCH_SESSION_STATUS_LABEL,
  normalizeProtocolConfig,
  researchTaskLabel,
  researchTaskShort,
} from "@/lib/research-types";
import {
  activateResearchProtocol,
  addResearchMember,
  assignResearchTasks,
  assignTrainingHook,
  assignTrainingProgram,
  createResearchParticipant,
  createResearchSession,
  saveResearchProtocol,
  setInterventionDate,
  setParticipantGroup,
  updateResearchStudy,
} from "@/server/research";

export const metadata: Metadata = { title: "مدیریت مطالعه‌ی پژوهش", robots: { index: false, follow: false } };

function prettyConfig(json: string) {
  try {
    return JSON.stringify(JSON.parse(json), null, 2);
  } catch {
    return JSON.stringify(DEFAULT_RESEARCH_PROTOCOL, null, 2);
  }
}

function userLabel(user: { username: string | null; phone: string | null; firstName: string | null; lastName: string | null }) {
  return [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || user.phone || "کاربر";
}

export default async function ResearchStudyPage({
  params,
  searchParams,
}: {
  params: Promise<{ studyId: string }>;
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const { studyId } = await params;
  const { error, ok } = await searchParams;
  const access = await requireStudyViewer(studyId);
  const study = await db.researchStudy.findUnique({
    where: { id: studyId },
    include: {
      members: { include: { user: { select: { username: true, phone: true, firstName: true, lastName: true } } }, orderBy: { createdAt: "asc" } },
      protocols: { orderBy: { version: "desc" } },
      participants: {
        include: {
          user: { select: { username: true, phone: true, firstName: true, lastName: true } },
          sessions: {
            orderBy: [{ sequence: "asc" }],
            include: {
              assignments: {
                orderBy: { order: "asc" },
                include: {
                  runs: {
                    orderBy: { startedAt: "desc" },
                    take: 3,
                    select: { id: true, status: true, qualityStatus: true, selectedForAnalysis: true, scoreMain: true, startedAt: true },
                  },
                },
              },
            },
          },
          assignments: { where: { kind: "TRAINING" }, orderBy: [{ sessionNo: "asc" }, { createdAt: "asc" }] },
        },
        orderBy: { createdAt: "asc" },
      },
      _count: { select: { runs: true } },
    },
  });
  if (!study) notFound();
  const activeProtocol = study.protocols.find((protocol) => protocol.status === "ACTIVE");
  const activeConfig = activeProtocol ? normalizeProtocolConfig(JSON.parse(activeProtocol.configJson)) : null;
  const latest = study.protocols[0];
  const canManage = access.canManage;

  const totalSessions = study.participants.reduce((sum, participant) => sum + participant.sessions.length, 0);
  const totalAssignments = study.participants.reduce(
    (sum, participant) => sum + participant.sessions.reduce((inner, session) => inner + session.assignments.length, 0),
    0,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-gradient-to-l from-brand-50 to-calm-50 p-5">
        <div>
          <p className="text-xs text-slate-500">مدیریت مطالعه</p>
          <h1 className="text-2xl font-extrabold">{study.title}</h1>
          <p className="mt-1 text-sm text-slate-600">کد {study.code} — وضعیت {study.status}</p>
          <p className="mt-1 text-xs text-slate-500">
            {toPersianDigits(study.participants.length)} شرکت‌کننده، {toPersianDigits(totalSessions)} نوبت، {toPersianDigits(totalAssignments)} تخصیص ارزیابی، {toPersianDigits(study._count.runs)} اجرا
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href={`/research/panel?studyId=${study.id}`} className="rounded-xl bg-brand-600 px-4 py-2 font-bold text-white hover:bg-brand-700">
            پنل نتایج
          </Link>
          <span className={`rounded-xl px-3 py-2 text-xs font-bold ${study.collectionEnabled ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
            {study.collectionEnabled ? "جمع‌آوری رسمی فعال" : "جمع‌آوری رسمی خاموش"}
          </span>
        </div>
      </div>

      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{ok}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-extrabold">تنظیمات مطالعه</h2>
        {canManage ? (
          <form action={updateResearchStudy} className="mt-3 grid gap-3 md:grid-cols-2">
            <input type="hidden" name="studyId" value={study.id} />
            <label className="text-sm md:col-span-2">
              عنوان
              <input name="title" defaultValue={study.title} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2" />
            </label>
            <label className="text-sm md:col-span-2">
              توضیح
              <textarea name="description" defaultValue={study.description} rows={2} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2" />
            </label>
            <label className="text-sm">
              وضعیت مطالعه
              <select name="status" defaultValue={study.status} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2">
                <option value="DRAFT">پیش‌نویس</option>
                <option value="ACTIVE">فعال</option>
                <option value="PAUSED">موقتاً متوقف</option>
                <option value="CLOSED">بسته</option>
              </select>
            </label>
            <div className="space-y-2 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" name="collectionEnabled" defaultChecked={study.collectionEnabled} />
                فعال‌سازی صریح جمع‌آوری رسمی
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="blindMode" defaultChecked={study.blindMode} />
                حالت کور (پنهان‌سازی گروه از شرکت‌کننده و ارزیاب کور)
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="participantScoreVisible" defaultChecked={study.participantScoreVisible} />
                نمایش نمره به شرکت‌کننده (پیش‌فرض خاموش)
              </label>
            </div>
            <div className="md:col-span-2">
              <button type="submit" className="rounded-xl bg-brand-600 px-4 py-2 font-bold text-white hover:bg-brand-700">
                ذخیره‌ی تنظیمات
              </button>
              <p className="mt-2 text-xs text-slate-500">فعال‌سازی جمع‌آوری رسمی بدون نسخه‌ی پروتکل فعال ممکن نیست.</p>
            </div>
          </form>
        ) : (
          <p className="mt-2 text-sm text-slate-600">شما دسترسی مدیریت این مطالعه را ندارید و فقط وضعیت را می‌بینید.</p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">نسخه‌های پروتکل</h2>
          <span className="text-xs text-slate-500">نسخه‌ی نمره‌دهی: {RESEARCH_SCORING_VERSION}</span>
        </div>
        <div className="mt-3 space-y-2">
          {study.protocols.map((protocol) => (
            <div key={protocol.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm">
              <div>
                <p className="font-bold">
                  نسخه {toPersianDigits(protocol.version)} — {protocol.status === "ACTIVE" ? "فعال" : protocol.status === "DRAFT" ? "پیش‌نویس" : "بایگانی"}
                </p>
                <p className="text-xs text-slate-500">
                  {protocol.activatedAt ? `فعال‌سازی: ${formatTehran(protocol.activatedAt)}` : "هنوز فعال نشده"} — {protocol.scoringVersion}
                </p>
              </div>
              {canManage && protocol.status !== "ACTIVE" && (
                <form action={activateResearchProtocol}>
                  <input type="hidden" name="studyId" value={study.id} />
                  <input type="hidden" name="protocolId" value={protocol.id} />
                  <button type="submit" className="rounded-lg border border-brand-300 px-3 py-1 text-xs text-brand-700">فعال‌سازی این نسخه</button>
                </form>
              )}
            </div>
          ))}
          {!study.protocols.length && <p className="text-sm text-slate-500">نسخه‌ای ثبت نشده است.</p>}
        </div>

        {canManage && (
          <form action={saveResearchProtocol} className="mt-4 space-y-2">
            <input type="hidden" name="studyId" value={study.id} />
            <label className="block text-sm font-bold">
              تنظیمات نسخه‌ی جدید (JSON)
              <textarea
                name="configJson"
                defaultValue={latest ? prettyConfig(latest.configJson) : JSON.stringify(DEFAULT_RESEARCH_PROTOCOL, null, 2)}
                rows={14}
                spellCheck={false}
                className="mt-1 w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="activate" />
              ثبت و فعال‌سازی فوری این نسخه
            </label>
            <button type="submit" className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-bold text-white">ثبت نسخه</button>
            <p className="text-xs text-slate-500">نسخه‌ی هر اجرا در لحظه‌ی شروع ثابت می‌شود؛ تغییر بعدی پروتکل روی اجراهای قبلی اثر ندارد.</p>
          </form>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-extrabold">اعضای پژوهش</h2>
        <ul className="mt-3 divide-y divide-slate-100 text-sm">
          {study.members.map((member) => (
            <li key={member.id} className="flex items-center justify-between gap-2 py-2">
              <span>{userLabel(member.user)}</span>
              <span className="text-xs text-slate-500">
                {RESEARCH_MEMBER_ROLE[member.role] ?? member.role}
                {member.role === "PI" || member.canViewGroup ? " — مشاهده‌ی گروه مجاز" : " — گروه پنهان"}
              </span>
            </li>
          ))}
        </ul>
        {canManage && (
          <form action={addResearchMember} className="mt-3 grid gap-2 md:grid-cols-4">
            <input type="hidden" name="studyId" value={study.id} />
            <input name="identifier" placeholder="نام کاربری یا موبایل" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <select name="role" defaultValue="RESEARCHER" className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
              {Object.entries(RESEARCH_MEMBER_ROLE).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" name="canViewGroup" />
              مشاهده‌ی گروه
            </label>
            <button type="submit" className="rounded-xl bg-slate-800 px-3 py-2 text-sm font-bold text-white">افزودن عضو</button>
          </form>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-extrabold">شرکت‌کنندگان و نوبت‌های ارزیابی</h2>
        <p className="mt-1 text-xs text-slate-500">
          تخصیص گروه فقط برای نقش مجاز نمایش داده می‌شود. تخصیص تصادفی جدید ساخته نمی‌شود؛ مقدار گروه را دستی وارد کنید.
        </p>
        {canManage && (
          <form action={createResearchParticipant} className="mt-3 grid gap-2 md:grid-cols-4">
            <input type="hidden" name="studyId" value={study.id} />
            <input name="identifier" placeholder="نام کاربری یا موبایل حساب موجود" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <input name="researchCode" placeholder="کد پژوهشی یکتا" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <input name="groupCode" placeholder="کد گروه (اختیاری)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <button type="submit" className="rounded-xl bg-slate-800 px-3 py-2 text-sm font-bold text-white">افزودن شرکت‌کننده</button>
          </form>
        )}

        <div className="mt-4 space-y-4">
          {study.participants.map((participant) => (
            <div key={participant.id} className="rounded-2xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-extrabold">{participant.researchCode}</p>
                  <p className="text-xs text-slate-500">{userLabel(participant.user)}</p>
                </div>
                <div className="text-xs text-slate-500">
                  <p>
                    گروه:{" "}
                    {access.canViewGroup ? (
                      <span className="font-bold text-slate-800">{participant.groupCode ?? "بدون تخصیص"}</span>
                    ) : (
                      <span>پنهان</span>
                    )}
                  </p>
                  <p>
                    آخرین مداخله:{" "}
                    {participant.lastInterventionAt ? formatTehran(participant.lastInterventionAt) : "ثبت نشده"}
                  </p>
                </div>
              </div>

              {canManage && (
                <div className="mt-3 grid gap-2 md:grid-cols-2">
                  <form action={setParticipantGroup} className="flex gap-2">
                    <input type="hidden" name="participantId" value={participant.id} />
                    <input name="groupCode" defaultValue={participant.groupCode ?? ""} placeholder="کد گروه" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <button type="submit" className="rounded-xl border border-slate-300 px-3 py-2 text-xs">ذخیره‌ی گروه</button>
                  </form>
                  <form action={setInterventionDate} className="flex gap-2">
                    <input type="hidden" name="participantId" value={participant.id} />
                    <JalaliDatePicker name="lastInterventionAt" includeTime className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="تاریخ و ساعت (شمسی)" />
                    <button type="submit" className="rounded-xl border border-slate-300 px-3 py-2 text-xs">ثبت مداخله</button>
                  </form>
                  <form action={assignTrainingHook} className="flex gap-2 md:col-span-2">
                    <input type="hidden" name="participantId" value={participant.id} />
                    <input name="programCode" placeholder="کد برنامه‌ی تمرین سفارشی" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <input type="number" name="sessionNo" min={1} defaultValue={1} className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <button type="submit" className="whitespace-nowrap rounded-xl border border-slate-300 px-3 py-2 text-xs">اتصال تمرین</button>
                  </form>
                  <form action={assignTrainingProgram} className="flex items-center gap-2 md:col-span-2">
                    <input type="hidden" name="participantId" value={participant.id} />
                    <button type="submit" className="rounded-xl bg-brand-600 px-3 py-2 text-xs font-bold text-white hover:bg-brand-700">
                      ثبت برنامه‌ی ۱۲ جلسه‌ای تمرین شناختی
                    </button>
                    <span className="text-[11px] text-slate-500">برای هر دو گروه یکسان است (۱۲ جلسه، ۳ جلسه در هفته).</span>
                  </form>
                </div>
              )}

              {participant.assignments.length > 0 && (
                <div className="mt-2 rounded-xl bg-slate-50 p-2 text-xs text-slate-600">
                  <span className="font-bold text-slate-700">
                    تمرین شناختی: {toPersianDigits(participant.assignments.filter((item) => item.status === "COMPLETED").length)} از {toPersianDigits(participant.assignments.length)} جلسه تکمیل شده
                  </span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {participant.assignments.map((item) => (
                      <span
                        key={item.id}
                        className={`rounded-full px-1.5 py-0.5 ${
                          item.status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-800"
                            : item.status === "IN_PROGRESS"
                              ? "bg-amber-100 text-amber-800"
                              : item.status === "INCOMPLETE"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-white ring-1 ring-slate-200"
                        }`}
                      >
                        {item.programCode ?? item.taskKey} ـ جلسه {toPersianDigits(item.sessionNo ?? 0)}
                        {item.status === "COMPLETED" && item.scoreMain != null ? ` ـ ${toPersianDigits(Math.round(item.scoreMain * 10) / 10)}٪` : ""}
                      </span>
                    ))}
                  </span>
                </div>
              )}

              <div className="mt-3 grid gap-2 md:grid-cols-4">
                <label className="text-xs">
                  نوبت جدید
                  <select name="label" form={`new-session-${participant.id}`} className="mt-1 w-full rounded-xl border border-slate-300 px-2 py-1.5">
                    {Object.entries(RESEARCH_SESSION_LABEL).map(([key, label]) => (
                      <option key={key} value={key}>{label}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs">
                  شماره
                  <input name="sequence" form={`new-session-${participant.id}`} type="number" min={1} defaultValue={1} className="mt-1 w-full rounded-xl border border-slate-300 px-2 py-1.5" />
                </label>
                <label className="text-xs md:col-span-2">
                  زمان برنامه‌ریزی‌شده (اختیاری)
                  <div className="mt-1 flex gap-2">
                    <JalaliDatePicker name="scheduledAt" formId={`new-session-${participant.id}`} includeTime className="w-full rounded-xl border border-slate-300 px-2 py-1.5" placeholder="تاریخ و ساعت (شمسی)" />
                    {canManage && (
                      <button type="submit" form={`new-session-${participant.id}`} className="whitespace-nowrap rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-white">
                        ایجاد نوبت
                      </button>
                    )}
                  </div>
                </label>
                {canManage && (
                  <form id={`new-session-${participant.id}`} action={createResearchSession} className="hidden">
                    <input type="hidden" name="participantId" value={participant.id} />
                  </form>
                )}
              </div>

              <div className="mt-3 space-y-2">
                {participant.sessions.map((session) => (
                  <div key={session.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <div>
                        <p className="font-bold">
                          {RESEARCH_SESSION_LABEL[session.label] ?? session.label}
                          {session.sequence > 1 ? ` ${toPersianDigits(session.sequence)}` : ""}
                        </p>
                        <p className="text-xs text-slate-500">
                          {RESEARCH_SESSION_STATUS_LABEL[session.status] ?? session.status}
                          {session.scheduledAt ? ` — ${formatTehran(session.scheduledAt)}` : ""}
                        </p>
                      </div>
                      <Link href={`/research/session/${session.id}`} className="text-xs text-brand-700 underline">
                        نمای شرکت‌کننده
                      </Link>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      {session.assignments.map((assignment) => {
                        const lastRun = assignment.runs[0];
                        return (
                          <span key={assignment.id} className="rounded-full border border-slate-200 px-2 py-1">
                            {researchTaskShort(assignment.taskKey)}
                            {" — "}
                            {lastRun ? RESEARCH_RUN_STATUS_LABEL[lastRun.status] ?? lastRun.status : "شروع‌نشده"}
                            {lastRun?.selectedForAnalysis ? " — منتخب" : ""}
                            {lastRun?.qualityStatus && lastRun.status === "COMPLETED" ? ` — ${RESEARCH_QUALITY_LABEL[lastRun.qualityStatus] ?? lastRun.qualityStatus}` : ""}
                          </span>
                        );
                      })}
                      {!session.assignments.length && <span className="text-slate-500">تکلیفی تخصیص نیافته است.</span>}
                    </div>

                    {canManage && activeConfig && (
                      <form action={assignResearchTasks} className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        <input type="hidden" name="sessionId" value={session.id} />
                        {activeConfig.taskOrder.map((taskKey) => {
                          const checked = session.assignments.some((assignment) => assignment.taskKey === taskKey);
                          return (
                            <label key={taskKey} className="flex items-center gap-1">
                              <input type="checkbox" name="taskKeys" value={taskKey} defaultChecked={checked} />
                              {researchTaskLabel(taskKey)}
                            </label>
                          );
                        })}
                        <button type="submit" className="rounded-lg border border-brand-300 px-2 py-1 text-brand-700">ثبت تکالیف این نوبت</button>
                      </form>
                    )}
                    {canManage && !activeConfig && <p className="mt-2 text-xs text-rose-700">برای تخصیص تکلیف، ابتدا یک نسخه‌ی پروتکل فعال کنید.</p>}
                  </div>
                ))}
                {!participant.sessions.length && <p className="text-xs text-slate-500">هنوز نوبتی برای این شرکت‌کننده ایجاد نشده است.</p>}
              </div>
            </div>
          ))}
          {!study.participants.length && <p className="text-sm text-slate-500">هنوز شرکت‌کننده‌ای اضافه نشده است.</p>}
        </div>
      </section>

      {canManage && (
        <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
          فعال‌سازی جمع‌آوری رسمی را فقط پس از تأیید پارامترهای پروتکل، کدهای پژوهشی و روش تخصیص گروه انجام دهید. این نسخه داده‌ی بیمار واقعی را به‌صورت خودکار وارد نمی‌کند.
        </p>
      )}
    </div>
  );
}
