import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { isActiveApplicationStatus, publicStatusFor, publicStatusToneClass } from "@/lib/careers/status";
import { formatJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";
import {
  DataRequestForm,
  GrantTalentPoolButton,
  RemoveTalentPoolButton,
  UploadDocumentForm,
  WithdrawApplicationButton,
} from "@/components/careers/CareerPortalActions";

export const metadata: Metadata = {
  title: "پرتال درخواست‌های همکاری من",
  robots: { index: false, follow: false },
};

const ATTACHMENT_KIND_LABEL: Record<string, string> = {
  RESUME: "رزومه",
  PORTFOLIO: "نمونه‌کار",
  CERTIFICATE: "مدرک / گواهی",
  OTHER: "سایر مدارک",
};

const INTERVIEW_TYPE_LABEL: Record<string, string> = {
  ONLINE: "آنلاین",
  IN_PERSON: "حضوری",
  PHONE: "تلفنی",
};

const INTERVIEW_STATUS_LABEL: Record<string, string> = {
  SCHEDULED: "زمان‌بندی‌شده — در انتظار برگزاری",
  COMPLETED: "برگزار شده",
  CANCELLED: "لغو شده",
  NO_SHOW: "عدم حضور",
};

const PRACTICAL_STATUS_LABEL: Record<string, string> = {
  INVITED: "دعوت به ارزیابی عملی",
  SCHEDULED: "زمان‌بندی‌شده",
  COMPLETED: "انجام‌شده — در حال بررسی نتیجه",
  CANCELLED: "لغو شده",
};

const TRIAL_STATUS_LABEL: Record<string, string> = {
  PLANNED: "برنامه‌ریزی‌شده",
  ACTIVE: "در حال انجام",
  COMPLETED: "پایان‌یافته — در انتظار جمع‌بندی",
  CANCELLED: "لغو شده",
};

const DATA_REQUEST_STATUS_LABEL: Record<string, string> = {
  PENDING: "در انتظار بررسی",
  IN_PROGRESS: "در حال بررسی",
  COMPLETED: "انجام‌شده",
  REJECTED: "قابل انجام نبوده",
};

const FORM_LANDING_BY_KEY: Record<string, string> = {
  support: "/careers/support",
  general: "/careers",
  specialists: "/careers/specialists",
  instructors: "/careers/instructors",
  researchers: "/careers/researchers",
  sales: "/careers/sales",
  representatives: "/careers/representatives",
  content: "/careers/content",
  developers: "/careers/developers",
  internship: "/careers/internship",
  innovation: "/careers/innovation",
};

function formatDateTime(date: Date): string {
  try {
    return new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(date);
  } catch {
    return formatJalali(date);
  }
}

function isHttpUrl(value: string | null | undefined): value is string {
  return Boolean(value && /^https?:\/\/[^\s<>"']+$/i.test(value));
}

function safeCountJson(raw: string): number {
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? Object.keys(parsed).length : 0;
  } catch {
    return 0;
  }
}

export default async function CareerPortalPage() {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent("/careers/my")}`);

  const [applications, profile, rawDrafts] = await Promise.all([
    db.jobApplication.findMany({
      where: { userId: user.id, source: "CAREERS" },
      orderBy: { createdAt: "desc" },
      include: {
        position: { select: { title: true, slug: true, icon: true } },
        careerAttachments: {
          orderBy: { createdAt: "desc" },
          select: { id: true, kind: true, label: true, createdAt: true, upload: { select: { id: true, name: true, size: true } } },
        },
        careerInterviews: {
          orderBy: { scheduledAt: "asc" },
          select: { id: true, scheduledAt: true, durationMin: true, type: true, interviewerName: true, onlineLink: true, location: true, status: true },
        },
        careerPracticalTests: {
          orderBy: { createdAt: "desc" },
          select: { id: true, title: true, instructions: true, scheduledAt: true, status: true },
        },
        careerTrialPeriods: {
          orderBy: { createdAt: "desc" },
          select: { id: true, startDate: true, endDate: true, terms: true, duties: true, supervisorName: true, status: true, compensationToman: true },
        },
        careerStatusHistory: {
          where: { visibleToApplicant: true },
          orderBy: { createdAt: "asc" },
          select: { id: true, toStatus: true, note: true, createdAt: true },
        },
        careerDataRequests: {
          orderBy: { createdAt: "desc" },
          select: { id: true, type: true, status: true, resolutionNote: true, createdAt: true },
        },
        careerConsents: { where: { type: "TALENT_POOL", granted: true, revokedAt: null }, select: { id: true } },
        careerTalentPool: { select: { active: true, retentionExpiresAt: true, removedAt: true, consentAt: true } },
      },
    }),
    db.careerProfile.findUnique({ where: { userId: user.id }, select: { completedAt: true, fullName: true } }),
    db.careerDraft.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" }, take: 20, select: { id: true, scopeKey: true, answersJson: true, currentStep: true, updatedAt: true } }),
  ]);

  const prefixPos = `${user.id}:pos:`;
  const prefixForm = `${user.id}:form:`;
  const posDrafts = rawDrafts.filter((d) => d.scopeKey.startsWith(prefixPos));
  const formDrafts = rawDrafts.filter((d) => d.scopeKey.startsWith(prefixForm));
  const draftSlugs = posDrafts.map((d) => d.scopeKey.slice(prefixPos.length));
  const draftPositions = draftSlugs.length
    ? await db.careerPosition.findMany({
        where: { slug: { in: draftSlugs } },
        select: { slug: true, title: true, active: true, status: true, category: { select: { active: true } } },
      })
    : [];
  const draftPositionBySlug = new Map(draftPositions.map((p) => [p.slug, p]));
  const activePool = applications.find((a) => a.careerTalentPool?.active) ?? null;
  const phoneVerified = Boolean(user.phone && user.phoneVerifiedAt);

  const dataRequestOptions = applications.map((a) => ({
    id: a.id,
    label: `${a.position?.title ?? "همکاری پشتیبانی (فرم قدیمی)"} — ${a.trackingCode ?? a.reference}`,
  }));

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-brand-700">پرتال همکاری مایندمتر</p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">درخواست‌ها و پیش‌نویس‌های من</h1>
            <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600">
              {profile?.fullName ? `${profile.fullName} عزیز، ` : ""}در این صفحه وضعیت ساده‌شده‌ی درخواست‌ها، پیش‌نویس‌های ذخیره‌شده، دعوت‌ها، مدارک و پیام‌های
              مدیریت را می‌بینید. امتیازها، تحلیل‌های هوشمند، یادداشت‌های داخلی و نتیجه‌ی ارزیابی‌ها محرمانه‌اند و در این پرتال نمایش داده نمی‌شوند.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/careers#positions" className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700">
              موقعیت‌های همکاری
            </Link>
            <Link href="/careers/track" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:border-brand-300">
              پیگیری با کد
            </Link>
          </div>
        </div>

        {(!phoneVerified || !profile?.completedAt) && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {!phoneVerified && (
              <p className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-900">
                شماره موبایل شما هنوز تأیید نشده است؛ برای ثبت درخواست جدید لازم است تأیید شود.{" "}
                <Link href="/careers/verify?next=%2Fcareers%2Fmy" className="font-extrabold underline">
                  تأیید شماره موبایل
                </Link>
              </p>
            )}
            {!profile?.completedAt && (
              <p className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-900">
                پروفایل همکاری شما هنوز تکمیل نشده است.{" "}
                <Link href="/careers/profile?next=%2Fcareers%2Fmy" className="font-extrabold underline">
                  تکمیل پروفایل همکاری
                </Link>
              </p>
            )}
          </div>
        )}
        <p className="mt-3 text-[11px] leading-6 text-slate-400">
          این پرتال فقط درخواست‌های ثبت‌شده با حساب شما در سامانه‌ی جدید همکاری را نشان می‌دهد. برای پیگیری درخواست‌های قدیمی‌تر که پیش از حساب کاربری ثبت شده‌اند، از
          کد پیگیری (reference) در صفحه‌ی پیگیری استفاده کنید.
        </p>
      </header>

      {/* پیش‌نویس‌ها */}
      {(posDrafts.length > 0 || formDrafts.length > 0) && (
        <section aria-labelledby="drafts-title" className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 id="drafts-title" className="text-lg font-extrabold text-slate-900">
            پیش‌نویس‌های ذخیره‌شده
          </h2>
          <p className="mt-1 text-xs leading-6 text-slate-500">پاسخ‌های شما به‌صورت خودکار ذخیره می‌شوند. برای ادامه، روی موقعیت مربوطه بزنید.</p>
          <ul className="mt-3 space-y-2">
            {posDrafts.map((d) => {
              const slug = d.scopeKey.slice(prefixPos.length);
              const pos = draftPositionBySlug.get(slug);
              const answersCount = safeCountJson(d.answersJson);
              const canOpen = pos && pos.active && pos.category.active;
              const accepting = pos?.active && ["RECRUITING", "LIMITED", "TALENT_BANK"].includes(pos.status);
              return (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-surface p-3">
                  <div>
                    <p className="text-sm font-extrabold text-slate-800">{pos?.title ?? "موقعیت حذف‌شده یا غیرفعال"}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {toPersianDigits(answersCount)} پاسخ ذخیره‌شده · آخرین به‌روزرسانی: {formatJalali(d.updatedAt)} · مرحله‌ی ذخیره‌شده: {toPersianDigits(d.currentStep + 1)}
                    </p>
                  </div>
                  {canOpen && accepting ? (
                    <Link href={`/careers/apply/${slug}`} className="rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-700">
                      ادامه‌ی پیش‌نویس
                    </Link>
                  ) : canOpen ? (
                    <Link href={`/careers/positions/${slug}`} className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 hover:border-brand-300">
                      این موقعیت فعلاً پذیرش ندارد
                    </Link>
                  ) : (
                    <span className="text-[11px] text-slate-400">موقعیت دیگر در دسترس نیست</span>
                  )}
                </li>
              );
            })}
            {formDrafts.map((d) => {
              const key = d.scopeKey.slice(prefixForm.length);
              const href = FORM_LANDING_BY_KEY[key] ?? "/careers";
              return (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-surface p-3">
                  <div>
                    <p className="text-sm font-extrabold text-slate-800">فرم «{key}»</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {toPersianDigits(safeCountJson(d.answersJson))} پاسخ ذخیره‌شده · آخرین به‌روزرسانی: {formatJalali(d.updatedAt)}
                    </p>
                  </div>
                  <Link href={href} className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 hover:border-brand-300">
                    مشاهده‌ی مسیر فرم
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* بانک استعدادها */}
      {activePool && (
        <section aria-labelledby="pool-status-title" className="rounded-3xl border border-brand-100 bg-brand-50/60 p-5 sm:p-6">
          <h2 id="pool-status-title" className="text-lg font-extrabold text-slate-900">
            وضعیت بانک استعدادها
          </h2>
          <p className="mt-2 text-sm leading-7 text-slate-600">
            شما با رضایت خود در فهرست فعال بانک استعدادهای مایندمتر هستید. اطلاعات شما برای فرصت‌های آینده و ارتباط‌های شغلی مرتبط نگهداری می‌شود و تا تاریخ{" "}
            <span className="font-bold text-slate-800">{formatJalali(activePool.careerTalentPool!.retentionExpiresAt)}</span> اعتبار دارد. هر زمان می‌توانید از فهرست
            فعال خارج شوید و رضایت خود را لغو کنید.
          </p>
          <div className="mt-3">
            <RemoveTalentPoolButton />
          </div>
        </section>
      )}

      {/* درخواست‌ها */}
      <section aria-labelledby="apps-title" className="space-y-4">
        <h2 id="apps-title" className="text-lg font-extrabold text-slate-900">
          درخواست‌های من {applications.length > 0 && <span className="text-sm font-bold text-slate-500">({toPersianDigits(applications.length)})</span>}
        </h2>

        {applications.length === 0 && (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-sm font-bold text-slate-700">هنوز درخواست همکاری ثبت نکرده‌اید.</p>
            <p className="mt-2 text-xs leading-6 text-slate-500">موقعیت مناسب خود را از میان دسته‌بندی‌ها انتخاب کنید و با تکمیل پروفایل و فرم، درخواست‌تان را ارسال کنید.</p>
            <Link href="/careers#positions" className="mt-4 inline-block rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
              مشاهده‌ی موقعیت‌های همکاری
            </Link>
          </div>
        )}

        {applications.map((app) => {
          const view = publicStatusFor(app.status);
          const appTitle = app.position?.title ?? "همکاری تیم پشتیبانی (فرم قدیمی)";
          const code = app.trackingCode ?? app.reference;
          const active = isActiveApplicationStatus(app.status);
          const hasPoolConsent = app.careerConsents.length > 0 || Boolean(app.careerTalentPool);
          const grantable = !hasPoolConsent && !["DRAFT", "APPLICANT_WITHDRAWN", "ARCHIVED"].includes(app.status);

          return (
            <article key={app.id} className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-xl" aria-hidden="true">
                    {app.position?.icon || "💼"}
                  </span>
                  <div>
                    <h3 className="text-base font-extrabold leading-7 text-slate-900">{appTitle}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      کد پیگیری:{" "}
                      <span dir="ltr" className="inline-block rounded bg-surface px-1.5 py-0.5 font-mono font-bold tracking-wider text-slate-700">
                        {code}
                      </span>
                      {" "}· تاریخ ثبت: {formatJalali(app.createdAt)}
                    </p>
                  </div>
                </div>
                <span className={`rounded-full border px-3 py-1 text-xs font-bold ${publicStatusToneClass(view.tone)}`}>{view.label}</span>
              </div>

              <p className="mt-3 rounded-2xl bg-surface p-3 text-sm leading-7 text-slate-600">{view.description}</p>

              {app.position && (
                <p className="mt-2 text-[11px] text-slate-400">
                  آخرین به‌روزرسانی: {formatJalali(app.updatedAt)} ·{" "}
                  <Link href={`/careers/positions/${app.position.slug}`} className="font-bold text-brand-700 hover:underline">
                    مشاهده‌ی جزئیات موقعیت
                  </Link>
                </p>
              )}

              {/* دعوت‌ها و مراحل */}
              {app.careerInterviews.length > 0 && (
                <div className="mt-4">
                  <h4 className="text-sm font-extrabold text-slate-800">مصاحبه‌ها</h4>
                  <ul className="mt-2 space-y-2">
                    {app.careerInterviews.map((iv) => (
                      <li key={iv.id} className="rounded-2xl border border-violet-100 bg-violet-50/60 p-3 text-xs leading-6 text-slate-700">
                        <p className="font-extrabold text-slate-800">
                          {INTERVIEW_STATUS_LABEL[iv.status] ?? "دعوت به مصاحبه"} — {formatDateTime(iv.scheduledAt)} ({toPersianDigits(iv.durationMin)} دقیقه)
                        </p>
                        <p className="mt-0.5">
                          نوع: {INTERVIEW_TYPE_LABEL[iv.type] ?? "مصاحبه"} · مصاحبه‌گر: {iv.interviewerName}
                        </p>
                        {isHttpUrl(iv.onlineLink) && (
                          <p className="mt-1">
                            لینک جلسه‌ی آنلاین:{" "}
                            <a href={iv.onlineLink} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-bold text-brand-700 underline">
                              {iv.onlineLink}
                            </a>
                          </p>
                        )}
                        {iv.location && <p className="mt-0.5">محل: {iv.location}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {app.careerPracticalTests.length > 0 && (
                <div className="mt-4">
                  <h4 className="text-sm font-extrabold text-slate-800">ارزیابی عملی / مهارتی</h4>
                  <ul className="mt-2 space-y-2">
                    {app.careerPracticalTests.map((pt) => (
                      <li key={pt.id} className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3 text-xs leading-6 text-slate-700">
                        <p className="font-extrabold text-slate-800">
                          {pt.title} — {PRACTICAL_STATUS_LABEL[pt.status] ?? "در حال بررسی"}
                        </p>
                        {pt.scheduledAt && <p className="mt-0.5">زمان: {formatDateTime(pt.scheduledAt)}</p>}
                        {pt.instructions && <p className="mt-1 whitespace-pre-line leading-6">{pt.instructions}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {app.careerTrialPeriods.length > 0 && (
                <div className="mt-4">
                  <h4 className="text-sm font-extrabold text-slate-800">دوره‌ی آزمایشی</h4>
                  <ul className="mt-2 space-y-2">
                    {app.careerTrialPeriods.map((tr) => (
                      <li key={tr.id} className="rounded-2xl border border-brand-100 bg-brand-50/50 p-3 text-xs leading-6 text-slate-700">
                        <p className="font-extrabold text-slate-800">
                          {TRIAL_STATUS_LABEL[tr.status] ?? "دوره‌ی آزمایشی"} — از {formatJalali(tr.startDate)} تا {formatJalali(tr.endDate)}
                        </p>
                        <p className="mt-0.5">
                          سرپرست: {tr.supervisorName} · جبران مالی توافق‌شده: {toPersianDigits(tr.compensationToman.toLocaleString("en-US"))} تومان
                        </p>
                        {tr.duties && <p className="mt-1 whitespace-pre-line">وظایف: {tr.duties}</p>}
                        {tr.terms && <p className="mt-1 whitespace-pre-line">شرایط: {tr.terms}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* پیام‌ها و تاریخچه‌ی قابل نمایش */}
              {app.careerStatusHistory.length > 0 && (
                <div className="mt-4">
                  <h4 className="text-sm font-extrabold text-slate-800">پیام‌ها و به‌روزرسانی‌ها</h4>
                  <ol className="mt-2 space-y-1.5 border-s-2 border-slate-100 ps-3">
                    {app.careerStatusHistory.map((h) => (
                      <li key={h.id} className="text-xs leading-6 text-slate-600">
                        <span className="font-bold text-slate-700">{publicStatusFor(h.toStatus).label}</span>
                        <span className="text-slate-400"> — {formatJalali(h.createdAt)}</span>
                        {h.note && <p className="mt-0.5 whitespace-pre-line text-slate-600">{h.note}</p>}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* مدارک */}
              <div className="mt-4">
                <h4 className="text-sm font-extrabold text-slate-800">مدارک و پیوست‌ها</h4>
                {app.careerAttachments.length === 0 ? (
                  <p className="mt-1 text-xs leading-6 text-slate-500">هنوز مدرکی برای این درخواست بارگذاری نشده است.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {app.careerAttachments.map((att) => (
                      <li key={att.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-surface px-3 py-2 text-xs">
                        <span className="text-slate-700">
                          <span className="font-bold">{ATTACHMENT_KIND_LABEL[att.kind] ?? "مدرک"}:</span> {att.label || att.upload.name}
                          <span className="ms-1 text-slate-400">({formatJalali(att.createdAt)})</span>
                        </span>
                        <a href={`/api/files/${att.upload.id}`} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold text-brand-700 hover:border-brand-300">
                          مشاهده / دریافت فایل خصوصی
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                {active && (
                  <div className="mt-2">
                    <UploadDocumentForm applicationId={app.id} />
                  </div>
                )}
              </div>

              {/* درخواست‌های داده */}
              {app.careerDataRequests.length > 0 && (
                <div className="mt-4">
                  <h4 className="text-sm font-extrabold text-slate-800">درخواست‌های اصلاح / حذف این درخواست</h4>
                  <ul className="mt-2 space-y-1.5">
                    {app.careerDataRequests.map((r) => (
                      <li key={r.id} className="rounded-xl bg-surface px-3 py-2 text-xs leading-6 text-slate-600">
                        <span className="font-bold text-slate-700">{r.type === "DELETION" ? "حذف اطلاعات" : "اصلاح اطلاعات"}</span> — {DATA_REQUEST_STATUS_LABEL[r.status] ?? "در حال بررسی"} ·{" "}
                        {formatJalali(r.createdAt)}
                        {r.resolutionNote && <p className="mt-0.5">پاسخ تیم: {r.resolutionNote}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* اقدامات */}
              <div className="mt-4 flex flex-wrap items-start gap-2 border-t border-slate-100 pt-4">
                {active && (
                  <WithdrawApplicationButton applicationId={app.id} positionTitle={appTitle} />
                )}
                {grantable && (
                  <div>
                    <p className="mb-1.5 max-w-md text-[11px] leading-6 text-slate-500">
                      با رضایت جداگانه می‌توانید اجازه دهید اطلاعات این درخواست برای فرصت‌های آینده در بانک استعدادها نگهداری شود. این کار وضعیت فعلی درخواست را تغییر
                      نمی‌دهد و هر زمان قابل لغو است.
                    </p>
                    <GrantTalentPoolButton applicationId={app.id} />
                  </div>
                )}
                {app.careerTalentPool && app.careerTalentPool.active && (
                  <p className="rounded-xl bg-brand-50 px-3 py-2 text-xs leading-6 text-brand-900">
                    در بانک استعدادها فعال است (تا {formatJalali(app.careerTalentPool.retentionExpiresAt)}). خروج از بانک از بخش بالای همین صفحه امکان‌پذیر است.
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </section>

      {/* درخواست اصلاح یا حذف داده */}
      <section aria-labelledby="data-request-title" className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 id="data-request-title" className="text-lg font-extrabold text-slate-900">
          درخواست اصلاح یا حذف اطلاعات
        </h2>
        <p className="mt-1 mb-3 text-xs leading-6 text-slate-500">
          اگر اطلاعاتی نادرست است یا می‌خواهید اطلاعات‌تان حذف شود، این فرم را تکمیل کنید. درخواست شما ثبت و برای بررسی به تیم مدیریت ارجاع می‌شود و نتیجه از طریق پرتال
          یا پیامک اطلاع‌رسانی خواهد شد. برای اصلاح سریع اطلاعات پروفایل، از{" "}
          <Link href="/careers/profile" className="font-bold text-brand-700 hover:underline">
            ویرایش پروفایل همکاری
          </Link>{" "}
          استفاده کنید.
        </p>
        <DataRequestForm applications={dataRequestOptions} />
      </section>

      <p className="text-center text-[11px] leading-6 text-slate-400">
        اطلاعات این صفحه خصوصی است. اگر کسی جز شما به حساب‌تان دسترسی دارد، لطفاً رمز عبور خود را تغییر دهید و از طریق پرتال درخواست بررسی امنیتی ثبت کنید.
      </p>
    </div>
  );
}
