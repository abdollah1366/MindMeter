import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminModule } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { ADMIN_CARD, ADMIN_INPUT, ADMIN_LABEL, fa, faDateTime } from "@/lib/careers/admin-ui";
import AdminActionForm from "@/components/admin/careers/AdminActionForm";
import { saveCareerCategoryAction } from "@/server/careers-admin";

export const metadata: Metadata = { title: "مدیریت دسته‌بندی‌های همکاری" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ edit?: string; new?: string }> };

export default async function AdminCareersCategoriesPage({ searchParams }: Props) {
  await requireAdminModule("careers");
  const sp = await searchParams;
  const editId = (sp.edit ?? "").trim();
  const creating = sp.new === "1";

  const [categories, editing] = await Promise.all([
    db.careerCategory.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: { _count: { select: { positions: true } } },
    }),
    editId ? db.careerCategory.findUnique({ where: { id: editId } }) : Promise.resolve(null),
  ]);

  const showForm = creating || Boolean(editing);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">دسته‌بندی‌های همکاری</h1>
          <p className="mt-1 max-w-3xl text-xs leading-6 text-slate-500">
            دسته‌بندی‌ها (مانند پشتیبانی و امور اداری، متخصصان بالینی، مدرسان، پژوهشگران و …) در صفحه‌ی عمومی /careers نمایش داده می‌شوند. فعال‌کردن یک دسته‌بندی به‌تنهایی به معنای جذب فعال در آن حوزه نیست؛ وضعیت هر موقعیت جداگانه مدیریت می‌شود.
          </p>
        </div>
        <Link href="/admin/careers/categories?new=1" className="rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white hover:bg-brand-700">
          + دسته‌بندی جدید
        </Link>
      </header>

      {showForm && (
        <section className={ADMIN_CARD} aria-label={editing ? "ویرایش دسته‌بندی" : "ساخت دسته‌بندی جدید"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-slate-900">
              {editing ? `ویرایش دسته‌بندی: ${editing.title}` : "ساخت دسته‌بندی جدید"}
            </h2>
            <Link href="/admin/careers/categories" className="text-xs font-bold text-slate-500 hover:text-brand-700">بستن فرم</Link>
          </div>
          <div className="mt-4">
            <AdminActionForm
              action={saveCareerCategoryAction}
              hidden={editing ? { id: editing.id } : undefined}
              submitLabel={editing ? "ذخیره‌ی تغییرات" : "ساخت دسته‌بندی"}
              pendingLabel="در حال ذخیره…"
              buttonClassName="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div>
                  <label htmlFor="cat-title" className={ADMIN_LABEL}>عنوان دسته‌بندی (۲ تا ۸۰ نویسه)</label>
                  <input id="cat-title" name="title" type="text" minLength={2} maxLength={80} required defaultValue={editing?.title ?? ""} className={ADMIN_INPUT} />
                </div>
                <div>
                  <label htmlFor="cat-slug" className={ADMIN_LABEL}>نامک انگلیسی (مانند support-admin)</label>
                  <input
                    id="cat-slug"
                    name="slug"
                    type="text"
                    dir="ltr"
                    pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                    minLength={2}
                    maxLength={60}
                    required
                    defaultValue={editing?.slug ?? ""}
                    className={ADMIN_INPUT}
                  />
                </div>
                <div>
                  <label htmlFor="cat-icon" className={ADMIN_LABEL}>آیکون / ایموجی</label>
                  <input id="cat-icon" name="icon" type="text" maxLength={16} defaultValue={editing?.icon ?? "💼"} className={ADMIN_INPUT} />
                </div>
                <div>
                  <label htmlFor="cat-sort" className={ADMIN_LABEL}>ترتیب نمایش</label>
                  <input id="cat-sort" name="sortOrder" type="number" step={1} min={-10000} max={10000} defaultValue={editing?.sortOrder ?? 0} className={ADMIN_INPUT} />
                </div>
                <div className="sm:col-span-2 xl:col-span-3">
                  <label htmlFor="cat-desc" className={ADMIN_LABEL}>توضیح کوتاه (حداکثر ۶۰۰ نویسه)</label>
                  <textarea id="cat-desc" name="description" rows={2} maxLength={600} defaultValue={editing?.description ?? ""} className={ADMIN_INPUT} />
                </div>
                <label htmlFor="cat-active" className="flex items-start gap-2 self-end rounded-xl bg-surface p-3 text-xs font-bold leading-6 text-slate-700">
                  <input id="cat-active" name="active" type="checkbox" defaultChecked={editing ? editing.active : true} className="mt-1" />
                  <span>فعال (نمایش در فهرست دسته‌بندی‌های عمومی)</span>
                </label>
              </div>
            </AdminActionForm>
          </div>
        </section>
      )}

      <section className={ADMIN_CARD} aria-label="فهرست دسته‌بندی‌ها">
        <h2 className="text-base font-extrabold text-slate-900">همه‌ی دسته‌بندی‌ها ({fa(categories.length)})</h2>
        {categories.length === 0 ? (
          <p className="mt-3 rounded-xl bg-surface p-4 text-sm text-slate-500">هنوز دسته‌بندی‌ای ثبت نشده است.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[760px] text-xs">
              <thead className="text-slate-500">
                <tr>
                  <th className="p-2 text-start">دسته‌بندی</th>
                  <th className="p-2 text-start">نامک</th>
                  <th className="p-2 text-start">توضیح</th>
                  <th className="p-2 text-start">موقعیت‌ها</th>
                  <th className="p-2 text-start">ترتیب</th>
                  <th className="p-2 text-start">وضعیت</th>
                  <th className="p-2 text-start">به‌روزرسانی</th>
                  <th className="p-2 text-start">اقدام</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id} className="border-t border-slate-100 align-top">
                    <td className="p-2 font-bold text-slate-800">{c.icon} {c.title}</td>
                    <td dir="ltr" className="p-2 text-start font-mono text-[10px] text-slate-500">{c.slug}</td>
                    <td className="max-w-xs p-2 leading-6 text-slate-600">{c.description || "—"}</td>
                    <td className="p-2 text-slate-600">{fa(c._count.positions)}</td>
                    <td className="p-2 text-slate-500">{fa(c.sortOrder)}</td>
                    <td className="p-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${c.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                        {c.active ? "فعال" : "غیرفعال"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap p-2 text-slate-500">{faDateTime(c.updatedAt)}</td>
                    <td className="whitespace-nowrap p-2">
                      <Link href={`/admin/careers/categories?edit=${c.id}`} className="font-bold text-brand-700 hover:underline">ویرایش</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
