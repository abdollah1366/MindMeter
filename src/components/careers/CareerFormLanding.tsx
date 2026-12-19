import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { isPositionAccepting } from "@/lib/careers/status";
import type { CareerFormDefinition } from "@/lib/careers/types";
import { toPersianDigits } from "@/lib/scoring";
import PositionCard from "@/components/careers/PositionCard";

type Props = {
  formKey: string;
  badge: string;
  heading: string;
  intro: string[];
  notes?: string[];
  ctaLabel: string;
};

function parseDefinition(raw: string | undefined, title: string): CareerFormDefinition | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as CareerFormDefinition;
    if (!parsed || !Array.isArray(parsed.sections)) return null;
    return { ...parsed, title: parsed.title || title };
  } catch {
    return null;
  }
}

/** صفحه‌ی معرفی فرم‌های تخصصی/پشتیبانی و موقعیت‌های متصل به آن. */
export default async function CareerFormLanding({ formKey, badge, heading, intro, notes = [], ctaLabel }: Props) {
  const form = await db.careerForm.findUnique({
    where: { key: formKey },
    include: { versions: { where: { status: "PUBLISHED" }, orderBy: { version: "desc" }, take: 1 } },
  });
  if (!form || !form.active) notFound();

  const version = form.versions[0];
  const definition = parseDefinition(version?.definitionJson, form.title);
  const sections = (definition?.sections ?? [])
    .map((s) => ({
      key: s.key,
      title: s.title,
      description: s.description ?? "",
      count: s.questions.filter((q) => q.active !== false).length,
      hasAudio: s.questions.some((q) => q.active !== false && q.type === "AUDIO"),
    }))
    .filter((s) => s.count > 0);

  const positions = await db.careerPosition.findMany({
    where: { formId: form.id, active: true, category: { active: true } },
    orderBy: [{ featured: "desc" }, { sortOrder: "asc" }],
    include: { category: { select: { title: true, slug: true } } },
  });
  const accepting = positions.filter((p) => isPositionAccepting(p));
  const first = accepting[0];
  const allQuestions = sections.reduce((sum, s) => sum + s.count, 0);

  return (
    <div className="space-y-5 pb-6">
      <nav aria-label="مسیر صفحه" className="text-xs text-slate-500">
        <Link href="/careers" className="hover:text-brand-700 hover:underline">
          فرصت‌های همکاری
        </Link>
        <span className="mx-1.5" aria-hidden="true">
          /
        </span>
        <span className="text-slate-700">{badge}</span>
      </nav>

      <header className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-xs font-bold text-brand-700">{badge}</p>
            <h1 className="mt-1 text-2xl font-extrabold leading-tight text-slate-900 sm:text-3xl">{heading}</h1>
            <div className="mt-3 space-y-2 text-sm leading-8 text-slate-600">
              {intro.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </div>
          <div className="w-full rounded-2xl bg-surface p-4 text-xs leading-6 text-slate-600 sm:w-64">
            <p className="font-extrabold text-slate-800">مشخصات فرم</p>
            <dl className="mt-2 space-y-1">
              <div className="flex justify-between gap-2">
                <dt>عنوان:</dt>
                <dd className="text-end font-bold text-slate-700">{definition?.title ?? form.title}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>تعداد بخش‌ها:</dt>
                <dd className="font-bold text-slate-700">{toPersianDigits(sections.length)} بخش</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>تعداد سؤال‌ها:</dt>
                <dd className="font-bold text-slate-700">{toPersianDigits(allQuestions)} سؤال</dd>
              </div>
              {typeof definition?.estimatedMinutes === "number" && (
                <div className="flex justify-between gap-2">
                  <dt>زمان تقریبی:</dt>
                  <dd className="font-bold text-slate-700">حدود {toPersianDigits(definition.estimatedMinutes)} دقیقه</dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt>نسخه‌ی منتشرشده:</dt>
                <dd className="font-bold text-slate-700">{version ? `نسخه ${toPersianDigits(version.version)}` : "—"}</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          {first ? (
            <Link href={`/careers/apply/${first.slug}`} className="rounded-xl bg-brand-600 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-brand-700">
              {ctaLabel} — {first.title}
            </Link>
          ) : (
            <span className="rounded-xl bg-slate-100 px-5 py-3 text-sm font-bold text-slate-500" aria-disabled="true">
              در حال حاضر موقعیتی با پذیرش فعال برای این فرم نیست
            </span>
          )}
          <Link href="/careers/profile" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:border-brand-300 hover:text-brand-700">
            تکمیل / ویرایش پروفایل همکاری
          </Link>
          <Link href="/careers/my" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:border-brand-300 hover:text-brand-700">
            پرتال درخواست‌های من
          </Link>
        </div>
        {!first && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-900">
            این فرم آماده است، اما هیچ موقعیت فعالی در حال حاضر برای آن پذیرش درخواست ندارد. می‌توانید{" "}
            <Link href="/careers#positions" className="font-bold underline">
              سایر موقعیت‌های فعال
            </Link>{" "}
            را ببینید. فعال بودن این مسیر به‌معنای جذب فعال نیست.
          </p>
        )}
        {notes.length > 0 && (
          <ul className="mt-4 space-y-1.5 rounded-2xl border border-brand-100 bg-brand-50/60 p-4 text-xs leading-7 text-brand-900">
            {notes.map((n) => (
              <li key={n}>• {n}</li>
            ))}
          </ul>
        )}
      </header>

      {sections.length > 0 && (
        <section aria-labelledby="landing-sections-title" className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 id="landing-sections-title" className="text-base font-extrabold text-slate-900">
            این فرم از چه بخش‌هایی تشکیل شده است؟
          </h2>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            همه‌ی پاسخ‌ها به‌صورت خودکار به‌عنوان پیش‌نویس برای حساب شما ذخیره می‌شود و پیش از ارسال می‌توانید آن‌ها را بازبینی و ویرایش کنید. سؤالات شرطی فقط در
            صورت لزوم نمایش داده می‌شوند.
          </p>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2">
            {sections.map((s, i) => (
              <li key={s.key} className="rounded-2xl border border-slate-100 bg-surface p-4">
                <div className="flex items-center gap-2">
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-xs font-extrabold text-brand-700">{toPersianDigits(i + 1)}</span>
                  <h3 className="text-sm font-extrabold text-slate-800">{s.title}</h3>
                </div>
                {s.description && <p className="mt-1.5 text-xs leading-6 text-slate-500">{s.description}</p>}
                <p className="mt-1.5 text-[11px] text-slate-400">
                  {toPersianDigits(s.count)} سؤال{s.hasAudio ? " — شامل یک فایل صوتی اختیاری (۶۰ تا ۹۰ ثانیه)" : ""}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-labelledby="landing-positions-title">
        <h2 id="landing-positions-title" className="text-lg font-extrabold text-slate-900">
          موقعیت‌های متصل به این فرم
        </h2>
        {positions.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-sm leading-7 text-slate-500">
            هنوز موقعیتی برای این فرم ثبت نشده است. می‌توانید{" "}
            <Link href="/careers#positions" className="font-bold text-brand-700 hover:underline">
              سایر موقعیت‌های همکاری
            </Link>{" "}
            را ببینید.
          </p>
        ) : (
          <>
            <p className="mt-1 text-xs leading-6 text-slate-500">
              وضعیت هر موقعیت جداست؛ موقعیت‌های دارای پذیرش فعال دکمه‌ی ثبت دارند و موقعیت‌های دیگر فعلاً درخواست نمی‌پذیرند.
            </p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {positions.map((p) => (
                <PositionCard key={p.slug} p={p} />
              ))}
            </div>
          </>
        )}
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 text-xs leading-7 text-slate-500 sm:p-6">
        <h2 className="text-sm font-extrabold text-slate-800">شفافیت درباره‌ی بررسی درخواست</h2>
        <p className="mt-2">
          این فرم ابزار غربالگری اولیه‌ی همکاری است، نه آزمون روان‌شناختی اعتبارسنجی‌شده. سؤالات بسته با قواعد قطعی و پاسخ‌های تشریحی با کمک تحلیل هوشمند و بازبینی
          انسانی بررسی می‌شوند. امتیاز یا تحلیل داخلی هرگز در پرتال متقاضی نمایش داده نمی‌شود و نتیجه‌ی خودکار به‌تنهایی مبنای رد یا پذیرش نیست. ثبت درخواست هیچ
          تعهد استخدامی یا تضمین درآمدی ایجاد نمی‌کند.
        </p>
        <p className="mt-2">
          برای ثبت نهایی به حساب کاربری وارد می‌شوید، شماره موبایل‌تان را با کد پیامکی تأیید می‌کنید و پروفایل همکاری را تکمیل می‌کنید. کد پیگیری بلافاصله پس از
          ارسال نمایش داده می‌شود و وضعیت را می‌توانید در{" "}
          <Link href="/careers/track" className="font-bold text-brand-700 hover:underline">
            صفحه‌ی پیگیری
          </Link>{" "}
          یا{" "}
          <Link href="/careers/my" className="font-bold text-brand-700 hover:underline">
            پرتال همکاری
          </Link>{" "}
          ببینید.
        </p>
      </section>
    </div>
  );
}
