import Link from "next/link";
import { notFound } from "next/navigation";
import ArticleEditor from "@/components/ArticleEditor";
import ConfirmButton from "@/components/ConfirmButton";
import { db } from "@/lib/db";
import { tests } from "@/data/tests";
import { formatJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";
import { deleteArticle, duplicateArticle } from "@/server/admin";

export const metadata = { title: "ویرایش مقاله" };

export default async function EditArticle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [article, categories] = await Promise.all([
    db.article.findUnique({ where: { id }, include: { category: true } }),
    db.articleCategory.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
  ]);
  if (!article) notFound();

  return (
    <>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">ویرایش مقاله</h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className={`rounded-full px-2.5 py-0.5 ${article.status === "PUBLISHED" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
              {article.status === "PUBLISHED" ? "منتشرشده" : "پیش‌نویس"}
            </span>
            <span>👁 {toPersianDigits(article.views)} بازدید</span>
            {article.category && <span>گروه: {article.category.name}</span>}
            <span>ایجاد: {formatJalali(article.createdAt)}</span>
            <span>آخرین ویرایش: {formatJalali(article.updatedAt)}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href={`/admin/blog/${article.id}/preview`} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-600 hover:border-brand-300 hover:text-brand-700">
            پیش‌نمایش
          </Link>
          {article.status === "PUBLISHED" && (
            <Link
              href={`/blog/${encodeURIComponent(article.slug)}`}
              target="_blank"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-600 hover:border-brand-300 hover:text-brand-700"
            >
              مشاهده در سایت ↗
            </Link>
          )}
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-3 sm:p-6">
        <ArticleEditor
          article={{
            id: article.id,
            title: article.title,
            slug: article.slug,
            excerpt: article.excerpt,
            body: article.body,
            blocks: article.blocks ?? "",
            status: article.status,
            relatedTest: article.relatedTest ?? "",
            categoryId: article.categoryId ?? "",
            coverImage: article.coverImage ?? "",
            coverAlt: article.coverAlt ?? "",
            coverLink: article.coverLink ?? "",
            metaTitle: article.metaTitle ?? "",
            metaDescription: article.metaDescription ?? "",
            canonicalUrl: article.canonicalUrl ?? "",
            noIndex: article.noIndex,
            tags: article.tags,
          }}
          tests={tests.map((test) => ({ slug: test.slug, label: `${test.code} – ${test.title}` }))}
          categories={categories}
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-sm">
        <form action={duplicateArticle}>
          <input type="hidden" name="id" value={article.id} />
          <button className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-600 hover:border-brand-300 hover:text-brand-700">
            ساخت کپی از این مقاله
          </button>
        </form>
        <form action={deleteArticle}>
          <input type="hidden" name="id" value={article.id} />
          <ConfirmButton
            message={`مقاله «${article.title}» حذف شود؟ این کار برگشت‌پذیر نیست.`}
            className="rounded-lg border border-rose-200 px-3 py-1.5 text-rose-600 hover:bg-rose-50"
          >
            حذف این مقاله
          </ConfirmButton>
        </form>
      </div>
    </>
  );
}
