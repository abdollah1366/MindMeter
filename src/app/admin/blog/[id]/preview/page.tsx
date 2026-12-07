import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ArticleBlocks from "@/components/blog/ArticleBlocks";
import { db } from "@/lib/db";
import {
  blocksFromLegacyBody,
  extractHeadings,
  parseTags,
  readBlocks,
  readingMinutes,
  safeImageSrc,
  safeUrl,
} from "@/lib/blog";
import { formatJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";

export const metadata: Metadata = {
  title: "پیش‌نمایش مقاله",
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ id: string }> };

/** پیش‌نمایش دقیق مقاله برای ادمین؛ حتی پیش‌نویس‌ها بدون انتشار در سایت دیده می‌شوند. */
export default async function PreviewArticle({ params }: Props) {
  const { id } = await params;
  const article = await db.article.findUnique({ where: { id }, include: { category: true } });
  if (!article) notFound();

  const stored = readBlocks(article.blocks);
  const blocks = stored.length > 0 ? stored : blocksFromLegacyBody(article.body);
  const headings = extractHeadings(blocks);
  const tags = parseTags(article.tags);
  const cover = article.coverImage ? safeImageSrc(article.coverImage) : null;
  const coverLink = article.coverLink ? safeUrl(article.coverLink, { relative: true }) : null;
  const isExternalCover = coverLink ? /^https?:\/\//i.test(coverLink) : false;
  const minutes = readingMinutes(blocks);

  const coverImage = cover ? (
    <img
      src={cover}
      alt={article.coverAlt || article.title}
      className="max-h-96 w-full rounded-3xl border border-slate-200 object-cover"
    />
  ) : null;

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        <div>
          <p className="font-bold">
            پیش‌نمایش ادمین {article.status === "PUBLISHED" ? "· مقاله‌ی منتشرشده" : "· پیش‌نویس منتشرنشده"}
          </p>
          <p className="mt-0.5 text-xs leading-6 text-amber-800">
            این صفحه فقط برای مدیر است و در موتورهای جستجو ایندکس نمی‌شود.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Link href={`/admin/blog/${article.id}`} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-bold text-amber-900 hover:bg-amber-100">
            بازگشت به ویرایش
          </Link>
          {article.status === "PUBLISHED" && (
            <Link
              href={`/blog/${encodeURIComponent(article.slug)}`}
              target="_blank"
              className="rounded-lg bg-amber-900 px-3 py-1.5 font-bold text-white hover:bg-amber-950"
            >
              مشاهده در سایت ↗
            </Link>
          )}
        </div>
      </div>

      <article className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 sm:p-8">
        <nav className="text-xs text-slate-400" dir="ltr">
          /blog/{article.slug}
        </nav>

        {cover && (
          <div className="mt-4">
            {coverLink ? (
              isExternalCover ? (
                <a href={coverLink} target="_blank" rel="noopener noreferrer" className="block transition hover:opacity-95">
                  {coverImage}
                </a>
              ) : (
                <Link href={coverLink} className="block transition hover:opacity-95">
                  {coverImage}
                </Link>
              )
            ) : (
              coverImage
            )}
          </div>
        )}

        {(article.category || tags.length > 0) && (
          <div className="mt-5 flex flex-wrap gap-1.5">
            {article.category && (
              <Link
                href={`/blog?category=${encodeURIComponent(article.category.slug)}`}
                className="rounded-full bg-calm-100 px-2.5 py-1 text-xs text-calm-700"
              >
                📁 {article.category.name}
              </Link>
            )}
            {tags.map((tag) => (
              <span key={tag} className="rounded-full bg-brand-50 px-2.5 py-1 text-xs text-brand-700">
                #{tag}
              </span>
            ))}
          </div>
        )}

        <h1 className="mt-4 text-3xl font-extrabold leading-relaxed text-ink">{article.title}</h1>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
          {article.publishedAt && <span>انتشار: {formatJalali(article.publishedAt)}</span>}
          <span>آخرین ویرایش: {formatJalali(article.updatedAt)}</span>
          <span>{toPersianDigits(minutes)} دقیقه مطالعه</span>
          <span>{toPersianDigits(article.views)} بازدید</span>
        </div>

        {article.excerpt && (
          <p className="mt-5 whitespace-pre-line rounded-2xl bg-slate-50 px-4 py-3 text-base leading-8 text-slate-600">
            {article.excerpt}
          </p>
        )}

        {headings.length > 1 && (
          <nav className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <p className="font-bold text-slate-700">فهرست مطالب</p>
            <ol className="mt-2 space-y-1.5">
              {headings.map((heading) => (
                <li key={heading.id} className={heading.level === 3 ? "ps-4 text-slate-500" : "text-slate-700"}>
                  <a href={`#${heading.id}`} className="hover:text-brand-700 hover:underline">
                    {heading.text}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        )}

        <div className="mt-8">
          <ArticleBlocks blocks={blocks} />
        </div>
      </article>
    </div>
  );
}
