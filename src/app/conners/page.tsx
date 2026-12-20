import type { Metadata } from "next";
import Link from "next/link";
import { getTest } from "@/data/tests";
import JsonLd from "@/components/JsonLd";
import { CONNERS_META, CONNERS_SLUGS } from "@/lib/conners/types";
import { faNum } from "@/lib/conners/ui";

export const metadata: Metadata = {
  title: "مجموعه آزمون‌های کانرز | مایندمتر",
  description: "مجموعه مقیاس‌های کانرز والدین، معلمان و بزرگسالان برای ارزیابی نشانه‌های نقص توجه و بیش‌فعالی؛ معرفی علمی، شاخص‌ها و نحوه اجرا.",
};

const RESPONDENT_TEXT: Record<string, string> = {
  PARENT: "والد یا سرپرست کودک",
  TEACHER: "معلم کودک یا نوجوان",
  SELF: "خود فرد (بزرگسال)",
};

export default function ConnersHubPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "مجموعه آزمون‌های کانرز مایندمتر",
          itemListElement: CONNERS_SLUGS.map((slug, i) => {
            const def = getTest(slug);
            return {
              "@type": "ListItem",
              position: i + 1,
              name: def?.title ?? slug,
              url: `https://mindmetr.ir/conners/${slug === "conners-parent" ? "parent" : slug === "conners-teacher" ? "teacher" : "adult"}`,
            };
          }),
        }}
      />
      <header className="rounded-3xl bg-gradient-to-bl from-brand-600 via-brand-700 to-calm-700 px-6 py-10 text-white">
        <p className="text-xs text-brand-100">مجموعه آزمون‌های کانرز</p>
        <h1 className="mt-2 text-2xl font-extrabold leading-relaxed sm:text-3xl">ارزیابی نشانه‌های نقص توجه و بیش‌فعالی</h1>
        <p className="mt-3 max-w-2xl text-sm leading-8 text-brand-100">
          سه فرم مستقل والدین، معلمان و بزرگسالان؛ هر فرم پاسخ‌دهنده، کلید نمره‌گذاری و هنجار مستقل خود را دارد.
          مقایسه والد و معلم فقط بر مبنای نمره استاندارد انجام می‌شود.
        </p>
      </header>

      <section className="mt-8 grid gap-4 md:grid-cols-3" aria-label="فرم‌های کانرز">
        {CONNERS_SLUGS.map((slug) => {
          const def = getTest(slug);
          const meta = CONNERS_META[slug];
          if (!def) return null;
          const href = `/conners/${slug === "conners-parent" ? "parent" : slug === "conners-teacher" ? "teacher" : "adult"}`;
          return (
            <article key={slug} className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5">
              <p dir="ltr" className="text-left text-[11px] text-slate-400">{def.englishTitle}</p>
              <h2 className="mt-1 text-base font-extrabold leading-7 text-slate-900">{def.title}</h2>
              <p className="mt-1 text-xs text-slate-500">
                پاسخ‌دهنده: {RESPONDENT_TEXT[meta.respondentType]} · {faNum(meta.ageMin)} تا {faNum(meta.ageMax)} سال
              </p>
              <p className="mt-2 flex-1 text-sm leading-7 text-slate-600">{def.shortDescription}</p>
              <p className="mt-2 text-[11px] text-slate-400">
                {faNum(def.questions.length)} گویه · زمان تقریبی {faNum(def.estimatedMinutes)} دقیقه
              </p>
              <Link href={href} className="mt-3 inline-block rounded-xl bg-brand-600 px-4 py-2 text-center text-sm font-bold text-white hover:bg-brand-700">
                مشاهده معرفی فرم
              </Link>
            </article>
          );
        })}
      </section>

      <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6" aria-label="تفاوت فرم‌ها">
        <h2 className="text-lg font-extrabold text-slate-900">کدام فرم برای چه کسی؟</h2>
        <ul className="mt-2 list-inside list-disc space-y-1 text-sm leading-8 text-slate-700">
          <li><b>فرم والدین:</b> وقتی والد یا سرپرست رفتار کودک را در خانه مشاهده می‌کند.</li>
          <li><b>فرم معلمان:</b> وقتی معلم رفتار کودک را در محیط آموزشی مشاهده می‌کند؛ برای نتیجه کامل‌تر، هر دو فرم با هم ارسال می‌شوند.</li>
          <li><b>فرم بزرگسالان:</b> خودگزارشی فرد بزرگسال درباره نشانه‌های توجه، فعالیت و تکانشگری.</li>
        </ul>
        <p className="mt-2 text-sm leading-8 text-slate-600">
          نتیجه هر فرم ابزار غربالگری و کمک‌تشخیصی است و جایگزین مصاحبه و قضاوت بالینی نیست. اختلاف گزارش والد و معلم نیز اطلاعات مهمی درباره تفاوت رفتار در خانه و مدرسه می‌دهد.
        </p>
      </section>
    </div>
  );
}
