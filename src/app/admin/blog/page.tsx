import type { Metadata } from "next";
import { requireAdminModule } from "@/lib/auth/guards";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { formatJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";
import { deleteArticle, duplicateArticle } from "@/server/admin";
import ConfirmButton from "@/components/ConfirmButton";
import { parseTags, safeImageSrc } from "@/lib/blog";

export const metadata: Metadata = { title: "مدیریت وبلاگ" };

type Props = { searchParams: Promise<{ q?: string; status?: string; category?: string }> };

export default async function AdminBlog({ searchParams }: Props) {
  await requireAdminModule("blog");
  const { q = "", status = "", category = "" } = await searchParams;

  const where: Prisma.ArticleWhereInput = {};
  if (status === "PUBLISHED" || status === "DRAFT") where.status = status;
  if (category) where.category = { slug: category };
  if (q.trim()) {
    where.OR = [
      { title: { contains: q.trim() } },
      { excerpt: { contains: q.trim() } },
      { tags: { contains: q.trim() } },
      { slug: { contains: q.trim() } },
    ];
  }

  const [articles, all, categories] = await Promise.all([
    db.article.findMany({ where, orderBy: { updatedAt: "desc" }, include: { category: true } }),
    db.article.findMany({ select: { status: true, views: true } }),
    db.articleCategory.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }], select: { id: true, name: true, slug: true } }),
  ]);

  const published = all.filter((article) => article.status === "PUBLISHED").length;
  const drafts = all.length - published;
  const totalViews = all.reduce((sum, article) => sum + article.views, 0);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">وبلاگ</h1>
          <p className="mt-1 text-sm text-slate-500">مقاله بنویسید، عکس و ویدیو اضافه کنید و پیش‌نویس را قبل از انتشار ببینید.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/blog/categories"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600 hover:border-brand-300 hover:text-brand-700"
          >
            گروه‌ها ({toPersianDigits(categories.length)})
          </Link>
          <Link href="/admin/blog/new" className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700">
            + مقاله‌ی جدید
          </Link>
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "کل مقاله‌ها", value: all.length },
          { label: "منتشرشده", value: published },
          { label: "پیش‌نویس", value: drafts },
          { label: "کل بازدید", value: totalViews },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{stat.label}</p>
            <p className="mt-1 text-2xl font-extrabold text-ink">{toPersianDigits(stat.value)}</p>
          </div>
        ))}
      </div>

      <form method="get" className="mt-5 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
        <input
          name="q"
          defaultValue={q}
          placeholder="جستجو در عنوان، خلاصه، نامک یا برچسب…"
          className="min-w-56 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
        />
        <select name="status" defaultValue={status} className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500">
          <option value="">همه‌ی وضعیت‌ها</option>
          <option value="PUBLISHED">منتشرشده</option>
          <option value="DRAFT">پیش‌نویس</option>
        </select>
        <select name="category" defaultValue={category} className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500">
          <option value="">همه‌ی گروه‌ها</option>
          {categories.map((item) => (
            <option key={item.id} value={item.slug}>
              {item.name}
            </option>
          ))}
        </select>
        <button className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700">فیلتر</button>
        {(q || status || category) && (
          <Link href="/admin/blog" className="text-sm text-slate-500 hover:text-brand-700">
            پاک‌کردن فیلتر
          </Link>
        )}
      </form>

      <ul className="mt-4 space-y-3">
        {articles.map((article) => {
          const cover = article.coverImage ? safeImageSrc(article.coverImage) : null;
          const tags = parseTags(article.tags);
          return (
            <li key={article.id} className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
              <div className="flex flex-col gap-4 sm:flex-row">
                <div className="h-28 w-full shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-brand-600 to-calm-700 sm:h-24 sm:w-40">
                  {cover ? (
                    <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center text-2xl font-black text-white/70">م</div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/admin/blog/${article.id}`} className="block truncate font-bold text-ink hover:text-brand-700">
                        {article.title}
                      </Link>
                      <p className="mt-0.5 truncate text-xs text-slate-400" dir="ltr">
                        /blog/{article.slug}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs ${
                        article.status === "PUBLISHED" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {article.status === "PUBLISHED" ? "منتشرشده" : "پیش‌نویس"}
                    </span>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    {article.category ? (
                      <Link
                        href={`/admin/blog?category=${encodeURIComponent(article.category.slug)}`}
                        className="rounded-full bg-calm-50 px-2.5 py-0.5 text-calm-700 hover:bg-calm-100"
                      >
                        📁 {article.category.name}
                      </Link>
                    ) : (
                      <span className="rounded-full bg-slate-50 px-2.5 py-0.5 text-slate-400">بدون گروه</span>
                    )}
                  </div>

                  <p className="mt-2 line-clamp-1 text-sm text-slate-500">{article.excerpt}</p>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                    <span>👁 {toPersianDigits(article.views)} بازدید</span>
                    <span>به‌روزرسانی: {formatJalali(article.updatedAt)}</span>
                    {article.publishedAt && <span>انتشار: {formatJalali(article.publishedAt)}</span>}
                  </div>

                  {tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {tags.slice(0, 5).map((tag) => (
                        <span key={tag} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    <Link href={`/admin/blog/${article.id}`} className="rounded-lg bg-brand-50 px-3 py-1.5 font-bold text-brand-700 hover:bg-brand-100">
                      ویرایش
                    </Link>
                    <Link href={`/admin/blog/${article.id}/preview`} className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-600 hover:border-brand-300 hover:text-brand-700">
                      پیش‌نمایش
                    </Link>
                    {article.status === "PUBLISHED" && (
                      <Link
                        href={`/blog/${encodeURIComponent(article.slug)}`}
                        target="_blank"
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-600 hover:border-brand-300 hover:text-brand-700"
                      >
                        مشاهده در سایت ↗
                      </Link>
                    )}
                    <form action={duplicateArticle}>
                      <input type="hidden" name="id" value={article.id} />
                      <button className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-600 hover:border-brand-300 hover:text-brand-700">کپی</button>
                    </form>
                    <form action={deleteArticle}>
                      <input type="hidden" name="id" value={article.id} />
                      <ConfirmButton
                        message={`مقاله «${article.title}» حذف شود؟ این کار برگشت‌پذیر نیست.`}
                        className="rounded-lg border border-rose-200 px-3 py-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        حذف
                      </ConfirmButton>
                    </form>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {articles.length === 0 && (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm text-slate-500">مقاله‌ای با این فیلتر پیدا نشد.</p>
          <Link href="/admin/blog/new" className="mt-3 inline-block text-sm font-bold text-brand-700 hover:underline">
            نوشتن مقاله‌ی جدید ←
          </Link>
        </div>
      )}
    </>
  );
}
