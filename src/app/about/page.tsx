import type { Metadata } from "next";
import { db } from "@/lib/db";
import { aboutPeople, aboutScientificRoots, type AboutPerson } from "@/data/about-people";

export const metadata: Metadata = {
  title: "درباره ما",
  description:
    "مایندمتر؛ پیوند دانش روان‌شناسی، روان‌پزشکی، علوم اعصاب شناختی و فناوری سلامت دیجیتال. با همراهی علمی اساتید و متخصصان، ابزارهای ارزیابی روان‌شناختی و شناختی توسعه می‌دهیم.",
};

/** جای تصویر هر نفر؛ تا وقتی image تنظیم نشده، خالی و با نشانگر نمایش داده می‌شود. */
function PersonAvatar({ person }: { person: AboutPerson }) {
  if (person.image) {
    return (
      <img
        src={person.image}
        alt={person.name}
        loading="lazy"
        className="h-24 w-24 rounded-full border-4 border-white object-cover shadow-sm ring-1 ring-slate-200"
      />
    );
  }
  return (
    <div
      role="img"
      aria-label="جای تصویر"
      className="grid h-24 w-24 place-items-center rounded-full border-4 border-white bg-gradient-to-br from-brand-50 to-calm-50 text-calm-300 shadow-sm ring-1 ring-slate-200"
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-11 w-11" aria-hidden="true">
        <circle cx="12" cy="8.2" r="3.6" stroke="currentColor" strokeWidth="1.4" />
        <path d="M4.8 20c.9-3.6 3.7-5.6 7.2-5.6s6.3 2 7.2 5.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export default async function AboutPage() {
  // اعضای تیم از پنل ادمین مدیریت می‌شوند؛ اگر هنوز چیزی ثبت نشده، فهرست پیش‌فرض نمایش داده می‌شود.
  const stored = await db.teamMember.findMany({
    where: { published: true },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
  });
  const people: AboutPerson[] =
    stored.length > 0
      ? stored.map((member) => ({
          name: member.name,
          role: member.role,
          affiliation: member.affiliation ?? undefined,
          image: member.image ?? undefined,
          founder: member.founder,
        }))
      : aboutPeople;

  return (
    <div className="space-y-6">
      <article className="rounded-3xl border border-slate-200 bg-white p-6 leading-8 shadow-sm sm:p-8">
        <p className="text-xs font-bold text-brand-700">درباره مایندمتر</p>
        <h1 className="mt-2 text-2xl font-extrabold leading-relaxed sm:text-3xl">
          پیوند دانش، فناوری و سلامت روان
        </h1>
        <p className="mt-4 text-slate-600">
          مایندمتر با هدف ایجاد پلی میان روان‌شناسی، روان‌پزشکی، علوم اعصاب شناختی و فناوری‌های نوین سلامت شکل
          گرفته است. مأموریت ما توسعه‌ی ابزارهای دیجیتال ارزیابی روان‌شناختی و شناختی، تسهیل دسترسی به دانش
          تخصصی و فراهم‌کردن بستری برای خودشناسی و تصمیم‌گیری آگاهانه است.
        </p>
        <p className="mt-3 text-slate-600">
          فناوری در حوزه‌ی سلامت وقتی ارزش واقعی پیدا می‌کند که در کنار دانش علمی، تجربه‌ی بالینی و اخلاق حرفه‌ای
          قرار بگیرد. نتایج ابزارهای ما صرفاً جنبه‌ی آگاهی‌بخشی دارند و جایگزین ارزیابی تخصصی روان‌شناس،
          روان‌پزشک یا سایر متخصصان سلامت نیستند.
        </p>
      </article>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8" aria-labelledby="scientific-backing">
        <div className="max-w-3xl">
          <p className="text-xs font-bold text-accent-600">هویت علمی مایندمتر</p>
          <h2 id="scientific-backing" className="mt-2 text-2xl font-extrabold leading-relaxed">
            پشتوانه علمی و همراهان توسعه مایندمتر
          </h2>
          <p className="mt-3 text-sm leading-8 text-slate-600 sm:text-base">
            مایندمتر تنها یک پلتفرم نرم‌افزاری نیست؛ حاصل پیوند دانش روان‌شناسی، روان‌پزشکی، علوم اعصاب شناختی
            و انفورماتیک سلامت است. در مسیر طراحی و توسعه، از دانش و تجربه‌ی اساتید دانشگاهی، متخصصان بالینی
            و پژوهشگران علوم شناختی بهره گرفته‌ایم و این همراهی را ارزشی بنیادین می‌دانیم.
          </p>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {aboutScientificRoots.map((root) => (
            <div key={root.title} className="rounded-2xl border border-brand-100 bg-gradient-to-bl from-brand-50/70 to-calm-50/60 p-5">
              <p className="font-extrabold text-ink">{root.title}</p>
              <p className="mt-0.5 text-xs font-medium text-brand-700">{root.subtitle}</p>
              <p className="mt-2 text-sm leading-7 text-slate-600">{root.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-extrabold">همراهان علمی و توسعه</h3>
          <span className="text-xs text-slate-400">{people.length} نفر</span>
        </div>

        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {people.map((person) => (
            <li
              key={person.name}
              className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white px-4 py-6 text-center transition hover:border-brand-300 hover:shadow-sm"
            >
              <PersonAvatar person={person} />
              <p className="mt-3 font-extrabold leading-7 text-ink">{person.name}</p>
              <p className="mt-0.5 text-sm text-brand-700">{person.role}</p>
              {person.affiliation && <p className="mt-1 text-xs leading-6 text-slate-400">{person.affiliation}</p>}
              {person.founder && (
                <span className="mt-2 rounded-full bg-sand-100 px-2.5 py-0.5 text-[11px] font-medium text-sand-800">
                  بنیان‌گذار مایندمتر
                </span>
              )}
            </li>
          ))}
        </ul>

        <p className="mt-6 rounded-2xl bg-slate-50 px-4 py-3 text-sm leading-8 text-slate-500">
          صمیمانه از اساتید و متخصصانی که دانش، تجربه و نگاه علمی خود را در اختیار مسیر توسعه‌ی مایندمتر
          گذاشته‌اند سپاسگزاریم. باور داریم آینده‌ی سلامت روان در نقطه‌ی تلاقی دانش دانشگاهی، تجربه‌ی بالینی و
          فناوری‌های هوشمند شکل می‌گیرد.
        </p>
      </section>
    </div>
  );
}
