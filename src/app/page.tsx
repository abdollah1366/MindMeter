import Link from "next/link";
import { summarize, inCategory } from "@/lib/test-summary";
import TestCard from "@/components/TestCard";
import CategoryCard from "@/components/CategoryCard";
import SearchBox from "@/components/SearchBox";
import { categories } from "@/data/categories";
import { getFeaturedVisibleTests, getVisibleTests } from "@/lib/tests-service";
import { listPublishedArticles } from "@/lib/articles";
import { formatJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";
import JsonLd from "@/components/JsonLd";
import { SITE_NAME, absoluteUrl } from "@/lib/site";
import { getSiteStats } from "@/lib/public-stats";
import { testPrices } from "@/lib/test-pricing";
import { faCount } from "@/lib/test-summary";

const steps = [
  { title: "انتخاب تست", text: "از میان دسته‌بندی‌ها، تست مورد نظرتان را پیدا کنید." },
  { title: "پاسخ به سؤال‌ها", text: "با آرامش و صادقانه به سؤال‌ها پاسخ دهید." },
  { title: "دریافت گزارش", text: "نتیجه را فوراً ببینید، در پرونده ذخیره کنید و گزارش رسمی چاپ کنید." },
];

export default async function HomePage() {
  const [tests, featured, articles, stats, prices] = await Promise.all([
    getVisibleTests(),
    getFeaturedVisibleTests(),
    listPublishedArticles(4),
    getSiteStats(),
    testPrices(),
  ]);
  return (
    <div className="space-y-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            { "@type": "Organization", name: SITE_NAME, url: absoluteUrl("/"), logo: absoluteUrl("/icons/icon-512.png") },
            {
              "@type": "WebSite",
              name: SITE_NAME,
              url: absoluteUrl("/"),
              inLanguage: "fa",
              potentialAction: { "@type": "SearchAction", target: `${absoluteUrl("/tests")}?q={search_term_string}`, "query-input": "required name=search_term_string" },
            },
          ],
        }}
      />
      {/* معرفی */}
      <section className="rounded-3xl bg-gradient-to-bl from-brand-600 via-brand-700 to-calm-700 px-6 py-14 text-white sm:px-12">
        <h1 className="text-3xl font-extrabold leading-relaxed sm:text-4xl">
          خودت را بهتر بشناس
        </h1>
        <p className="mt-4 max-w-2xl leading-8 text-brand-100">
          مایندمتر مجموعه‌ای از تست‌های استاندارد و معتبر بین‌المللی روانشناسی به زبان فارسی است؛ با نتیجه‌ی
          فوری، پرونده‌ی شخصی و گزارش قابل چاپ برای ارائه به روانشناس یا پزشک.
        </p>
        <div className="mt-8">
          <SearchBox />
        </div>
        <div className="mt-8 flex flex-wrap gap-x-8 gap-y-4 text-sm text-brand-100">
          <span>
            <b className="block text-2xl text-white">{toPersianDigits(tests.length)}</b> تست استاندارد
          </span>
          <span>
            <b className="block text-2xl text-white">{toPersianDigits(categories.length)}</b> دسته‌بندی
          </span>
          {stats.totalCompleted > 0 && (
            <span data-testid="stat-completed">
              <b className="block text-2xl text-white">{faCount(stats.totalCompleted)}</b> تست انجام‌شده
            </span>
          )}
          {stats.users > 0 && (
            <span>
              <b className="block text-2xl text-white">{faCount(stats.users)}</b> کاربر
            </span>
          )}
          {stats.clinicians > 0 && (
            <span>
              <b className="block text-2xl text-white">{faCount(stats.clinicians)}</b> متخصص
            </span>
          )}
        </div>
      </section>

      {/* دسته‌بندی‌ها */}
      <section id="categories" className="scroll-mt-24">
        <h2 className="text-2xl font-extrabold">دسته‌بندی تست‌ها</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((c) => (
            <CategoryCard key={c.slug} category={c} count={tests.filter((t) => inCategory(t, c.slug)).length} />
          ))}
        </div>
      </section>

      {/* ماژول ارزیابی گفتار و زبان */}
      <section className="rounded-3xl border border-brand-200 bg-gradient-to-l from-brand-50 to-calm-50 p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold text-accent-600">ماژول جدید</p>
            <h2 className="mt-1 text-xl font-extrabold">ارزیابی گفتار و زبان</h2>
            <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600">
              فهرست آزمون‌های صوت، تولید گفتار، روانی گفتار، زبان، اختلالات نورولوژیک و بلع؛ همه در حال آماده‌سازی.
            </p>
          </div>
          <Link
            href="/speech"
            className="shrink-0 rounded-xl bg-brand-600 px-5 py-2.5 text-center text-sm text-white hover:bg-brand-700"
          >
            مشاهده‌ی فهرست ←
          </Link>
        </div>
      </section>

      {/* مجموعه کانرز */}
      <section className="rounded-3xl border border-brand-200 bg-gradient-to-l from-brand-50 to-calm-50 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-accent-600">مجموعه جدید</p>
            <h2 className="mt-1 text-xl font-extrabold">مجموعه آزمون‌های کانرز</h2>
            <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600">
              فرم‌های والدین، معلمان و بزرگسالان برای ارزیابی نشانه‌های نقص توجه و بیش‌فعالی؛ با مقایسه گزارش خانه و مدرسه و پیگیری روند درمان.
            </p>
          </div>
          <Link href="/conners" className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
            مشاهده مجموعه کانرز
          </Link>
        </div>
      </section>

      {/* تست‌های پرطرفدار */}
      <section>
        <div className="flex items-end justify-between">
          <h2 className="text-2xl font-extrabold">تست‌های پرطرفدار</h2>
          <Link href="/tests" className="text-sm text-brand-600 hover:underline">
            مشاهده‌ی همه ←
          </Link>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((t) => (
            <TestCard key={t.slug} test={summarize(t, stats.byTest[t.slug], prices[t.slug])} />
          ))}
        </div>
      </section>

      {/* مراحل */}
      <section>
        <h2 className="text-2xl font-extrabold">چطور کار می‌کند؟</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {steps.map((s, i) => (
            <div key={s.title} className="rounded-2xl border border-slate-200 bg-white p-6">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-sand-100 font-bold text-calm-700">
                {toPersianDigits(i + 1)}
              </span>
              <h3 className="mt-4 font-bold">{s.title}</h3>
              <p className="mt-2 text-sm leading-7 text-slate-500">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* مقالات */}
      <section>
        <div className="flex items-end justify-between">
          <h2 className="text-2xl font-extrabold">تازه‌ترین مقالات</h2>
          <Link href="/blog" className="text-sm text-brand-600 hover:underline">
            همه‌ی مقالات ←
          </Link>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {articles.map((a) => (
            <Link
              key={a.slug}
              href={`/blog/${a.slug}`}
              className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-brand-500"
            >
              <p className="text-xs text-slate-400">{a.publishedAt && formatJalali(a.publishedAt)}</p>
              <h3 className="mt-2 font-bold">{a.title}</h3>
              <p className="mt-2 text-sm leading-7 text-slate-500">{a.excerpt}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
