import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminModule } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import {
  APPLICATION_STATUS_KEYS,
  APPLICATION_STATUS_LABEL,
  LEGACY_STATUS_MAP,
  isCareerApplicationStatus,
  normalizeApplicationStatus,
  positionStatusMeta,
  publicStatusFor,
} from "@/lib/careers/status";
import { APPLICATION_SOURCE_LABEL } from "@/lib/careers/admin";
import { ADMIN_CARD, ADMIN_INPUT, ADMIN_LABEL, fa, faDate, parseStoredJson } from "@/lib/careers/admin-ui";
import { DEFAULT_SCORE_BANDS } from "@/lib/careers/types";

export const metadata: Metadata = { title: "درخواست‌های همکاری | مدیریت" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;
const BAND_LABELS = new Map<string, string>(DEFAULT_SCORE_BANDS.map((b) => [b.key, b.label]));

type Props = {
  searchParams: Promise<{
    q?: string;
    status?: string;
    positionId?: string;
    source?: string;
    band?: string;
    page?: string;
  }>;
};

type Filters = { q: string; status: string; positionId: string; source: string; band: string; page: number };

function parseFilters(raw: Awaited<Props["searchParams"]>): Filters {
  const q = (raw.q ?? "").trim().slice(0, 100);
  const statusRaw = (raw.status ?? "").trim().slice(0, 40);
  const status = isCareerApplicationStatus(statusRaw) || Object.hasOwn(LEGACY_STATUS_MAP, statusRaw) ? statusRaw : "";
  const positionId = (raw.positionId ?? "").trim().slice(0, 60);
  const sourceRaw = (raw.source ?? "").trim().toUpperCase();
  const source = sourceRaw === "CAREERS" || sourceRaw === "LEGACY" ? sourceRaw : "";
  const bandRaw = (raw.band ?? "").trim().slice(0, 40);
  const band = /^[A-Za-z0-9_]+$/.test(bandRaw) ? bandRaw : "";
  const pageNum = Number((raw.page ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))));
  const page = Number.isInteger(pageNum) && pageNum > 0 ? Math.min(pageNum, 5000) : 1;
  return { q, status, positionId, source, band, page };
}

function buildWhere(f: Filters): Prisma.JobApplicationWhereInput {
  const where: Prisma.JobApplicationWhereInput = {};
  if (f.source) where.source = f.source;
  if (f.positionId) where.positionId = f.positionId;
  if (f.q) {
    const upper = f.q.toUpperCase();
    where.OR = [
      { fullName: { contains: f.q } },
      { phone: { contains: f.q } },
      { trackingCode: { contains: upper } },
      { reference: { contains: upper } },
    ];
  }
  if (f.status) {
    if (isCareerApplicationStatus(f.status)) {
      const legacyEquivalents = Object.entries(LEGACY_STATUS_MAP)
        .filter(([, mapped]) => mapped === f.status)
        .map(([rawKey]) => rawKey);
      where.status = { in: [f.status, ...legacyEquivalents] };
    } else {
      where.status = f.status;
    }
  }
  if (f.band) where.careerAssessments = { some: { isCurrent: true, bandKey: f.band } };
  return where;
}

function queryString(f: Filters, overrides: Record<string, string | number | undefined> = {}): string {
  const merged: Record<string, string | number | undefined> = {
    q: f.q || undefined,
    status: f.status || undefined,
    positionId: f.positionId || undefined,
    source: f.source || undefined,
    band: f.band || undefined,
    page: f.page > 1 ? f.page : undefined,
    ...overrides,
  };
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(merged)) {
    if (v !== undefined && v !== "") params.set(k, String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}

export default async function AdminCareersApplicationsPage({ searchParams }: Props) {
  await requireAdminModule("careers");
  const filters = parseFilters(await searchParams);
  const where = buildWhere(filters);

  const [rows, total, positions, matchingForCompare] = await Promise.all([
    db.jobApplication.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        fullName: true,
        trackingCode: true,
        reference: true,
        source: true,
        status: true,
        createdAt: true,
        position: { select: { id: true, title: true, slug: true, status: true, active: true } },
        formVersion: { select: { version: true, form: { select: { title: true, key: true } } } },
        careerAssessments: {
          where: { isCurrent: true },
          take: 1,
          select: { status: true, totalScore: true, bandKey: true, completedWeightPct: true, componentsJson: true },
        },
        careerAIAnalyses: { select: { status: true } },
        user: { select: { id: true, phoneVerifiedAt: true } },
        _count: { select: { careerAttachments: true } },
      },
    }),
    db.jobApplication.count({ where }),
    db.careerPosition.findMany({
      orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
      select: { id: true, title: true, status: true, active: true },
    }),
    filters.positionId
      ? db.jobApplication.findMany({
          where,
          select: {
            id: true,
            formVersionId: true,
            position: { select: { title: true } },
            formVersion: { select: { version: true, form: { select: { title: true, key: true } } } },
            careerAssessments: {
              where: { isCurrent: true },
              take: 1,
              select: { status: true, totalScore: true, bandKey: true, completedWeightPct: true },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const selectedPosition = positions.find((p) => p.id === filters.positionId) ?? null;

  // مقایسه فقط میان درخواست‌های همان موقعیت و دقیقاً همان نسخه‌ی فرم (formVersionId)
  const compareGroups = new Map<
    string,
    {
      formTitle: string;
      formKey: string;
      version: number;
      count: number;
      scored: number;
      sumTotal: number;
      sumCompleted: number;
      bands: Map<string, number>;
      partial: number;
      notScored: number;
    }
  >();
  let unversionedCount = 0;
  if (filters.positionId) {
    for (const a of matchingForCompare) {
      if (!a.formVersionId || !a.formVersion) {
        unversionedCount++;
        continue;
      }
      const key = a.formVersionId;
      let g = compareGroups.get(key);
      if (!g) {
        g = {
          formTitle: a.formVersion.form.title,
          formKey: a.formVersion.form.key,
          version: a.formVersion.version,
          count: 0,
          scored: 0,
          sumTotal: 0,
          sumCompleted: 0,
          bands: new Map(),
          partial: 0,
          notScored: 0,
        };
        compareGroups.set(key, g);
      }
      g.count++;
      const cur = a.careerAssessments[0];
      if (!cur || cur.status === "NOT_SCORED") {
        g.notScored++;
        continue;
      }
      g.sumCompleted += cur.completedWeightPct ?? 0;
      if (cur.status === "PARTIAL") g.partial++;
      if (cur.totalScore !== null) {
        g.scored++;
        g.sumTotal += cur.totalScore;
        if (cur.bandKey) g.bands.set(cur.bandKey, (g.bands.get(cur.bandKey) ?? 0) + 1);
      }
    }
  }
  const compareList = Array.from(compareGroups.values()).sort((a, b) => a.version - b.version || a.formKey.localeCompare(b.formKey));
  const exportBase = queryString({ ...filters, page: 1 });
  const exportQuery = (format: "csv" | "xlsx") => `${exportBase}${exportBase ? "&" : "?"}format=${format}`;
  const pageHref = (p: number) => `/admin/careers/applications${queryString(filters, { page: p })}`;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">درخواست‌های همکاری</h1>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            {fa(total)} درخواست مطابق فیلترها. امتیازها، باندها و تحلیل‌های هوشمند داخلی و محرمانه‌اند و هرگز در صفحات عمومی نمایش داده نمی‌شوند.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/admin/careers/export${exportQuery("csv")}`} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-brand-300">
            خروجی CSV (با ثبت حسابرسی)
          </a>
          <a href={`/api/admin/careers/export${exportQuery("xlsx")}`} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-brand-300">
            خروجی Excel (XLSX)
          </a>
        </div>
      </header>

      <form method="get" action="/admin/careers/applications" className={`${ADMIN_CARD} grid gap-3 sm:grid-cols-2 xl:grid-cols-6`}>
        <div className="xl:col-span-2">
          <label htmlFor="q" className={ADMIN_LABEL}>جست‌وجو (نام، موبایل، کد پیگیری، مرجع)</label>
          <input id="q" name="q" defaultValue={filters.q} maxLength={100} className={ADMIN_INPUT} placeholder="مثلاً نام یا کد پیگیری" />
        </div>
        <div>
          <label htmlFor="status" className={ADMIN_LABEL}>وضعیت داخلی</label>
          <select id="status" name="status" defaultValue={filters.status} className={ADMIN_INPUT}>
            <option value="">همه وضعیت‌ها</option>
            {APPLICATION_STATUS_KEYS.map((k) => (
              <option key={k} value={k}>{APPLICATION_STATUS_LABEL[k]}</option>
            ))}
            <optgroup label="وضعیت خام فرم قدیمی">
              {Object.keys(LEGACY_STATUS_MAP).map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </optgroup>
          </select>
        </div>
        <div>
          <label htmlFor="positionId" className={ADMIN_LABEL}>موقعیت</label>
          <select id="positionId" name="positionId" defaultValue={filters.positionId} className={ADMIN_INPUT}>
            <option value="">همه موقعیت‌ها</option>
            {positions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} — {positionStatusMeta(p.status).label}{!p.active ? " (غیرفعال)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="source" className={ADMIN_LABEL}>منبع</label>
          <select id="source" name="source" defaultValue={filters.source} className={ADMIN_INPUT}>
            <option value="">همه منابع</option>
            <option value="CAREERS">{APPLICATION_SOURCE_LABEL.CAREERS}</option>
            <option value="LEGACY">{APPLICATION_SOURCE_LABEL.LEGACY}</option>
          </select>
        </div>
        <div>
          <label htmlFor="band" className={ADMIN_LABEL}>باند امتیاز</label>
          <select id="band" name="band" defaultValue={filters.band} className={ADMIN_INPUT}>
            <option value="">همه باندها</option>
            {DEFAULT_SCORE_BANDS.map((b) => (
              <option key={b.key} value={b.key}>{b.label}</option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-6">
          <button type="submit" className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700">اعمال فیلتر</button>
          <Link href="/admin/careers/applications" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 hover:border-brand-300">
            حذف فیلترها
          </Link>
        </div>
      </form>

      {filters.positionId && (
        <section className={ADMIN_CARD} aria-label="مقایسه‌ی درخواست‌های موقعیت">
          <h2 className="text-base font-extrabold text-slate-900">مقایسه در «{selectedPosition?.title ?? "موقعیت انتخاب‌شده"}»</h2>
          <p className="mt-1 text-[11px] leading-6 text-slate-500">
            مقایسه فقط میان درخواست‌های همین موقعیت و در گروه‌های هم‌نسخه (یکسان بودن نسخه‌ی فرم) انجام می‌شود؛ امتیازهای نسخه‌های مختلف فرم یا رکوردهای قدیمی با هم ترکیب نمی‌شوند.
          </p>
          {compareList.length === 0 ? (
            <p className="mt-3 rounded-xl bg-surface p-3 text-xs text-slate-500">درخواستی با نسخه‌ی فرم برای این موقعیت در فیلتر فعلی وجود ندارد.</p>
          ) : (
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {compareList.map((g) => (
                <div key={`${g.formKey}-v${g.version}`} className="rounded-2xl border border-slate-100 bg-surface p-3">
                  <p className="text-sm font-extrabold text-slate-800">
                    {g.formTitle} — نسخه‌ی {fa(g.version)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {fa(g.count)} درخواست · {fa(g.scored)} ارزیابی‌شده · {fa(g.partial)} ناقص · {fa(g.notScored)} بدون ارزیابی
                  </p>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl bg-white p-2">
                      <dt className="text-slate-500">میانگین امتیاز کل</dt>
                      <dd className="mt-0.5 text-base font-extrabold text-brand-700">{g.scored ? fa((g.sumTotal / g.scored).toFixed(2)) : "—"}</dd>
                    </div>
                    <div className="rounded-xl bg-white p-2">
                      <dt className="text-slate-500">میانگین وزن تکمیل‌شده</dt>
                      <dd className="mt-0.5 text-base font-extrabold text-slate-700">
                        {g.count - g.notScored > 0 ? fa((g.sumCompleted / (g.count - g.notScored)).toFixed(1)) : "—"}٪
                      </dd>
                    </div>
                  </dl>
                  <ul className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
                    {Array.from(g.bands.entries()).map(([bandKey, count]) => (
                      <li key={bandKey} className="rounded-full bg-white px-2 py-0.5 font-bold text-slate-600">
                        {BAND_LABELS.get(bandKey) ?? bandKey}: {fa(count)}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {unversionedCount > 0 && (
            <p className="mt-2 text-[11px] leading-6 text-amber-700">{fa(unversionedCount)} رکورد بدون نسخه‌ی فرم (قدیمی) در مقایسه لحاظ نشد.</p>
          )}
        </section>
      )}

      <section className={ADMIN_CARD} aria-label="فهرست درخواست‌ها">
        {rows.length === 0 ? (
          <p className="rounded-xl bg-surface p-5 text-sm text-slate-500">درخواستی مطابق فیلترها پیدا نشد.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-xs">
              <thead className="text-slate-500">
                <tr>
                  <th className="p-2 text-start">متقاضی</th>
                  <th className="p-2 text-start">موقعیت</th>
                  <th className="p-2 text-start">منبع / نسخه‌ی فرم</th>
                  <th className="p-2 text-start">وضعیت داخلی</th>
                  <th className="p-2 text-start">وضعیت نمایشی متقاضی</th>
                  <th className="p-2 text-start">ارزیابی فعلی</th>
                  <th className="p-2 text-start">تحلیل / پیوست</th>
                  <th className="p-2 text-start">تاریخ ثبت</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const cur = a.careerAssessments[0];
                  const parsed = parseStoredJson<{ bandLabel?: string }>(cur?.componentsJson, {});
                  const bandLabel = cur?.bandKey ? parsed.bandLabel ?? BAND_LABELS.get(cur.bandKey) ?? cur.bandKey : null;
                  const aiFailed = a.careerAIAnalyses.filter((x) => x.status === "FAILED").length;
                  const aiPending = a.careerAIAnalyses.filter((x) => x.status === "PENDING" || x.status === "PROCESSING").length;
                  const pubLabel = publicStatusFor(a.status).label;
                  const internalLabel = APPLICATION_STATUS_LABEL[normalizeApplicationStatus(a.status)];
                  const rawLegacy = a.source === "LEGACY" && a.status !== normalizeApplicationStatus(a.status) ? ` (خام: ${a.status})` : "";
                  return (
                    <tr key={a.id} className="border-t border-slate-100 align-top">
                      <td className="p-2">
                        <Link href={`/admin/careers/applications/${a.id}`} className="font-bold text-brand-700 hover:underline">
                          {a.fullName}
                        </Link>
                        <p dir="ltr" className="mt-0.5 font-mono text-[10px] text-slate-400">{a.trackingCode ?? a.reference}</p>
                        {a.user?.phoneVerifiedAt && <p className="mt-0.5 text-[10px] text-emerald-700">موبایل تأییدشده</p>}
                      </td>
                      <td className="p-2 leading-6 text-slate-600">{a.position?.title ?? "—"}</td>
                      <td className="p-2 leading-6 text-slate-600">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${a.source === "CAREERS" ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-600"}`}>
                          {APPLICATION_SOURCE_LABEL[a.source] ?? a.source}
                        </span>
                        {a.formVersion && (
                          <p className="mt-1 text-[10px] text-slate-500">{a.formVersion.form.title} · نسخه‌ی {fa(a.formVersion.version)}</p>
                        )}
                      </td>
                      <td className="p-2 leading-6 text-slate-700">{internalLabel}{rawLegacy}</td>
                      <td className="p-2 leading-6 text-slate-500">{pubLabel}</td>
                      <td className="p-2 leading-6 text-slate-600">
                        {cur && cur.status !== "NOT_SCORED" ? (
                          <>
                            <span className="font-extrabold text-slate-800">{fa(cur.totalScore !== null ? cur.totalScore.toFixed(2) : "—")}</span>
                            {bandLabel && <span className="ms-1 rounded bg-surface px-1.5 py-0.5 text-[10px] font-bold text-slate-600">{bandLabel}</span>}
                            <p className="mt-0.5 text-[10px] text-slate-400">
                              {cur.status === "PARTIAL" ? `ناقص · وزن تکمیل‌شده ${fa(cur.completedWeightPct.toFixed(1))}٪` : "کامل"}
                            </p>
                          </>
                        ) : (
                          <span className="text-slate-400">{a.source === "LEGACY" ? "خارج از موتور جدید" : "بدون ارزیابی"}</span>
                        )}
                      </td>
                      <td className="p-2 leading-6 text-slate-600">
                        {a.careerAIAnalyses.length > 0 ? (
                          <span>
                            {fa(a.careerAIAnalyses.length)} تحلیل
                            {aiFailed > 0 && <span className="ms-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">{fa(aiFailed)} ناموفق</span>}
                            {aiPending > 0 && <span className="ms-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">{fa(aiPending)} در صف</span>}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                        {a._count.careerAttachments > 0 && <p className="mt-0.5 text-[10px] text-slate-500">{fa(a._count.careerAttachments)} پیوست</p>}
                      </td>
                      <td className="whitespace-nowrap p-2 text-slate-500">{faDate(a.createdAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <nav aria-label="صفحه‌بندی درخواست‌ها" className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">صفحه‌ی {fa(filters.page)} از {fa(totalPages)}</span>
            <div className="flex items-center gap-2">
              {filters.page > 1 && (
                <Link href={pageHref(filters.page - 1)} className="rounded-lg border border-slate-200 px-3 py-1.5 font-bold text-slate-700 hover:border-brand-300">
                  صفحه‌ی قبل
                </Link>
              )}
              {filters.page < totalPages && (
                <Link href={pageHref(filters.page + 1)} className="rounded-lg border border-slate-200 px-3 py-1.5 font-bold text-slate-700 hover:border-brand-300">
                  صفحه‌ی بعد
                </Link>
              )}
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}
