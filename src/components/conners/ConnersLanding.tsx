import Link from "next/link";
import { getTest } from "@/data/tests";
import JsonLd from "@/components/JsonLd";
import { CONNERS_META, type ConnersSlug } from "@/lib/conners/types";
import { faNum } from "@/lib/conners/ui";
import { getConnersGateState, hasConnersLicensedFile } from "@/lib/conners/conners.server";

const FAQ_BASE = [
  {
    q: "آیا نتیجه این آزمون به‌تنهایی به معنای تشخیص ADHD است؟",
    a: "خیر. این مقیاس ابزار غربالگری و کمک‌تشخیصی است و نتیجه آن باید در کنار مصاحبه بالینی، مشاهده رفتار در محیط‌های مختلف و سایر اطلاعات تفسیر شود.",
  },
  {
    q: "تفاوت فرم والدین و معلمان چیست؟",
    a: "هر دو فرم نشانه‌ها را از دو محیط متفاوت (خانه و مدرسه) ارزیابی می‌کنند و کلید و هنجار مستقل دارند. اختلاف گزارش‌ها طبیعی است و به‌تنهایی نشانه بی‌اعتباری هیچ‌یک نیست؛ مقایسه روی نمره استاندارد انجام می‌شود، نه نمره خام.",
  },
  {
    q: "نتیجه چه زمانی آماده می‌شود؟",
    a: "نمره‌گذاری بلافاصله پس از تکمیل پاسخ‌ها در سرور انجام می‌شود و گزارش پس از بررسی و تأیید متخصص نهایی می‌گردد.",
  },
];

const LIMITATIONS = [
  "این مقیاس ابزار غربالگری و کمک‌تشخیصی است و جایگزین مصاحبه بالینی و قضاوت متخصص نیست.",
  "تفسیر باید با توجه به سن، جنسیت، شرایط مشاهده و اطلاعات تکمیلی انجام شود.",
  "نمرات خام فرم‌های مختلف مستقیماً با هم مقایسه نمی‌شوند؛ مقایسه بر مبنای نمره استاندارد است.",
];

export default async function ConnersLanding({ slug }: { slug: ConnersSlug }) {
  const def = getTest(slug);
  const meta = CONNERS_META[slug];
  if (!def) return null;
  const live = hasConnersLicensedFile(slug) && (await getConnersGateState(slug)).enabled;
  const liveStartHref = live
    ? slug === "conners-adult"
      ? "/conners/adult/start"
      : slug === "conners-parent"
        ? "/conners/parent/start"
        : null
    : null;
  // فرم معلم خوداجرایی ندارد و از طریق لینک اختصاصی متخصص تکمیل می‌شود
  const specialistOnlyLive = live && !liveStartHref;
  const respondentLabel =
    meta.respondentType === "PARENT" ? "والد یا سرپرست کودک" : meta.respondentType === "TEACHER" ? "معلم کودک یا نوجوان" : "خود فرد";

  return (
    <article className="mx-auto w-full max-w-4xl px-4 py-8">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "FAQPage",
              mainEntity: FAQ_BASE.map((f) => ({
                "@type": "Question",
                name: f.q,
                acceptedAnswer: { "@type": "Answer", text: f.a },
              })),
            },
          ],
        }}
      />
      <header className="rounded-3xl bg-gradient-to-bl from-brand-600 via-brand-700 to-calm-700 px-6 py-10 text-white">
        <p dir="ltr" className="text-left text-xs text-brand-100">{def.englishTitle}</p>
        {slug === "conners-adult" && (
          <svg viewBox="0 0 640 160" className="mt-4 h-32 w-full rounded-2xl bg-white/5 sm:h-40" role="img" aria-label="شبکه عصبی و تمرکز">
            <g stroke="#7dd3fc" strokeOpacity="0.55" strokeWidth="1.5">
              <line x1="90" y1="80" x2="190" y2="45" /><line x1="90" y1="80" x2="185" y2="115" /><line x1="190" y1="45" x2="300" y2="70" />
              <line x1="185" y1="115" x2="300" y2="90" /><line x1="300" y1="70" x2="410" y2="40" /><line x1="300" y1="90" x2="415" y2="120" />
              <line x1="410" y1="40" x2="520" y2="75" /><line x1="415" y1="120" x2="525" y2="85" /><line x1="520" y1="75" x2="585" y2="60" />
              <line x1="525" y1="85" x2="580" y2="110" />
            </g>
            <g fill="#e0f2fe">
              <circle cx="90" cy="80" r="7" /><circle cx="190" cy="45" r="5" /><circle cx="185" cy="115" r="5" />
              <circle cx="300" cy="70" r="8" /><circle cx="300" cy="90" r="6" /><circle cx="410" cy="40" r="5" />
              <circle cx="415" cy="120" r="5" /><circle cx="520" cy="75" r="7" /><circle cx="525" cy="85" r="4" />
              <circle cx="585" cy="60" r="4" /><circle cx="580" cy="110" r="4" />
            </g>
            <circle cx="300" cy="80" r="34" fill="none" stroke="#38bdf8" strokeOpacity="0.7" strokeWidth="1.5" />
            <circle cx="300" cy="80" r="52" fill="none" stroke="#38bdf8" strokeOpacity="0.35" strokeWidth="1.5" />
          </svg>
        )}
        <h1 className="mt-2 text-2xl font-extrabold leading-relaxed sm:text-3xl">{def.title}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-8 text-brand-100">{def.shortDescription}</p>
        <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-xs text-brand-100">
          <span><b className="text-white">{faNum(def.questions.length)}</b> گویه</span>
          <span>گروه سنی: <b className="text-white">{faNum(meta.ageMin)} تا {faNum(meta.ageMax)} سال</b></span>
          <span>زمان تقریبی: <b className="text-white">{faNum(def.estimatedMinutes)} دقیقه</b></span>
          <span>پاسخ‌دهنده: <b className="text-white">{respondentLabel}</b></span>
        </dl>
      </header>

      <section className="mt-8" aria-label="معرفی علمی">
        <h2 className="text-lg font-extrabold text-slate-900">معرفی و کاربرد بالینی</h2>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-8 text-slate-700">{def.about}</p>
        <p className="mt-2 text-sm leading-8 text-slate-700">
          کاربردهای بالینی: غربالگری و پایش نشانه‌های نقص توجه و بیش‌فعالی، کمک به تصمیم‌گیری بالینی در کنار مصاحبه، مقایسه مشاهده در خانه و مدرسه،
          و پیگیری تغییرات در طول درمان (پیش‌آزمون، پس‌آزمون و پیگیری‌های دوره‌ای).
        </p>
      </section>

      <section className="mt-8" aria-label="شاخص‌های مورد ارزیابی">
        <h2 className="text-lg font-extrabold text-slate-900">شاخص‌های مورد ارزیابی</h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {meta.scales.map((s) => {
            const scaleDef = def.scales.find((x) => x.key === s.key);
            return (
              <li key={s.key} className="rounded-2xl border border-slate-200 bg-white p-4">
                <h3 className="text-sm font-extrabold text-slate-900">{s.title}</h3>
                {scaleDef?.description && <p className="mt-1 text-xs leading-6 text-slate-600">{scaleDef.description}</p>}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-8" aria-label="نحوه اجرا">
        <h2 className="text-lg font-extrabold text-slate-900">نحوه اجرا</h2>
        <p className="mt-2 text-sm leading-8 text-slate-700">{def.instructions}</p>
        <ol className="mt-2 list-inside list-decimal space-y-1 text-sm leading-8 text-slate-700">
          <li>مشخصات آزمودنی و پاسخ‌دهنده ثبت می‌شود.</li>
          <li>به هر گویه بر اساس گزینه‌های پاسخ پاسخ داده می‌شود؛ پاسخ‌ها به‌صورت خودکار ذخیره می‌شوند و امکان بازگشت وجود دارد.</li>
          <li>پیش از ثبت نهایی، پاسخ‌ها مرور می‌شوند.</li>
          <li>پس از تکمیل، نمره‌گذاری در سرور انجام و گزارش برای بررسی متخصص آماده می‌شود.</li>
        </ol>
      </section>

      {(slug === "conners-parent" || slug === "conners-teacher") && (
        <section className="mt-8" aria-label="تفاوت فرم والدین و معلمان">
          <h2 className="text-lg font-extrabold text-slate-900">تفاوت فرم والدین و معلمان</h2>
          <p className="mt-2 text-sm leading-8 text-slate-700">
            فرم والدین رفتار کودک در خانه و فرم معلمان رفتار او در محیط آموزشی را می‌سنجد؛ هر دو فرم کلید نمره‌گذاری و هنجار مستقل دارند.
            به همین دلیل مقایسه آن‌ها فقط روی نمره استاندارد (T) انجام می‌شود و اختلاف دو گزارش اطلاعات ارزشمندی درباره تفاوت رفتار در دو محیط می‌دهد.
          </p>
        </section>
      )}

      <section className="mt-8" aria-label="محدودیت‌ها">
        <h2 className="text-lg font-extrabold text-slate-900">محدودیت‌های تفسیر</h2>
        <ul className="mt-2 list-inside list-disc space-y-1 text-sm leading-8 text-slate-700">
          {LIMITATIONS.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </section>

      <section className="mt-8" aria-label="منابع علمی">
        <h2 className="text-lg font-extrabold text-slate-900">منبع علمی</h2>
        <p className="mt-2 text-sm leading-8 text-slate-700">{def.source.citation}</p>
      </section>

      <section className="mt-8" aria-label="پرسش‌های متداول">
        <h2 className="text-lg font-extrabold text-slate-900">پرسش‌های متداول</h2>
        <div className="mt-3 space-y-2">
          {FAQ_BASE.map((f) => (
            <details key={f.q} className="rounded-2xl border border-slate-200 bg-white p-4">
              <summary className="cursor-pointer text-sm font-extrabold text-slate-900">{f.q}</summary>
              <p className="mt-2 text-sm leading-7 text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 text-center" aria-label="شروع آزمون">
        <p className="text-sm font-bold leading-7 text-slate-700">
          {liveStartHref
            ? "آزمون فعال است؛ پس از ورود می‌توانید آن را شروع کنید."
            : specialistOnlyLive
              ? "این فرم فعال است و از طریق لینک اختصاصی متخصص تکمیل می‌شود؛ برای دریافت لینک فرم معلم به متخصص خود مراجعه کنید."
              : "این آزمون در حال حاضر فعال نیست."}
        </p>
        {liveStartHref ? (
          <Link href={liveStartHref} className="mt-3 inline-block rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
            شروع آزمون
          </Link>
        ) : specialistOnlyLive ? (
          <Link href={`/tests/${slug}`} className="mt-3 inline-block rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
            مشاهده صفحه آزمون
          </Link>
        ) : (
          <button
            type="button"
            disabled
            className="mt-3 cursor-not-allowed rounded-xl bg-slate-300 px-6 py-2.5 text-sm font-bold text-white"
            title="پس از فعال‌سازی رسمی در دسترس قرار می‌گیرد"
          >
            شروع آزمون
          </button>
        )}
        <p className="mt-2 text-[11px] text-slate-400">
          <Link href="/conners" className="font-bold text-brand-700 hover:underline">بازگشت به مجموعه کانرز</Link>
        </p>
      </section>
    </article>
  );
}
