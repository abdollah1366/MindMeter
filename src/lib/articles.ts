import "server-only";
import { db } from "@/lib/db";
import { parseTags } from "@/lib/blog";

type ListOptions = { take?: number; q?: string; tag?: string };

/** فهرست مقالات منتشرشده؛ با جستجو و فیلتر برچسب. */
export async function listPublishedArticles(options?: number | ListOptions) {
  const opts: ListOptions = typeof options === "number" ? { take: options } : options ?? {};
  const q = opts.q?.trim();

  const rows = await db.article.findMany({
    where: {
      status: "PUBLISHED",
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

export function getPublishedArticle(slug: string) {
  return db.article.findFirst({ where: { slug, status: "PUBLISHED" } });
}

/** مقالات مرتبط بر اساس برچسب‌های مشترک؛ در نبود برچسب، جدیدترین‌ها. */
export async function listRelatedArticles(article: { id: string; tags: string }, take = 3) {
  const rows = await db.article.findMany({
    where: { status: "PUBLISHED", NOT: { id: article.id } },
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
