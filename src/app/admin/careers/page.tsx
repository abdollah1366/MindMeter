import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminModule } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import {
  ACTIVE_APPLICATION_STATUSES,
  APPLICATION_STATUS_KEYS,
  APPLICATION_STATUS_LABEL,
  isCareerApplicationStatus,
  normalizeApplicationStatus,
  positionStatusMeta,
} from "@/lib/careers/status";
import { ADMIN_CARD, ADMIN_INPUT, ADMIN_LABEL, fa, faDateTime, faDate } from "@/lib/careers/admin-ui";
import { getTalentPoolRetentionDays, getTrialDefaultDays } from "@/lib/careers/admin.server";
import { saveCareersRuntimeSettingsAction } from "@/server/careers-admin";
import AdminActionForm from "@/components/admin/careers/AdminActionForm";

export const metadata: Metadata = { title: "مدیریت فرصت‌های همکاری" };
export const dynamic = "force-dynamic";

function StatCard({ label, value, hint, href, tone = "brand" }: { label: string; value: string; hint?: string; href?: string; tone?: "brand" | "amber" | "rose" | "emerald" | "slate" }) {
  const toneCls =
    tone === "amber"
      ? "text-amber-700"
      : tone === "rose"
        ? "text-rose-700"
        : tone === "emerald"
          ? "text-emerald-700"
          : tone === "slate"
            ? "text-slate-700"
            : "text-brand-700";
  const body = (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-brand-200">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-extrabold ${toneCls}`}>{value}</p>
      {hint && <p className="mt-1 text-[11px] leading-5 text-slate-400">{hint}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300">
      {body}
    </Link>
  ) : (
    body
  );
}

export default async function AdminCareersDashboardPage() {
  await requireAdminModule("careers");
  const now = new Date();
  const soon = new Date(now.getTime() + 3 * 86_400_000);

  const [
    sourceGroups,
    statusGroups,
    activeApps,
    positions,
    categories,
    formCount,
    versionCount,
    aiGroups,
    upcomingInterviews,
    trialPlanned,
    trialActive,
    poolActive,
    poolExpired,
    openDataRequests,
    queuedNotifications,
    recent,
    defaultTrialDays,
    retentionDays,
  ] = await Promise.all([
    db.jobApplication.groupBy({ by: ["source"], _count: { _all: true } }),
    db.jobApplication.groupBy({ by: ["status"], _count: { _all: true } }),
    db.jobApplication.count({ where: { status: { in: ACTIVE_APPLICATION_STATUSES } } }),
    db.careerPosition.findMany({
      orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
      select: {
        id: true,
        title: true,
        status: true,
        active: true,
        capacity: true,
        category: { select: { title: true, active: true } },
        _count: { select: { applications: { where: { status: { in: ACTIVE_APPLICATION_STATUSES } } } } },
      },
    }),
    db.careerCategory.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, active: true, _count: { select: { positions: true } } } }),
    db.careerForm.count(),
    db.careerFormVersion.count(),
    db.careerAIAnalysis.groupBy({ by: ["status"], _count: { _all: true } }),
    db.careerInterview.count({ where: { status: "SCHEDULED", scheduledAt: { gte: now } } }),
    db.careerTrialPeriod.count({ where: { status: "PLANNED" } }),
    db.careerTrialPeriod.count({ where: { status: "ACTIVE" } }),
    db.careerTalentPool.count({ where: { active: true, retentionExpiresAt: { gt: now } } }),
    db.careerTalentPool.count({ where: { active: true, retentionExpiresAt: { lte: now } } }),
    db.careerDataRequest.count({ where: { status: { in: ["PENDING", "IN_REVIEW"] } } }),
    db.careerNotification.count({ where: { status: "QUEUED" } }),
    db.jobApplication.findMany({
      where: { source: "CAREERS" },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        fullName: true,
        trackingCode: true,
        status: true,
        createdAt: true,
        position: { select: { title: true } },
        careerAIAnalyses: { select: { status: true } },
        careerAssessments: { where: { isCurrent: true }, take: 1, select: { totalScore: true, status: true, bandKey: true } },
      },
    }),
    getTrialDefaultDays(),
    getTalentPoolRetentionDays(),
  ]);

  const countBySource = Object.fromEntries(sourceGroups.map((g) => [g.source, g._count._all]));
  const careersCount = countBySource.CAREERS ?? 0;
  const legacyCount = countBySource.LEGACY ?? 0;
  const totalApps = careersCount + legacyCount;

  const statusCount = new Map<string, number>();
  const legacyRawCounts: { key: string; label: string; count: number }[] = [];
  for (const g of statusGroups) {
    if (isCareerApplicationStatus(g.status)) statusCount.set(g.status, (statusCount.get(g.status) ?? 0) + g._count._all);
    else legacyRawCounts.push({ key: g.status, label: g.status, count: g._count._all });
  }
  const awaitingReview = (statusCount.get("AWAITING_REVIEW") ?? 0) + (statusCount.get("ANALYZED") ?? 0) + (statusCount.get("SUBMITTED") ?? 0);

  const aiCount = Object.fromEntries(aiGroups.map((g) => [g.status, g._count._all]));
  const aiFailed = aiCount.FAILED ?? 0;
  const aiPending = (aiCount.PENDING ?? 0) + (aiCount.PROCESSING ?? 0);

  const acceptingPositions = positions.filter((p) => p.active && positionStatusMeta(p.status).accepting);
  const activePositions = positions.filter((p) => p.active);
  const capacityWatch = acceptingPositions.filter((p) => p.capacity !== null && p._count.applications >= (p.capacity ?? 0));
  const overCapacity = acceptingPositions.filter((p) => p.capacity !== null && p._count.applications > (p.capacity ?? 0));
  const activeCategories = categories.filter((c) => c.active).length;

  const smsEnabled = process.env.CAREERS_SMS_SEND === "true";
  const aiExternal = process.env.CAREERS_AI_PROVIDER === "openai" && process.env.CAREERS_AI_APPROVED === "true" && Boolean(process.env.CAREERS_AI_API_KEY) && Boolean(process.env.CAREERS_AI_BASE_URL);
  const sttEnabled = Boolean(process.env.CAREERS_STT_URL);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">داشبورد مدیریت فرصت‌های همکاری</h1>
          <p className="mt-1 max-w-3xl text-xs leading-6 text-slate-500">
            همه‌ی اعداد این صفحه از پایگاه داده‌ی واقعی محاسبه می‌شوند. داده‌های این پنل محرمانه‌اند و هرگز در صفحات عمومی یا پرتال متقاضی نمایش داده نمی‌شوند.
          </p>
        </div>
        <Link href="/careers" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-brand-300">
          مشاهده‌ی صفحه‌ی عمومی /
        </Link>
      </header>

      <section aria-label="شاخص‌های کلی" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="کل درخواست‌ها" value={fa(totalApps)} hint={`جدید: ${fa(careersCount)} · فرم قدیمی: ${fa(legacyCount)}`} href="/admin/careers/applications" />
        <StatCard label="درخواست‌های فعال (در جریان)" value={fa(activeApps)} hint="در وضعیت‌های فعال غیرپایانی" tone="emerald" />
        <StatCard label="در انتظار بررسی انسانی" value={fa(awaitingReview)} hint="ثبت‌شده، تحلیل‌شده یا در انتظار بررسی مدیر" tone="amber" href="/admin/careers/applications?status=AWAITING_REVIEW" />
        <StatCard label="تحلیل‌های ناموفق / در صف" value={`${fa(aiFailed)} / ${fa(aiPending)}`} hint="خطای تحلیل هرگز مانع ثبت درخواست نمی‌شود" tone={aiFailed > 0 ? "rose" : "slate"} />
        <StatCard label="موقعیت‌های پذیرای درخواست" value={`${fa(acceptingPositions.length)} از ${fa(activePositions.length)}`} hint={`کل موقعیت‌ها: ${fa(positions.length)}`} href="/admin/careers/positions" />
        <StatCard label="دسته‌بندی‌های فعال" value={`${fa(activeCategories)} از ${fa(categories.length)}`} href="/admin/careers/categories" tone="slate" />
        <StatCard label="فرم‌ها / نسخه‌های منتشرشده" value={`${fa(formCount)} / ${fa(versionCount)}`} href="/admin/careers/forms" tone="slate" />
        <StatCard label="مصاحبه‌های پیش‌رو" value={fa(upcomingInterviews)} hint={`یادآوری تا ۳ روز آینده بررسی شود (${faDate(soon)})`} tone="slate" />
        <StatCard label="دوره‌های آزمایشی" value={`${fa(trialActive)} فعال · ${fa(trialPlanned)} برنامه‌ریزی‌شده`} tone="slate" />
        <StatCard label="بانک استعدادهای فعال" value={fa(poolActive)} hint={poolExpired > 0 ? `${fa(poolExpired)} رکورد منقضی‌شده نیازمند غیرفعال‌سازی` : "رکورد منقضی‌شده‌ای وجود ندارد"} tone={poolExpired > 0 ? "amber" : "slate"} href="/admin/careers/talent-pool" />
        <StatCard label="درخواست‌های داده‌ی باز" value={fa(openDataRequests)} hint="اصلاح یا حذف داده‌ی متقاضیان" tone={openDataRequests > 0 ? "amber" : "slate"} href="/admin/careers/data-requests" />
        <StatCard label="اعلان‌های در صف ارسال" value={fa(queuedNotifications)} hint="ارسال واقعی پیامک نیازمند تأیید محیطی است" tone="slate" href="/admin/careers/notifications" />
      </section>

      {(capacityWatch.length > 0 || aiFailed > 0 || poolExpired > 0) && (
        <section aria-label="هشدارها" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-900">
          <h2 className="text-sm font-extrabold">نیازمند توجه</h2>
          <ul className="mt-2 list-inside list-disc space-y-1">
            {overCapacity.length > 0 && <li>{fa(overCapacity.length)} موقعیت پذیرای درخواست بیش از ظرفیت اعلام‌شده درخواست فعال دارد؛ وضعیت موقعیت را بازبینی کنید.</li>}
            {overCapacity.length === 0 && capacityWatch.length > 0 && <li>{fa(capacityWatch.length)} موقعیت به ظرفیت اعلام‌شده رسیده است (ظرفیت عددی فقط ظرفیت اعلامی است و مانع ثبت درخواست نمی‌شود).</li>}
            {aiFailed > 0 && <li>{fa(aiFailed)} تحلیل هوشمند ناموفق است؛ پاسخ‌ها حفظ شده‌اند و مدیر می‌تواند از صفحه‌ی درخواست تحلیل را دوباره اجرا یا دستی امتیازدهی کند.</li>}
            {poolExpired > 0 && <li>{fa(poolExpired)} رکورد بانک استعدادها از نظر زمانی منقضی شده ولی هنوز غیرفعال نشده است؛ از صفحه‌ی بانک استعدادها پردازش انقضا را اجرا کنید.</li>}
          </ul>
        </section>
      )}

      <div className="grid gap-5 xl:grid-cols-3">
        <section className={`${ADMIN_CARD} xl:col-span-2`} aria-label="درخواست‌های اخیر">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-slate-900">درخواست‌های اخیر سامانه‌ی جدید</h2>
            <Link href="/admin/careers/applications" className="text-xs font-bold text-brand-700 hover:underline">
              همه‌ی درخواست‌ها
            </Link>
          </div>
          {recent.length === 0 ? (
            <p className="mt-3 rounded-xl bg-surface p-4 text-sm text-slate-500">هنوز درخواستی در سامانه‌ی جدید ثبت نشده است.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-slate-500">
                  <tr>
                    <th className="p-2 text-start">متقاضی</th>
                    <th className="p-2 text-start">موقعیت</th>
                    <th className="p-2 text-start">وضعیت</th>
                    <th className="p-2 text-start">ارزیابی</th>
                    <th className="p-2 text-start">تاریخ ثبت</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((a) => {
                    const cur = a.careerAssessments[0];
                    const aiFails = a.careerAIAnalyses.filter((x) => x.status === "FAILED").length;
                    return (
                      <tr key={a.id} className="border-t border-slate-100 align-top">
                        <td className="p-2">
                          <Link href={`/admin/careers/applications/${a.id}`} className="font-bold text-brand-700 hover:underline">
                            {a.fullName}
                          </Link>
                          <p dir="ltr" className="mt-0.5 font-mono text-[10px] text-slate-400">{a.trackingCode}</p>
                        </td>
                        <td className="p-2 leading-6 text-slate-600">{a.position?.title ?? "—"}</td>
                        <td className="p-2">{APPLICATION_STATUS_LABEL[normalizeApplicationStatus(a.status)]}</td>
                        <td className="p-2 leading-6 text-slate-600">
                          {cur
                            ? cur.status === "NOT_SCORED"
                              ? "ارزیابی‌نشده"
                              : `${fa(cur.totalScore !== null ? cur.totalScore.toFixed(2) : "—")} (${cur.status === "PARTIAL" ? "ناقص" : "کامل"})`
                            : "بدون ارزیابی"}
                          {aiFails > 0 && <span className="ms-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">{fa(aiFails)} تحلیل ناموفق</span>}
                        </td>
                        <td className="p-2 text-slate-500">{faDate(a.createdAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className={ADMIN_CARD} aria-label="وضعیت محیط اجرا">
          <h2 className="text-base font-extrabold text-slate-900">وضعیت محیط اجرا</h2>
          <ul className="mt-3 space-y-2 text-xs leading-6">
            <li className="flex items-center justify-between gap-2 rounded-xl bg-surface p-3">
              <span className="text-slate-600">ارسال واقعی پیامک</span>
              <span className={`rounded-full px-2.5 py-0.5 font-bold ${smsEnabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-slate-700"}`}>{smsEnabled ? "فعال" : "غیرفعال (ایمن)"}</span>
            </li>
            <li className="flex items-center justify-between gap-2 rounded-xl bg-surface p-3">
              <span className="text-slate-600">تحلیل‌گر متن</span>
              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 font-bold text-brand-700">{aiExternal ? "سرویس خارجی تأییدشده" : "محلی قاعده‌محور (local-rubric)"}</span>
            </li>
            <li className="flex items-center justify-between gap-2 rounded-xl bg-surface p-3">
              <span className="text-slate-600">تبدیل گفتار به متن صوت</span>
              <span className={`rounded-full px-2.5 py-0.5 font-bold ${sttEnabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-slate-700"}`}>{sttEnabled ? "پیکربندی‌شده" : "پیکربندی‌نشده (اختیاری)"}</span>
            </li>
          </ul>
          <p className="mt-3 text-[11px] leading-6 text-slate-500">
            بدون تنظیم صریح محیطی، هیچ پیامک واقعی ارسال و هیچ داده‌ی متقاضی به سرویس هوش مصنوعی خارجی فرستاده نمی‌شود. اعلان‌ها در صف می‌مانند و تحلیل محلی به‌صورت پیش‌فرض انجام می‌شود.
          </p>
        </section>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className={ADMIN_CARD} aria-label="توزیع وضعیت درخواست‌ها">
          <h2 className="text-base font-extrabold text-slate-900">توزیع درخواست‌ها بر اساس وضعیت داخلی</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {APPLICATION_STATUS_KEYS.map((key) => (
              <Link key={key} href={`/admin/careers/applications?status=${key}`} className="rounded-xl border border-slate-100 bg-surface px-3 py-2 text-xs transition hover:border-brand-200">
                <span className="block text-slate-500">{APPLICATION_STATUS_LABEL[key]}</span>
                <span className="mt-0.5 block text-base font-extrabold text-slate-800">{fa(statusCount.get(key) ?? 0)}</span>
              </Link>
            ))}
            {legacyRawCounts.map((r) => (
              <div key={r.key} className="rounded-xl border border-dashed border-slate-200 bg-white px-3 py-2 text-xs">
                <span className="block text-slate-500">فرم قدیمی خام: {r.label}</span>
                <span className="mt-0.5 block text-base font-extrabold text-slate-800">{fa(r.count)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className={ADMIN_CARD} aria-label="تنظیمات زمان اجرا">
          <h2 className="text-base font-extrabold text-slate-900">تنظیمات قابل تغییر زمان اجرا</h2>
          <p className="mt-1 text-[11px] leading-6 text-slate-500">
            این مقادیر در پایگاه داده ذخیره می‌شوند و بدون تغییر کد قابل تنظیم‌اند. تغییر پیش‌فرض دوره‌ی آزمایشی فقط روی دوره‌های جدید اثر دارد.
          </p>
          <div className="mt-3">
            <AdminActionForm action={saveCareersRuntimeSettingsAction} submitLabel="ذخیره‌ی تنظیمات" className="grid gap-3 sm:grid-cols-2 sm:items-end">
              <div>
                <label htmlFor="trialDefaultDays" className={ADMIN_LABEL}>
                  روزهای پیش‌فرض دوره‌ی آزمایشی (۱ تا ۳۰)
                </label>
                <input id="trialDefaultDays" name="trialDefaultDays" type="number" min={1} max={30} step={1} defaultValue={defaultTrialDays} required className={ADMIN_INPUT} />
              </div>
              <div>
                <label htmlFor="talentPoolRetentionDays" className={ADMIN_LABEL}>
                  مدت نگهداری بانک استعدادها (۳۰ تا ۷۳۰ روز)
                </label>
                <input id="talentPoolRetentionDays" name="talentPoolRetentionDays" type="number" min={30} max={730} step={1} defaultValue={retentionDays} required className={ADMIN_INPUT} />
              </div>
              <div className="sm:col-span-2">
                <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
              </div>
            </AdminActionForm>
          </div>
          <p className="mt-3 rounded-xl bg-surface p-3 text-[11px] leading-6 text-slate-500">
            دوره‌ی آزمایشی فقط با توافق صریح، شرایط مکتوب و جبران خدمات مشخص ثبت می‌شود؛ تصمیم‌های پایان دوره هیچ‌گاه به رد خودکار منجر نمی‌شوند.
          </p>
        </section>
      </div>

      <section className={ADMIN_CARD} aria-label="وضعیت موقعیت‌ها">
        <h2 className="text-base font-extrabold text-slate-900">موقعیت‌ها و ظرفیت</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-slate-500">
              <tr>
                <th className="p-2 text-start">موقعیت</th>
                <th className="p-2 text-start">دسته‌بندی</th>
                <th className="p-2 text-start">وضعیت</th>
                <th className="p-2 text-start">ظرفیت اعلامی</th>
                <th className="p-2 text-start">درخواست‌های فعال</th>
              </tr>
            </thead>
            <tbody>
              {positions.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-4 text-slate-500">هنوز موقعیتی ثبت نشده است.</td>
                </tr>
              )}
              {positions.map((p) => {
                const count = p._count.applications;
                const over = p.capacity !== null && count > p.capacity;
                return (
                  <tr key={p.id} className="border-t border-slate-100">
                    <td className="p-2 font-bold text-slate-800">
                      <Link href={`/admin/careers/positions?edit=${p.id}`} className="hover:text-brand-700 hover:underline">{p.title}</Link>
                    </td>
                    <td className="p-2 text-slate-600">{p.category.title}{!p.category.active && " (دسته غیرفعال)"}</td>
                    <td className="p-2">{positionStatusMeta(p.status).label}{!p.active && " · غیرفعال"}</td>
                    <td className="p-2">{p.capacity === null ? "نامحدود/نامشخص" : fa(p.capacity)}</td>
                    <td className={`p-2 font-bold ${over ? "text-rose-700" : "text-slate-700"}`}>{fa(count)}{over && " (بیش از ظرفیت)"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-[11px] leading-6 text-slate-400">آخرین به‌روزرسانی محاسبه: {faDateTime(now)}</p>
    </div>
  );
}
