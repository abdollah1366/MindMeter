import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminModule } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import {
  COOPERATION_TYPE_OPTIONS,
  PAYMENT_MODEL_OPTIONS,
  POSITION_STATUSES,
  isPositionAccepting,
  parseStringList,
  positionStatusMeta,
} from "@/lib/careers/status";
import { ADMIN_CARD, ADMIN_INPUT, ADMIN_LABEL, fa, faDateTime } from "@/lib/careers/admin-ui";
import AdminActionForm from "@/components/admin/careers/AdminActionForm";
import { saveCareerPositionAction } from "@/server/careers-admin";

export const metadata: Metadata = { title: "مدیریت موقعیت‌های همکاری" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ edit?: string; new?: string }> };

export default async function AdminCareersPositionsPage({ searchParams }: Props) {
  await requireAdminModule("careers");
  const sp = await searchParams;
  const editId = (sp.edit ?? "").trim();
  const creating = sp.new === "1";

  const [positions, categories, forms, editing] = await Promise.all([
    db.careerPosition.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: {
        category: { select: { id: true, title: true, active: true } },
        form: { select: { id: true, title: true, key: true, versions: { orderBy: { version: "desc" }, take: 1, select: { version: true, status: true } } } },
        _count: { select: { applications: true } },
      },
    }),
    db.careerCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { title: "asc" }], select: { id: true, title: true, active: true } }),
    db.careerForm.findMany({
      orderBy: { title: "asc" },
      select: {
        id: true,
        title: true,
        key: true,
        kind: true,
        active: true,
        _count: { select: { versions: true } },
      },
    }),
    editId ? db.careerPosition.findUnique({ where: { id: editId } }) : Promise.resolve(null),
  ]);

  const showForm = creating || Boolean(editing);
  const curTypes = editing ? parseStringList(editing.cooperationTypes) : [];
  const curPayments = editing ? parseStringList(editing.paymentModels) : [];
  const extraTypes = curTypes.filter((t) => !(COOPERATION_TYPE_OPTIONS as readonly string[]).includes(t));
  const extraPayments = curPayments.filter((p) => !(PAYMENT_MODEL_OPTIONS as readonly string[]).includes(p));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">موقعیت‌های همکاری</h1>
          <p className="mt-1 max-w-3xl text-xs leading-6 text-slate-500">
            عنوان، وضعیت، ظرفیت، مدل همکاری و پرداخت، دورکاری و متن‌ها همه از پایگاه داده مدیریت می‌شوند و بدون تغییر کد در صفحه‌ی عمومی نمایش داده می‌شوند. فعال بودن دسته‌بندی یا موقعیت به‌تنهایی به معنای جذب فعال نیست؛ وضعیت «در حال جذب» یا «ظرفیت محدود» (همراه با فعال بودن) پذیرای درخواست است.
          </p>
        </div>
        <Link href="/admin/careers/positions?new=1" className="rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white hover:bg-brand-700">
          + موقعیت جدید
        </Link>
      </header>

      {showForm && (
        <section className={ADMIN_CARD} aria-label={editing ? "ویرایش موقعیت" : "ساخت موقعیت جدید"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-slate-900">
              {editing ? `ویرایش موقعیت: ${editing.title}` : "ساخت موقعیت همکاری جدید"}
            </h2>
            <Link href="/admin/careers/positions" className="text-xs font-bold text-slate-500 hover:text-brand-700">بستن فرم</Link>
          </div>
          {!editing && forms.length === 0 && (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-800">
              هنوز فرمی تعریف نشده است؛ ابتدا از بخش «فرم‌ها و نسخه‌ها» فرم بسازید و نسخه‌ی منتشرشده داشته باشید.
            </p>
          )}
          <div className="mt-4">
            <AdminActionForm
              action={saveCareerPositionAction}
              hidden={editing ? { id: editing.id } : undefined}
              submitLabel={editing ? "ذخیره‌ی تغییرات موقعیت" : "ساخت موقعیت"}
              pendingLabel="در حال ذخیره…"
              buttonClassName="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="pos-title" className={ADMIN_LABEL}>عنوان موقعیت (۳ تا ۱۲۰ نویسه)</label>
                    <input id="pos-title" name="title" type="text" minLength={3} maxLength={120} required defaultValue={editing?.title ?? ""} className={ADMIN_INPUT} />
                  </div>
                  <div>
                    <label htmlFor="pos-slug" className={ADMIN_LABEL}>نامک (slug انگلیسی، مانند support-admin)</label>
                    <input id="pos-slug" name="slug" type="text" dir="ltr" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" minLength={2} maxLength={80} required defaultValue={editing?.slug ?? ""} className={ADMIN_INPUT} />
                    <p className="mt-1 text-[10px] leading-5 text-slate-400">نشانی عمومی: /careers/positions/&lt;slug&gt;</p>
                  </div>
                  <div>
                    <label htmlFor="pos-category" className={ADMIN_LABEL}>دسته‌بندی</label>
                    <select id="pos-category" name="categoryId" defaultValue={editing?.categoryId ?? ""} required className={ADMIN_INPUT}>
                      <option value="" disabled>انتخاب دسته‌بندی…</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}{!c.active ? " (غیرفعال)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pos-form" className={ADMIN_LABEL}>فرم تخصصی درخواست</label>
                    <select id="pos-form" name="formId" defaultValue={editing?.formId ?? ""} required className={ADMIN_INPUT}>
                      <option value="" disabled>انتخاب فرم…</option>
                      {forms.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.title} ({f.key}) — {fa(f._count.versions)} نسخه{!f.active ? " · غیرفعال" : ""}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[10px] leading-5 text-slate-400">فرم تخصصی مشخص می‌کند چه سؤالات، قواعد امتیازدهی و معیارهای تحلیلی برای این موقعیت استفاده شود؛ آخرین نسخه‌ی منتشرشده‌ی فرم هنگام ثبت درخواست به‌کار می‌رود.</p>
                  </div>
                  <div>
                    <label htmlFor="pos-icon" className={ADMIN_LABEL}>آیکون / ایموجی (حداکثر ۱۶ نویسه)</label>
                    <input id="pos-icon" name="icon" type="text" maxLength={16} defaultValue={editing?.icon ?? "💼"} className={ADMIN_INPUT} />
                  </div>
                  <div>
                    <label htmlFor="pos-status" className={ADMIN_LABEL}>وضعیت جذب</label>
                    <select id="pos-status" name="status" defaultValue={editing?.status ?? "COMING_SOON"} className={ADMIN_INPUT}>
                      {POSITION_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {positionStatusMeta(s).label} — {positionStatusMeta(s).description}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="pos-summary" className={ADMIN_LABEL}>خلاصه‌ی موقعیت (۱۰ تا ۱۵۰۰ نویسه)</label>
                    <textarea id="pos-summary" name="summary" rows={3} minLength={10} maxLength={1500} required defaultValue={editing?.summary ?? ""} className={ADMIN_INPUT} />
                  </div>
                  <div>
                    <label htmlFor="pos-capacity" className={ADMIN_LABEL}>ظرفیت اعلامی (عدد صحیح؛ خالی = نامحدود/نامشخص)</label>
                    <input id="pos-capacity" name="capacity" type="number" min={0} max={1000000} step={1} defaultValue={editing?.capacity ?? ""} className={ADMIN_INPUT} />
                    <p className="mt-1 text-[10px] leading-5 text-slate-400">ظرفیت فقط نمایشی/هشدار است و مانع ثبت درخواست نمی‌شود.</p>
                  </div>
                  <div>
                    <label htmlFor="pos-sort" className={ADMIN_LABEL}>ترتیب نمایش (عدد صحیح)</label>
                    <input id="pos-sort" name="sortOrder" type="number" step={1} min={-10000} max={10000} defaultValue={editing?.sortOrder ?? 0} className={ADMIN_INPUT} />
                  </div>
                  <label htmlFor="pos-active" className="flex items-start gap-2 rounded-xl bg-surface p-3 text-xs font-bold leading-6 text-slate-700">
                    <input id="pos-active" name="active" type="checkbox" defaultChecked={editing ? editing.active : true} className="mt-1" />
                    <span>فعال (نمایش در صفحه‌ی عمومی در صورت پذیرش دسته‌بندی و وضعیت)</span>
                  </label>
                  <label htmlFor="pos-featured" className="flex items-start gap-2 rounded-xl bg-surface p-3 text-xs font-bold leading-6 text-slate-700">
                    <input id="pos-featured" name="featured" type="checkbox" defaultChecked={editing?.featured ?? false} className="mt-1" />
                    <span>موقعیت شاخص (نمایش برجسته در صفحه‌ی اصلی همکاری)</span>
                  </label>
                </div>

                <div className="lg:col-span-2 grid gap-3 md:grid-cols-3">
                  <div>
                    <label htmlFor="pos-duties" className={ADMIN_LABEL}>شرح وظایف (۳ تا ۶۰۰۰ نویسه)</label>
                    <textarea id="pos-duties" name="duties" rows={5} minLength={3} maxLength={6000} required defaultValue={editing?.duties ?? ""} className={ADMIN_INPUT} />
                  </div>
                  <div>
                    <label htmlFor="pos-requirements" className={ADMIN_LABEL}>شرایط احراز (۳ تا ۶۰۰۰ نویسه)</label>
                    <textarea id="pos-requirements" name="requirements" rows={5} minLength={3} maxLength={6000} required defaultValue={editing?.requirements ?? ""} className={ADMIN_INPUT} />
                  </div>
                  <div>
                    <label htmlFor="pos-skills" className={ADMIN_LABEL}>مهارت‌های موردنیاز (۳ تا ۶۰۰۰ نویسه)</label>
                    <textarea id="pos-skills" name="skills" rows={5} minLength={3} maxLength={6000} required defaultValue={editing?.skills ?? ""} className={ADMIN_INPUT} />
                  </div>
                </div>

                <fieldset className="rounded-2xl border border-slate-100 p-3">
                  <legend className="px-1 text-xs font-extrabold text-slate-700">مدل‌های همکاری (حداقل یکی)</legend>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {COOPERATION_TYPE_OPTIONS.map((opt) => (
                      <label key={opt} className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
                        <input type="checkbox" name="cooperationTypes" value={opt} defaultChecked={curTypes.includes(opt)} />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                  <div className="mt-2">
                    <label htmlFor="pos-coop-extra" className={ADMIN_LABEL}>مدل‌های همکاری سفارشی (با ویرگول جدا کنید)</label>
                    <input id="pos-coop-extra" name="cooperationTypesExtra" type="text" defaultValue={extraTypes.join("، ")} className={ADMIN_INPUT} />
                  </div>
                </fieldset>

                <fieldset className="rounded-2xl border border-slate-100 p-3">
                  <legend className="px-1 text-xs font-extrabold text-slate-700">مدل‌های پرداخت / درآمد (حداقل یکی)</legend>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {PAYMENT_MODEL_OPTIONS.map((opt) => (
                      <label key={opt} className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
                        <input type="checkbox" name="paymentModels" value={opt} defaultChecked={curPayments.includes(opt)} />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                  <div className="mt-2">
                    <label htmlFor="pos-pay-extra" className={ADMIN_LABEL}>مدل‌های پرداخت سفارشی (با ویرگول جدا کنید)</label>
                    <input id="pos-pay-extra" name="paymentModelsExtra" type="text" defaultValue={extraPayments.join("، ")} className={ADMIN_INPUT} />
                  </div>
                </fieldset>

                <div>
                  <label htmlFor="pos-payment-terms" className={ADMIN_LABEL}>توضیح شرایط پرداخت/درآمد (تا ۲۰۰۰ نویسه)</label>
                  <textarea id="pos-payment-terms" name="paymentTerms" rows={3} maxLength={2000} defaultValue={editing?.paymentTerms ?? ""} className={ADMIN_INPUT} />
                  <p className="mt-1 text-[10px] leading-5 text-slate-400">هیچ پرداخت خودکار یا تضمین درآمدی وجود ندارد؛ کمیسیون/معرفی فقط پس از قواعد مالی و تأیید مدیر است.</p>
                </div>
                <div>
                  <label htmlFor="pos-remote" className={ADMIN_LABEL}>توضیح امکان دورکاری (۲ تا ۴۰۰ نویسه)</label>
                  <textarea id="pos-remote" name="remotePolicy" rows={3} minLength={2} maxLength={400} required defaultValue={editing?.remotePolicy ?? ""} className={ADMIN_INPUT} />
                </div>
              </div>
            </AdminActionForm>
          </div>
        </section>
      )}

      <section className={ADMIN_CARD} aria-label="فهرست موقعیت‌ها">
        <h2 className="text-base font-extrabold text-slate-900">همه‌ی موقعیت‌ها ({fa(positions.length)})</h2>
        {positions.length === 0 ? (
          <p className="mt-3 rounded-xl bg-surface p-4 text-sm text-slate-500">هنوز موقعیتی ثبت نشده است.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[900px] text-xs">
              <thead className="text-slate-500">
                <tr>
                  <th className="p-2 text-start">موقعیت</th>
                  <th className="p-2 text-start">دسته‌بندی</th>
                  <th className="p-2 text-start">فرم / نسخه</th>
                  <th className="p-2 text-start">وضعیت</th>
                  <th className="p-2 text-start">پذیرای درخواست؟</th>
                  <th className="p-2 text-start">ظرفیت / درخواست‌ها</th>
                  <th className="p-2 text-start">ترتیب</th>
                  <th className="p-2 text-start">به‌روزرسانی</th>
                  <th className="p-2 text-start">اقدام</th>
                </tr>
              </thead>
              <tbody>
                {positions.map((p) => {
                  const accepting = p.active && p.category.active && isPositionAccepting(p);
                  const latest = p.form.versions[0];
                  return (
                    <tr key={p.id} className="border-t border-slate-100 align-top">
                      <td className="p-2">
                        <p className="font-bold text-slate-800">{p.icon} {p.title}</p>
                        <p dir="ltr" className="text-start font-mono text-[10px] text-slate-400">{p.slug}</p>
                        {p.featured && <span className="mt-0.5 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">شاخص</span>}
                      </td>
                      <td className="p-2 leading-6 text-slate-600">{p.category.title}{!p.category.active && <span className="block text-[10px] text-rose-600">دسته غیرفعال</span>}</td>
                      <td className="p-2 leading-6 text-slate-600">
                        {p.form.title}
                        <span className="block text-[10px] text-slate-400">نسخه‌ی منتشرشده: {latest ? fa(latest.version) : "ندارد"}</span>
                      </td>
                      <td className="p-2 leading-6 text-slate-600">
                        {positionStatusMeta(p.status).label}
                        <span className="block text-[10px] text-slate-400">{p.active ? "فعال" : "غیرفعال"}</span>
                      </td>
                      <td className="p-2">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${accepting ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                          {accepting ? "بله" : "خیر"}
                        </span>
                      </td>
                      <td className="p-2 text-slate-600">
                        {p.capacity === null ? "نامحدود" : fa(p.capacity)} / {fa(p._count.applications)} کل
                      </td>
                      <td className="p-2 text-slate-500">{fa(p.sortOrder)}</td>
                      <td className="whitespace-nowrap p-2 text-slate-500">{faDateTime(p.updatedAt)}</td>
                      <td className="whitespace-nowrap p-2">
                        <div className="flex flex-col gap-1">
                          <Link href={`/admin/careers/positions?edit=${p.id}`} className="font-bold text-brand-700 hover:underline">ویرایش</Link>
                          {accepting && (
                            <Link href={`/careers/positions/${p.slug}`} className="text-[11px] font-bold text-slate-500 hover:underline">صفحه‌ی عمومی</Link>
                          )}
                        </div>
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
