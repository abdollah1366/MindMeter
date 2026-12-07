import type { Metadata } from "next";
import Link from "next/link";
import {
  blocksFromLegacyBody,
  parseTags,
  readBlocks,
  readingMinutes,
  safeImageSrc,
} from "@/lib/blog";
import { getCategoryBySlug, listPublishedArticles, listPublishedCategories, listPublishedTags } from "@/lib/articles";
import { formatJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";

type SearchParams = { q?: string; tag?: string; category?: string };

function normalize(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

function articleMinutes(article: { blocks: string | null; body: string }): number {
  const stored = readBlocks(article.blocks);
  return readingMinutes(stored.length > 0 ? stored : blocksFromLegacyBody(article.body));
}

function filterHref(params: { q?: string; tag?: string; category?: string }): string {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.tag) search.set("tag", params.tag);
  if (params.category) search.set("category", params.category);
  const query = search.toString();
  return query ? `/blog?${query}` : "/blog";
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<SearchParams> }): Promise<Metadata> {
  const params = await searchParams;
  const q = normalize(params.q);
  const tag = normalize(params.tag);
  const categorySlug = normalize(params.category);
  const group = categorySlug ? await getCategoryBySlug(categorySlug) : null;
  const title = group
    ? `مقالات گروه ${group.name}`
    : tag
      ? `مقالات با برچسب ${tag}`
      : q
        ? `جستجو: ${q}`
        : "مقالات روانشناسی";
  return {
    title,
    description: group?.description || "مقاله‌های آموزشی و کاربردی مایندمتر درباره‌ی سلامت روان، اضطراب، افسردگی، روابط، فرزندپروری و خودشناسی.",
    alternates: { canonical: "/blog" },
    ...(q || tag || categorySlug ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function BlogPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const q = normalize(params.q);
  const tag = normalize(params.tag);
  const category = normalize(params.category);

  const [articles, tags, categories, group] = await Promise.all([
    listPublishedArticles({ q, tag, category }),
    listPublishedTags(),
    listPublishedCategories(),
    category ? getCategoryBySlug(category) : Promise.resolve(null),
  ]);

  const [featured, ...rest] = articles;
  const hasFilter = Boolean(q || tag || category);

  return (
    <div className="space-y-8">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-bl from-brand-600 via-brand-700 to-calm-700 px-6 py-10 text-white sm:px-10">
        <p className="text-xs font-bold text-brand-100">وبلاگ مایندمتر</p>
        <h1 className="mt-2 text-3xl font-extrabold leading-relaxed sm:text-4xl">
          {group ? group.name : "مقالات روانشناسی"}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-8 text-brand-100">
          {group?.description ||
            "نکته‌ها، راهنماها و مقاله‌های کاربردی درباره‌ی سلامت روان، روابط، فرزندپروری و خودشناسی؛ با زبان ساده و بر پایه‌ی منابع معتبر."}
        </p>

        <form method="get" className="mt-6 flex max-w-xl flex-wrap gap-2">
          <input
            name="q"
            defaultValue={q}
            placeholder="چه چیزی را جستجو می‌کنید؟ مثلاً اضطراب"
            className="min-w-0 flex-1 rounded-xl border border-white/20 bg-white/95 px-4 py-2.5 text-sm text-ink outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-white/60"
          />
          {tag && <input type="hidden" name="tag" value={tag} />}
          {category && <input type="hidden" name="category" value={category} />}
          <button className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-brand-700 transition hover:bg-brand-50">
            جستجو
          </button>
          {q && (
            <Link
              href={filterHref({ tag, category })}
              className="rounded-xl border border-white/30 px-3 py-2.5 text-sm text-white transition hover:bg-white/10"
            >
              پاک‌کردن
            </Link>
          )}
        </form>
      </section>

      {categories.length > 0 && (
        <section className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">گروه‌ها:</span>
          <Link
            href={filterHref({ q, tag })}
            className={`rounded-full px-3 py-1.5 text-xs transition ${
              category
                ? "border border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-700"
                : "bg-calm-600 text-white"
            }`}
          >
            همه
          </Link>
          {categories.map((item) => (
            <Link
              key={item.id}
              href={filterHref({ q, tag, category: item.slug })}
              className={`rounded-full px-3 py-1.5 text-xs transition ${
                category === item.slug
                  ? "bg-calm-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:border-calm-300 hover:text-calm-700"
              }`}
            >
              📁 {item.name} ({toPersianDigits(item._count.articles)})
            </Link>
          ))}
        </section>
      )}

      {tags.length > 0 && (
        <section className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">برچسب‌ها:</span>
          <Link
            href={filterHref({ q, category })}
            className={`rounded-full px-3 py-1.5 text-xs transition ${
              tag ? "border border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-700" : "bg-brand-600 text-white"
            }`}
          >
            همه
          </Link>
          {tags.map((item) => (
            <Link
              key={item}
              href={filterHref({ q, category, tag: item })}
              className={`rounded-full px-3 py-1.5 text-xs transition ${
                tag === item
                  ? "bg-brand-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-700"
              }`}
            >
              #{item}
            </Link>
          ))}
        </section>
      )}

      {hasFilter && (
        <p className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
          {articles.length > 0 ? (
            <>
              {toPersianDigits(articles.length)} مقاله برای
              {group ? ` گروه «${group.name}»` : ""}
              {group && tag ? " و " : ""}
              {tag ? ` برچسب «${tag}»` : ""}
              {(group || tag) && q ? " و " : ""}
              {q ? ` جستجوی «${q}»` : ""} پیدا شد.
            </>
          ) : (
            <>مقاله‌ای با این فیلتر پیدا نشد. عبارت دیگری را امتحان کنید یا همه‌ی مقاله‌ها را ببینید.</>
          )}
        </p>
      )}

      {articles.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-3xl" aria-hidden="true">📝</p>
          <p className="mt-3 text-sm text-slate-500">هنوز مقاله‌ای با این شرایط منتشر نشده است.</p>
          <Link href="/blog" className="mt-4 inline-block text-sm font-bold text-brand-700 hover:underline">
            مشاهده‌ی همه‌ی مقاله‌ها ←
          </Link>
        </section>
      ) : (
        <div className="space-y-5">
          {featured && (
            <Link
              href={`/blog/${encodeURIComponent(featured.slug)}`}
              className="group grid overflow-hidden rounded-3xl border border-slate-200 bg-white transition hover:border-brand-400 hover:shadow-lg lg:grid-cols-2"
            >
              <div className="relative aspect-[16/9] overflow-hidden bg-gradient-to-br from-brand-600 to-calm-700 lg:aspect-auto">
                {featured.coverImage && safeImageSrc(featured.coverImage) ? (
                  <img
                    src={safeImageSrc(featured.coverImage) ?? ""}
                    alt={featured.coverAlt || featured.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="grid h-full min-h-52 place-items-center text-6xl font-black text-white/60">م</div>
                )}
                <span className="absolute top-3 start-3 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-brand-700">
                  تازه‌ترین مقاله
                </span>
              </div>
              <div className="flex flex-col justify-center p-6 sm:p-8">
                {featured.category && (
                  <span className="mb-2 w-fit rounded-full bg-calm-50 px-2.5 py-1 text-xs text-calm-700">
                    📁 {featured.category.name}
                  </span>
                )}
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  {featured.publishedAt && <span>{formatJalali(featured.publishedAt)}</span>}
                  <span>·</span>
                  <span>{toPersianDigits(articleMinutes(featured))} دقیقه مطالعه</span>
                </div>
                <h2 className="mt-3 text-2xl font-extrabold leading-relaxed text-ink group-hover:text-brand-700">
                  {featured.title}
                </h2>
                <p className="mt-3 line-clamp-3 text-sm leading-8 text-slate-600">{featured.excerpt}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {parseTags(featured.tags).slice(0, 3).map((item) => (
                    <span key={item} className="rounded-full bg-brand-50 px-2.5 py-1 text-[11px] text-brand-700">
                      #{item}
                    </span>
                  ))}
                </div>
                <span className="mt-5 text-sm font-bold text-brand-700">ادامه‌ی مطلب ←</span>
              </div>
            </Link>
          )}

          {rest.length > 0 && (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {rest.map((article) => {
                const cover = article.coverImage ? safeImageSrc(article.coverImage) : null;
                return (
                  <Link
                    key={article.id}
                    href={`/blog/${encodeURIComponent(article.slug)}`}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:border-brand-400 hover:shadow-md"
                  >
                    <div className="relative aspect-[16/9] overflow-hidden bg-gradient-to-br from-brand-600 to-calm-700">
                      {cover ? (
                        <img
                          src={cover}
                          alt={article.coverAlt || article.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                        />
                      ) : (
                        <div className="grid h-full place-items-center text-4xl font-black text-white/60">م</div>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                        {article.category && (
                          <span className="rounded-full bg-calm-50 px-2 py-0.5 text-calm-700">📁 {article.category.name}</span>
                        )}
                        {article.publishedAt && <span>{formatJalali(article.publishedAt)}</span>}
                        <span>·</span>
                        <span>{toPersianDigits(articleMinutes(article))} دقیقه</span>
                      </div>
                      <h2 className="mt-2 line-clamp-2 font-bold leading-8 text-ink group-hover:text-brand-700">
                        {article.title}
                      </h2>
                      <p className="mt-2 line-clamp-3 text-sm leading-7 text-slate-500">{article.excerpt}</p>
                      <div className="mt-auto pt-3">
                        {parseTags(article.tags).length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {parseTags(article.tags).slice(0, 2).map((item) => (
                              <span key={item} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">
                                #{item}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
