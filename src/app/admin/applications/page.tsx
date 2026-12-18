import type { Metadata } from "next";
import { requireAdminModule } from "@/lib/auth/guards";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/guards";
import { formatJalali } from "@/lib/jalali";
import { toEnglishDigits } from "@/lib/validation";
import { APPLICATION_STATUS, PRIORITY, type ApplicationStatus, type PriorityKey } from "@/lib/applicant";

export const metadata: Metadata = { title: "درخواست‌های همکاری" };

function fa(value: number | string) {
  return String(value).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

type Props = { searchParams: Promise<{ q?: string; status?: string }> };

export default async function AdminApplications({ searchParams }: Props) {
  await requireAdminModule("applications");
  await requireAdmin();
  const { q = "", status = "" } = await searchParams;
  const term = toEnglishDigits(q.trim());
  const statusFilter = Object.hasOwn(APPLICATION_STATUS, status) ? status : "";

  const [list, total, fresh, scored, shortlisted] = await Promise.all([
    db.jobApplication.findMany({
      where: {
        source: "LEGACY",
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(term
          ? {
              OR: [
                { fullName: { contains: term } },
                { phone: { contains: term } },
                { reference: { contains: term.toUpperCase() } },
              ],
            }
          : {}),
      },
      include: { score: { select: { finalScore: true, priority: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.jobApplication.count({ where: { source: "LEGACY" } }),
    db.jobApplication.count({ where: { source: "LEGACY", status: "NEW" } }),
    db.jobApplicationScore.count({ where: { application: { source: "LEGACY" } } }),
    db.jobApplication.count({ where: { source: "LEGACY", status: "SHORTLISTED" } }),
  ]);

  const cards = [
    { label: "کل درخواست‌ها", value: total },
    { label: "در انتظار بررسی", value: fresh },
    { label: "امتیازدهی‌شده", value: scored },
    { label: "لیست کوتاه", value: shortlisted },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold">درخواست‌های همکاری</h1>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            امتیازها و یادداشت‌های این صفحه محرمانه‌اند و فقط برای ادمین نمایش داده می‌شوند؛ متقاضی هیچ‌کدام را نمی‌بیند.
            این صفحه فقط رکوردهای قدیمی (۳۸ سؤالی) را نشان می‌دهد؛{" "}
            <Link href="/admin/careers/applications" className="font-bold text-brand-700 hover:underline">
              درخواست‌های سامانه‌ی جدید همکاری
            </Link>{" "}
            در پنل فرصت‌های همکاری است.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{c.label}</p>
            <p className="mt-1 text-2xl font-extrabold text-brand-700">{fa(c.value)}</p>
          </div>
        ))}
      </div>

      <form className="mt-5 flex flex-wrap gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="نام، شماره تماس یا کد پیگیری"
          className="min-w-56 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
        />
        <select name="status" defaultValue={statusFilter} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
          <option value="">همه‌ی وضعیت‌ها</option>
          {Object.entries(APPLICATION_STATUS).map(([key, value]) => (
            <option key={key} value={key}>
              {value.label}
            </option>
          ))}
        </select>
        <button className="rounded-xl bg-brand-600 px-4 py-2 text-sm text-white">فیلتر</button>
      </form>

      {list.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">درخواستی با این فیلتر پیدا نشد.</p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-surface text-slate-500">
              <tr>
                <th className="p-3 text-start">متقاضی</th>
                <th className="p-3 text-start">تماس</th>
                <th className="p-3 text-start">تحصیلات</th>
                <th className="p-3 text-start">تاریخ</th>
                <th className="p-3 text-start">وضعیت</th>
                <th className="p-3 text-start">امتیاز</th>
                <th className="p-3 text-start"> </th>
              </tr>
            </thead>
            <tbody>
              {list.map((a) => {
                const statusInfo = APPLICATION_STATUS[a.status as ApplicationStatus] ?? APPLICATION_STATUS.NEW;
                const priority = a.score ? (a.score.priority as PriorityKey) : null;
                const priorityInfo = priority ? (PRIORITY[priority] ?? PRIORITY.VERY_LOW) : null;
                return (
                  <tr key={a.id} className="border-t border-slate-100 align-top">
                    <td className="p-3">
                      <p className="font-bold">{a.fullName}</p>
                      <p className="mt-0.5 text-xs text-slate-400" dir="ltr">
                        {a.reference}
                        {a.audioUploadId ? " · 🎙" : ""}
                      </p>
                    </td>
                    <td className="p-3">
                      <p dir="ltr" className="text-slate-600">
                        {fa(a.phone)}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">سن {fa(a.age)}</p>
                    </td>
                    <td className="p-3 text-slate-600">{a.education}</td>
                    <td className="p-3 text-xs text-slate-500">{formatJalali(a.createdAt)}</td>
                    <td className="p-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs ${statusInfo.style}`}>{statusInfo.label}</span>
                    </td>
                    <td className="p-3">
                      {a.score ? (
                        <>
                          <p className="font-extrabold text-brand-700">{fa(a.score.finalScore)} / ۱۰۰</p>
                          {priorityInfo && <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] ${priorityInfo.style}`}>{priorityInfo.label}</span>}
                        </>
                      ) : (
                        <span className="text-xs text-slate-400">امتیازدهی نشده</span>
                      )}
                    </td>
                    <td className="p-3">
                      <Link href={`/admin/applications/${a.id}`} className="whitespace-nowrap rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-brand-700 hover:bg-brand-50">
                        بررسی و امتیاز
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
