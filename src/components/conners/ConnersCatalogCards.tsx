import Link from "next/link";
import { getTest } from "@/data/tests";
import { CONNERS_META, type ConnersSlug } from "@/lib/conners/types";
import { RESPONDENT_LABEL, faNum } from "@/lib/conners/ui";
import { getConnersGateState, hasConnersLicensedFile } from "@/lib/conners/conners.server";

const INTRO_HREF: Record<ConnersSlug, string> = {
  "conners-parent": "/conners/parent",
  "conners-teacher": "/conners/teacher",
  "conners-adult": "/conners/adult",
};

/**
 * کارت‌های کانرز در فهرست تست‌ها و صفحات دسته‌بندی — در همان مجموعه تست‌های روان‌شناسی،
 * بدون سربرگ جدا. وضعیت فعال بودن هر فرم از گیت همان فرم خوانده می‌شود.
 */
export default async function ConnersCatalogCards({ slugs, title }: { slugs: ConnersSlug[]; title?: string }) {
  if (!slugs.length) return null;
  const liveBySlug = new Map<string, boolean>();
  await Promise.all(
    slugs.map(async (slug) => {
      liveBySlug.set(slug, hasConnersLicensedFile(slug) && (await getConnersGateState(slug)).enabled);
    }),
  );
  return (
    <section className="mt-6" aria-label={title ?? "آزمون‌های کانرز"}>
      {title && <h2 className="text-lg font-extrabold text-slate-900">{title}</h2>}
      <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {slugs.map((slug) => {
          const def = getTest(slug);
          const meta = CONNERS_META[slug];
          if (!def) return null;
          const live = liveBySlug.get(slug) ?? false;
          return (
            <article key={slug} className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-2">
                <p dir="ltr" className="text-left font-mono text-[11px] text-slate-400">{def.code}</p>
                {live ? (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">فعال</span>
                ) : (
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">به‌زودی</span>
                )}
              </div>
              <h3 className="mt-2 text-base font-extrabold leading-7 text-slate-900">{def.title}</h3>
              <p className="mt-1 flex-1 text-sm leading-7 text-slate-600">{def.shortDescription}</p>
              <p className="mt-2 text-[11px] leading-5 text-slate-500">
                پاسخ‌دهنده: {RESPONDENT_LABEL[meta.respondentType]} · {faNum(meta.ageMin)} تا {faNum(meta.ageMax)} سال · {faNum(def.questions.length)} گویه
              </p>
              <Link
                href={INTRO_HREF[slug]}
                className="mt-3 inline-block rounded-xl bg-brand-600 px-4 py-2 text-center text-sm font-bold text-white hover:bg-brand-700"
              >
                {live ? "مشاهده آزمون" : "مشاهده معرفی آزمون"}
              </Link>
            </article>
          );
        })}
      </div>
    </section>
  );
}

/** کارت M-CHAT-R/F در کاتالوگ تست‌ها و صفحات دسته‌بندی */
export function MchatCatalogCard() {
  const def = getTest("m-chat-rf");
  if (!def) return null;
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <article className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5">
        <div className="flex items-start justify-between gap-2">
          <p dir="ltr" className="text-left font-mono text-[11px] text-slate-400">{def.code}</p>
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">فعال</span>
        </div>
        <h3 className="mt-2 text-base font-extrabold leading-7 text-slate-900">{def.title}</h3>
        <p className="mt-1 flex-1 text-sm leading-7 text-slate-600">{def.shortDescription}</p>
        <p className="mt-2 text-[11px] leading-5 text-slate-500">
          پاسخ‌دهنده: والد یا مراقب · {faNum(def.questions.length)} گویه · ۱۶ تا ۳۰ ماه · حدود {faNum(def.estimatedMinutes)} دقیقه
        </p>
        <Link href="/tests/m-chat-rf" className="mt-3 inline-block rounded-xl bg-brand-600 px-4 py-2 text-center text-sm font-bold text-white hover:bg-brand-700">
          مشاهده و شروع آزمون
        </Link>
      </article>
    </div>
  );
}
