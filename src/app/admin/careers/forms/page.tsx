import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminModule } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { ADMIN_CARD, ADMIN_INPUT, ADMIN_LABEL, fa, faDateTime } from "@/lib/careers/admin-ui";
import AdminActionForm from "@/components/admin/careers/AdminActionForm";
import { createCareerFormAction } from "@/server/careers-admin";

export const metadata: Metadata = { title: "مدیریت فرم‌های همکاری" };
export const dynamic = "force-dynamic";

const FORM_KIND_LABEL: Record<string, string> = {
  STANDARD: "استاندارد (فرم عمومی)",
  SUPPORT_LEGACY: "فرم قدیمی ۳۸ سؤالی پشتیبانی",
  SPECIALIZED: "تخصصی موقعیت",
};

export default async function AdminCareersFormsPage() {
  await requireAdminModule("careers");
  const forms = await db.careerForm.findMany({
    orderBy: [{ createdAt: "asc" }],
    include: {
      versions: { orderBy: { version: "desc" }, select: { id: true, version: true, status: true, publishedAt: true, createdAt: true } },
      positions: { select: { id: true, title: true, slug: true }, orderBy: { title: "asc" } },
    },
  });

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-extrabold text-slate-900">فرم‌ها و نسخه‌های منتشرشده</h1>
        <p className="mt-1 max-w-4xl text-xs leading-6 text-slate-500">
          هر موقعیت به یک فرم تخصصی متصل است. تعریف فرم (سؤالات، گزینه‌ها، وزن‌ها، معیارهای تحلیل هوشمند) و پیکربندی امتیازدهی به‌صورت JSON معتبرسنجی‌شده ویرایش و به‌صورت نسخه‌ی جدید و تغییرناپذیر منتشر می‌شود. نسخه‌های قبلی هرگز تغییر نمی‌کنند و هر درخواست با نسخه‌ی زمان ثبت خودش ارزیابی می‌شود.
        </p>
      </header>

      <section className={ADMIN_CARD} aria-label="ساخت فرم جدید">
        <h2 className="text-base font-extrabold text-slate-900">ساخت فرم جدید</h2>
        <p className="mt-1 text-[11px] leading-6 text-slate-500">فرم جدید بدون نسخه‌ی منتشرشده ساخته می‌شود؛ سپس از صفحه‌ی فرم، نسخه‌ی اول را منتشر کنید.</p>
        <div className="mt-3">
          <AdminActionForm
            action={createCareerFormAction}
            submitLabel="ساخت فرم"
            pendingLabel="در حال ساخت…"
            buttonClassName="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <label htmlFor="form-title" className={ADMIN_LABEL}>عنوان فرم (۲ تا 120 نویسه)</label>
                <input id="form-title" name="title" type="text" minLength={2} maxLength={120} required className={ADMIN_INPUT} />
              </div>
              <div>
                <label htmlFor="form-key" className={ADMIN_LABEL}>کلید یکتا (حروف کوچک انگلیسی، عدد، - و _)</label>
                <input id="form-key" name="key" type="text" dir="ltr" pattern="[a-z0-9][a-z0-9_\-]{1,48}" minLength={2} maxLength={49} required placeholder="مثلاً: support-new" className={ADMIN_INPUT} />
              </div>
              <div>
                <label htmlFor="form-kind" className={ADMIN_LABEL}>نوع فرم</label>
                <select id="form-kind" name="kind" defaultValue="SPECIALIZED" className={ADMIN_INPUT}>
                  {Object.entries(FORM_KIND_LABEL).map(([k, label]) => (
                    <option key={k} value={k}>{label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="form-desc" className={ADMIN_LABEL}>توضیح کوتاه (اختیاری)</label>
                <input id="form-desc" name="description" type="text" maxLength={1000} className={ADMIN_INPUT} />
              </div>
            </div>
          </AdminActionForm>
        </div>
      </section>

      <section className={ADMIN_CARD} aria-label="فهرست فرم‌ها">
        <h2 className="text-base font-extrabold text-slate-900">فرم‌ها ({fa(forms.length)})</h2>
        {forms.length === 0 ? (
          <p className="mt-3 rounded-xl bg-surface p-4 text-sm text-slate-500">هنوز فرمی ثبت نشده است.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[900px] text-xs">
              <thead className="text-slate-500">
                <tr>
                  <th className="p-2 text-start">فرم</th>
                  <th className="p-2 text-start">کلید</th>
                  <th className="p-2 text-start">نوع</th>
                  <th className="p-2 text-start">وضعیت</th>
                  <th className="p-2 text-start">نسخه‌ها</th>
                  <th className="p-2 text-start">موقعیت‌های متصل</th>
                  <th className="p-2 text-start">اقدام</th>
                </tr>
              </thead>
              <tbody>
                {forms.map((f) => {
                  const latest = f.versions[0];
                  return (
                    <tr key={f.id} className="border-t border-slate-100 align-top">
                      <td className="p-2">
                        <p className="font-bold text-slate-800">{f.title}</p>
                        {f.description && <p className="mt-0.5 max-w-md leading-6 text-slate-500">{f.description}</p>}
                      </td>
                      <td dir="ltr" className="p-2 text-start font-mono text-[10px] text-slate-500">{f.key}</td>
                      <td className="p-2 leading-6 text-slate-600">{FORM_KIND_LABEL[f.kind] ?? f.kind}</td>
                      <td className="p-2">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${f.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                          {f.active ? "فعال" : "غیرفعال"}
                        </span>
                      </td>
                      <td className="p-2 leading-6 text-slate-600">
                        {latest ? (
                          <>
                            <span className="font-bold text-slate-800">آخرین: نسخه‌ی {fa(latest.version)}</span>
                            <span className={`ms-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${latest.status === "PUBLISHED" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                              {latest.status === "PUBLISHED" ? "منتشرشده" : latest.status}
                            </span>
                            <span className="block text-[10px] text-slate-400">
                              {fa(f.versions.length)} نسخه · انتشار: {latest.publishedAt ? faDateTime(latest.publishedAt) : "—"}
                            </span>
                          </>
                        ) : (
                          <span className="text-amber-700">بدون نسخه‌ی منتشرشده</span>
                        )}
                      </td>
                      <td className="p-2 leading-6 text-slate-600">
                        {f.positions.length === 0 ? (
                          <span className="text-slate-400">به موقعیتی متصل نیست</span>
                        ) : (
                          <ul className="space-y-0.5">
                            {f.positions.map((p) => (
                              <li key={p.id}>
                                <Link href={`/admin/careers/positions?edit=${p.id}`} className="text-brand-700 hover:underline">{p.title}</Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td className="whitespace-nowrap p-2">
                        <Link href={`/admin/careers/forms/${f.id}`} className="font-bold text-brand-700 hover:underline">ویرایش و نسخه‌ها</Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
