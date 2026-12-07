import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ArticleBlocks from "@/components/blog/ArticleBlocks";
import BlogViewTracker from "@/components/blog/BlogViewTracker";
import ShareButtons from "@/components/blog/ShareButtons";
import JsonLd from "@/components/JsonLd";
import { getTest } from "@/data/tests";
import { getPublishedArticle, listRelatedArticles } from "@/lib/articles";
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
import { absoluteUrl } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

function absoluteImage(src: string | null): string | undefined {
  if (!src) return undefined;
  return /^https?:\/\//i.test(src) ? src : absoluteUrl(src);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await getPublishedArticle(decodeURIComponent((await params).slug));
  if (!article) return { title: "مقاله پیدا نشد" };

  const path = `/blog/${encodeURIComponent(article.slug)}`;
  const canonical = article.canonicalUrl ? safeUrl(article.canonicalUrl, { absoluteOnly: true }) : null;
  const cover = article.coverImage ? absoluteImage(safeImageSrc(article.coverImage)) : undefined;
  const title = article.metaTitle?.trim() || article.title;
  const description = article.metaDescription?.trim() || article.excerpt;

  return {
    title,
    description,
    alternates: { canonical: canonical ?? path },
    ...(article.noIndex ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      type: "article",
      title,
      description,
      url: path,
      publishedTime: article.publishedAt?.toISOString(),
      modifiedTime: article.updatedAt.toISOString(),
      tags: parseTags(article.tags),
      images: cover ? [{ url: cover, alt: article.coverAlt || article.title }] : undefined,
    },
    twitter: {
      card: cover ? "summary_large_image" : "summary",
      title,
      description,
      images: cover ? [cover] : undefined,
    },
  };
}

export default async function ArticlePage({ params }: Props) {
  const article = await getPublishedArticle(decodeURIComponent((await params).slug));
  if (!article) notFound();

  const stored = readBlocks(article.blocks);
  const blocks = stored.length > 0 ? stored : blocksFromLegacyBody(article.body);
  const headings = extractHeadings(blocks);
  const tags = parseTags(article.tags);
  const cover = article.coverImage ? safeImageSrc(article.coverImage) : null;
  const coverLink = article.coverLink ? safeUrl(article.coverLink, { relative: true }) : null;
  const isExternalCover = coverLink ? /^https?:\/\//i.test(coverLink) : false;
  const minutes = readingMinutes(blocks);
  const test = article.relatedTest ? getTest(article.relatedTest) : undefined;
  const related = await listRelatedArticles(article, 3);

  const path = `/blog/${encodeURIComponent(article.slug)}`;
  const shareUrl = absoluteUrl(path);
  const canonical = article.canonicalUrl ? safeUrl(article.canonicalUrl, { absoluteOnly: true }) : null;
  const coverAbsolute = article.coverImage ? absoluteImage(safeImageSrc(article.coverImage)) : undefined;

  const coverImage = cover ? (
    <img
      src={cover}
      alt={article.coverAlt || article.title}
      className="max-h-[32rem] w-full rounded-3xl border border-slate-200 object-cover"
    />
  ) : null;

  return (
    <>
      <BlogViewTracker slug={article.slug} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: article.title,
          description: article.metaDescription?.trim() || article.excerpt,
          inLanguage: "fa",
          datePublished: article.publishedAt?.toISOString(),
          dateModified: article.updatedAt.toISOString(),
          mainEntityOfPage: canonical ?? absoluteUrl(path),
          image: coverAbsolute ? [coverAbsolute] : undefined,
          keywords: tags.length > 0 ? tags.join(", ") : undefined,
          author: { "@type": "Organization", name: "مایندمتر", url: absoluteUrl("/") },
          publisher: {
            "@type": "Organization",
            name: "مایندمتر",
            url: absoluteUrl("/"),
            logo: { "@type": "ImageObject", url: absoluteUrl("/icons/icon-512.png") },
          },
        }}
      />

      <div className="mx-auto max-w-5xl">
        <nav className="text-sm text-slate-400">
          <Link href="/blog" className="hover:text-brand-600">
            مقالات
          </Link>
          <span className="mx-1.5">/</span>
          <span className="line-clamp-1 inline text-slate-500">{article.title}</span>
        </nav>

        <header className="mt-4">
          {(article.category || tags.length > 0) && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {article.category && (
                <Link
                  href={`/blog?category=${encodeURIComponent(article.category.slug)}`}
                  className="rounded-full bg-calm-100 px-2.5 py-1 text-xs text-calm-700 transition hover:bg-calm-200"
                >
                  📁 {article.category.name}
                </Link>
              )}
              {tags.map((tag) => (
                <Link
                  key={tag}
                  href={`/blog?tag=${encodeURIComponent(tag)}`}
                  className="rounded-full bg-brand-50 px-2.5 py-1 text-xs text-brand-700 transition hover:bg-brand-100"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}
          <h1 className="text-3xl font-extrabold leading-relaxed text-ink sm:text-4xl">{article.title}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-400">
            {article.publishedAt && <span>{formatJalali(article.publishedAt)}</span>}
            <span>{toPersianDigits(minutes)} دقیقه مطالعه</span>
            {article.views > 0 && <span>{toPersianDigits(article.views)} بازدید</span>}
          </div>
          {article.excerpt && (
            <p className="mt-5 whitespace-pre-line border-s-4 border-brand-300 ps-4 text-lg leading-9 text-slate-600">
              {article.excerpt}
            </p>
          )}
        </header>

        {cover && (
          <figure className="mt-6">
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
            {article.coverAlt && (
              <figcaption className="mt-2 text-center text-xs text-slate-400">{article.coverAlt}</figcaption>
            )}
          </figure>
        )}

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_240px]">
          <article className="min-w-0">
            <ArticleBlocks blocks={blocks} />

            <div className="no-print mt-10 space-y-5">
              <ShareButtons url={shareUrl} title={article.title} />

              {test && (
                <Link
                  href={`/tests/${test.slug}`}
                  className="block rounded-2xl bg-gradient-to-l from-brand-50 to-calm-50 p-6 transition hover:from-brand-100 hover:to-calm-100"
                >
                  <p className="text-sm text-brand-700">تست مرتبط با این مقاله</p>
                  <p className="mt-1 text-lg font-bold text-ink">{test.title} ←</p>
                </Link>
              )}

              <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-7 text-slate-500">
                <p className="font-bold text-slate-700">یادآوری مهم</p>
                <p className="mt-1">
                  این مطلب جنبه‌ی آموزشی دارد و جای تشخیص یا درمان تخصصی را نمی‌گیرد. اگر نشانه‌ها ادامه‌دار یا
                  شدید هستند، با روانشناس یا پزشک مشورت کنید.
                </p>
              </div>
            </div>
          </article>

          {headings.length > 1 && (
            <aside className="order-first h-fit rounded-2xl border border-slate-200 bg-white p-4 text-sm lg:order-none lg:sticky lg:top-24">
              <p className="font-bold text-slate-700">فهرست مطالب</p>
              <ol className="mt-3 space-y-2 border-s border-slate-100 ps-3">
                {headings.map((heading) => (
                  <li key={heading.id} className={heading.level === 3 ? "ps-3 text-slate-400" : "text-slate-600"}>
                    <a href={`#${heading.id}`} className="leading-6 hover:text-brand-700 hover:underline">
                      {heading.text}
                    </a>
                  </li>
                ))}
              </ol>
            </aside>
          )}
        </div>

        {related.length > 0 && (
          <section className="mt-14 no-print">
            <div className="flex items-end justify-between">
              <h2 className="text-xl font-extrabold">مقالات مرتبط</h2>
              <Link href="/blog" className="text-sm text-brand-600 hover:underline">
                همه‌ی مقاله‌ها ←
              </Link>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {related.map((item) => {
                const itemCover = item.coverImage ? safeImageSrc(item.coverImage) : null;
                return (
                  <Link
                    key={item.id}
                    href={`/blog/${encodeURIComponent(item.slug)}`}
                    className="group overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:border-brand-400 hover:shadow-md"
                  >
                    <div className="aspect-[16/9] overflow-hidden bg-gradient-to-br from-brand-600 to-calm-700">
                      {itemCover ? (
                        <img
                          src={itemCover}
                          alt={item.coverAlt || item.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                        />
                      ) : (
                        <div className="grid h-full place-items-center text-3xl font-black text-white/60">م</div>
                      )}
                    </div>
                    <div className="p-4">
                      {item.category && (
                        <span className="mb-1.5 inline-block rounded-full bg-calm-50 px-2 py-0.5 text-[10px] text-calm-700">
                          📁 {item.category.name}
                        </span>
                      )}
                      <h3 className="line-clamp-2 text-sm font-bold leading-7 group-hover:text-brand-700">
                        {item.title}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-6 text-slate-500">{item.excerpt}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
