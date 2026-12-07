import ArticleEditor from "@/components/ArticleEditor";
import { tests } from "@/data/tests";
import { db } from "@/lib/db";

export const metadata = { title: "مقاله‌ی جدید" };

export default async function NewArticle() {
  const categories = await db.articleCategory.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });

  return (
    <>
      <div className="mb-5">
        <h1 className="text-2xl font-extrabold">مقاله‌ی جدید</h1>
        <p className="mt-1 text-sm text-slate-500">
          محتوا را بخش‌بخش بنویسید، عکس و ویدیوی آپارات اضافه کنید و بعد از دیدن پیش‌نمایش منتشر کنید.
        </p>
      </div>
      <div className="rounded-3xl border border-slate-200 bg-white p-3 sm:p-6">
        <ArticleEditor
          article={{
            title: "",
            slug: "",
            excerpt: "",
            body: "",
            blocks: "",
            status: "DRAFT",
            relatedTest: "",
            categoryId: "",
            coverImage: "",
            coverAlt: "",
            coverLink: "",
            metaTitle: "",
            metaDescription: "",
            canonicalUrl: "",
            noIndex: false,
            tags: "",
          }}
          tests={tests.map((test) => ({ slug: test.slug, label: `${test.code} – ${test.title}` }))}
          categories={categories}
        />
      </div>
    </>
  );
}
