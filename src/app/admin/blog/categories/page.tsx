import type { Metadata } from "next";
import Link from "next/link";
import { CategoryForm, DeleteCategoryForm } from "@/components/blog/CategoryForms";
import { db } from "@/lib/db";
import { toPersianDigits } from "@/lib/scoring";

export const metadata: Metadata = { title: "گروه‌های وبلاگ" };

type Props = { searchParams: Promise<{ edit?: string }> };

export default async function BlogCategories({ searchParams }: Props) {
  const { edit } = await searchParams;

  const categories = await db.articleCategory.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    include: { _count: { select: { articles: true } } },
  });
  const editing = edit ? categories.find((category) => category.id === edit) : undefined;
  const totalArticles = categories.reduce((sum, category) => sum + category._count.articles, 0);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/blog" className="text-sm text-slate-500 hover:text-brand-600">
            → بازگشت به وبلاگ
          </Link>
          <h1 className="mt-2 text-2xl font-extrabold">گروه‌های وبلاگ</h1>
          <p className="mt-1 text-sm text-slate-500">
            هر مقاله را در یک گروه بگذارید تا در فهرست وبلاگ مرتب و قابل فیلتر شود. {toPersianDigits(categories.length)} گروه و{" "}
            {toPersianDigits(totalArticles)} مقاله‌ی گروه‌بندی‌شده.
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="p-3 text-start">گروه</th>
                <th className="p-3 text-start">نامک</th>
                <th className="p-3 text-start">ترتیب</th>
                <th className="p-3 text-start">مقاله</th>
                <th className="p-3 text-start">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((category) => (
                <tr key={category.id} className={`border-b border-slate-100 hover:bg-slate-50 ${editing?.id === category.id ? "bg-brand-50/60" : ""}`}>
                  <td className="p-3">
                    <p className="font-bold text-ink">{category.name}</p>
                    {category.description && <p className="mt-0.5 line-clamp-1 text-xs text-slate-400">{category.description}</p>}
                  </td>
                  <td className="p-3 text-xs text-slate-500" dir="ltr">
                    {category.slug}
                  </td>
                  <td className="p-3 text-slate-500">{toPersianDigits(category.order)}</td>
                  <td className="p-3">
                    <Link href={`/admin/blog?category=${encodeURIComponent(category.slug)}`} className="text-brand-700 hover:underline">
                      {toPersianDigits(category._count.articles)}
                    </Link>
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Link
                        href={`/admin/blog/categories?edit=${category.id}`}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-600 hover:border-brand-300 hover:text-brand-700"
                      >
                        ویرایش
                      </Link>
                      <DeleteCategoryForm
                        id={category.id}
                        message={
                          category._count.articles > 0
                            ? `گروه «${category.name}» حذف شود؟ ${category._count.articles} مقاله بدون گروه می‌شوند (مقاله‌ها حذف نمی‌شوند).`
                            : `گروه «${category.name}» حذف شود؟`
                        }
                      />
                    </div>
                  </td>
                </tr>
              ))}
              {categories.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-sm text-slate-500">
                    هنوز گروهی ساخته نشده است. از فرم کنار صفحه اولین گروه را بسازید.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <section className="h-fit rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-extrabold">{editing ? "ویرایش گروه" : "گروه جدید"}</h2>
            {editing && (
              <Link href="/admin/blog/categories" className="text-xs text-slate-500 hover:text-brand-700">
                انصراف
              </Link>
            )}
          </div>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            نام گروه در فهرست وبلاگ نمایش داده می‌شود. نامک آدرس فیلتر است (مثل <code dir="ltr">/blog?category=anxiety</code>).
          </p>

          <CategoryForm
            key={editing?.id ?? "new"}
            category={
              editing
                ? {
                    id: editing.id,
                    name: editing.name,
                    slug: editing.slug,
                    description: editing.description,
                    order: editing.order,
                  }
                : undefined
            }
          />
        </section>
      </div>
    </>
  );
}
