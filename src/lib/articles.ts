import "server-only";
import { db } from "@/lib/db";
import { parseTags } from "@/lib/blog";

type ListOptions = { take?: number; q?: string; tag?: string; category?: string };

/** فهرست مقالات منتشرشده؛ با جستجو، فیلتر برچسب و گروه. */
export async function listPublishedArticles(options?: number | ListOptions) {
  const opts: ListOptions = typeof options === "number" ? { take: options } : options ?? {};
  const q = opts.q?.trim();

  const rows = await db.article.findMany({
    where: {
      status: "PUBLISHED",
      ...(opts.category ? { category: { slug: opts.category } } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q } },
              { excerpt: { contains: q } },
              { tags: { contains: q } },
              { body: { contains: q } },
            ],
          }
        : {}),
    },
    include: { category: true },
    orderBy: { publishedAt: "desc" },
    ...(opts.take ? { take: opts.take } : {}),
  });

  if (!opts.tag) return rows;
  return rows.filter((article) => parseTags(article.tags).includes(opts.tag!));
}

/** همه‌ی برچسب‌های استفاده‌شده در مقالات منتشرشده (برای فیلتر فهرست). */
export async function listPublishedTags(): Promise<string[]> {
  const rows = await db.article.findMany({ where: { status: "PUBLISHED" }, select: { tags: true } });
  const tags = new Map<string, string>();
  for (const row of rows) {
    for (const tag of parseTags(row.tags)) {
      const key = tag.toLocaleLowerCase("fa");
      if (!tags.has(key)) tags.set(key, tag);
    }
  }
  return [...tags.values()].sort((a, b) => a.localeCompare(b, "fa")).slice(0, 30);
}

/** گروه‌هایی که دست‌کم یک مقاله‌ی منتشرشده دارند، با تعداد مقالات. */
export async function listPublishedCategories() {
  return db.articleCategory.findMany({
    where: { articles: { some: { status: "PUBLISHED" } } },
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: {
      id: true,
      slug: true,
      name: true,
      _count: { select: { articles: { where: { status: "PUBLISHED" } } } },
    },
  });
}

export function getCategoryBySlug(slug: string) {
  return db.articleCategory.findUnique({ where: { slug }, select: { id: true, slug: true, name: true, description: true } });
}

export function getPublishedArticle(slug: string) {
  return db.article.findFirst({ where: { slug, status: "PUBLISHED" }, include: { category: true } });
}

/** مقالات مرتبط بر اساس برچسب‌های مشترک؛ در نبود برچسب، جدیدترین‌ها. */
export async function listRelatedArticles(article: { id: string; tags: string }, take = 3) {
  const rows = await db.article.findMany({
    where: { status: "PUBLISHED", NOT: { id: article.id } },
    include: { category: true },
    orderBy: { publishedAt: "desc" },
    take: 24,
  });
  const wanted = new Set(parseTags(article.tags).map((tag) => tag.toLocaleLowerCase("fa")));
  if (wanted.size === 0) return rows.slice(0, take);

  return rows
    .map((row) => ({
      row,
      score: parseTags(row.tags).filter((tag) => wanted.has(tag.toLocaleLowerCase("fa"))).length,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, take)
    .map((item) => item.row);
}

/** شمارنده‌ی بازدید؛ از مسیر API و پس از بارگذاری کامل صفحه صدا زده می‌شود. */
export function incrementArticleView(slug: string) {
  return db.article.updateMany({ where: { slug, status: "PUBLISHED" }, data: { views: { increment: 1 } } });
}
