import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { isPositionAccepting, parseStringList, positionStatusMeta } from "@/lib/careers/status";
import { toPersianDigits } from "@/lib/scoring";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const position = await db.careerPosition.findUnique({ where: { slug }, select: { title: true, summary: true, active: true } });
  if (!position || !position.active) return { title: "موقعیت پیدا نشد" };
  return { title: position.title, description: position.summary };
}

function InfoList({ title, text }: { title: string; text: string }) {
  const lines = text
    .split(/\n|•/g)
    .map((s) => s.trim())
    .filter(Boolean);
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
      <h2 className="text-base font-extrabold text-slate-900">{title}</h2>
      {lines.length > 1 ? (
        <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-600">
          {lines.map((line) => (
            <li key={line} className="flex gap-2">
              <span className="mt-0.5 text-brand-500" aria-hidden="true">
                •
              </span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-600">{text}</p>
      )}
    </section>
  );
}

export default async function CareerPositionPage({ params }: Props) {
  const { slug } = await params;
  const position = await db.careerPosition.findUnique({
    where: { slug },
    include: {
      category: { select: { title: true, slug: true, active: true } },
      form: { select: { title: true, key: true, active: true } },
    },
  });
  if (!position || !position.active || !position.category.active) notFound();

  const meta = positionStatusMeta(position.status);
  const accepting = isPositionAccepting(position);
  const isBank = position.status === "TALENT_BANK";
  const coop = parseStringList(position.cooperationTypes);
  const pay = parseStringList(position.paymentModels);

  return (
    <div className="space-y-5 pb-6">
      <nav aria-label="مسیر صفحه" className="text-xs text-slate-500">
        <Link href="/careers" className="hover:text-brand-700 hover:underline">
          فرصت‌های همکاری
        </Link>
        <span className="mx-1.5" aria-hidden="true">
          /
        </span>
        <Link href={`/careers?category=${encodeURIComponent(position.category.slug)}#positions`} className="hover:text-brand-700 hover:underline">
          {position.category.title}
        </Link>
        <span className="mx-1.5" aria-hidden="true">
          /
        </span>
        <span className="text-slate-700">{position.title}</span>
      </nav>

      <header className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-8">
        <div className="flex flex-wrap items-start gap-4">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-brand-50 text-3xl" aria-hidden="true">
            {position.icon || "💼"}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full border px-3 py-1 text-xs font-bold ${meta.style}`}>{meta.label}</span>
              <span className="rounded-full bg-surface px-3 py-1 text-xs text-slate-600">{position.category.title}</span>
              {position.featured && <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">پیشنهاد ویژه</span>}
            </div>
            <h1 className="mt-2 text-2xl font-extrabold leading-tight text-slate-900 sm:text-3xl">{position.title}</h1>
            <p className="mt-3 text-sm leading-8 text-slate-600">{position.summary}</p>
          </div>
        </div>

        <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl bg-surface p-3">
            <dt className="text-[11px] text-slate-500">وضعیت پذیرش</dt>
            <dd className="mt-0.5 text-sm font-extrabold text-slate-800">{meta.label}</dd>
            <dd className="mt-0.5 text-[11px] leading-5 text-slate-500">{meta.description}</dd>
          </div>
          <div className="rounded-2xl bg-surface p-3">
            <dt className="text-[11px] text-slate-500">نوع همکاری</dt>
            <dd className="mt-0.5 text-sm font-bold leading-6 text-slate-800">{coop.length ? coop.join("، ") : "پس از بررسی و توافق"}</dd>
          </div>
          <div className="rounded-2xl bg-surface p-3">
            <dt className="text-[11px] text-slate-500">مدل پرداخت</dt>
            <dd className="mt-0.5 text-sm font-bold leading-6 text-slate-800">{pay.length ? pay.join("، ") : "توافقی بر اساس شرایط"}</dd>
          </div>
          <div className="rounded-2xl bg-surface p-3">
            <dt className="text-[11px] text-slate-500">ظرفیت جذب</dt>
            <dd className="mt-0.5 text-sm font-bold text-slate-800">
              {typeof position.capacity === "number" && position.capacity > 0 ? `${toPersianDigits(position.capacity)} نفر` : "پس از بررسی درخواست‌ها"}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          {accepting ? (
            <Link href={`/careers/apply/${position.slug}`} className="rounded-xl bg-brand-600 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-brand-700">
              {isBank ? "ثبت در بانک استعدادها (با رضایت جداگانه)" : "ثبت درخواست همکاری"}
            </Link>
          ) : (
            <span className="cursor-not-allowed rounded-xl bg-slate-100 px-5 py-3 text-sm font-bold text-slate-500" aria-disabled="true">
              این موقعیت در حال حاضر پذیرش درخواست ندارد
            </span>
          )}
          <Link href="/careers#positions" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:border-brand-300 hover:text-brand-700">
            سایر موقعیت‌ها
          </Link>
          <Link href="/careers/track" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:border-brand-300 hover:text-brand-700">
            پیگیری درخواست با کد
          </Link>
        </div>
        {isBank && (
          <p className="mt-3 rounded-2xl border border-brand-100 bg-brand-50 p-3 text-xs leading-7 text-brand-900">
            این موقعیت در حال حاضر جذب فعال ندارد و فقط برای «بانک استعدادها» باز است. ثبت درخواست نیازمند رضایت جداگانه برای نگهداری اطلاعات و ارتباط درباره‌ی
            فرصت‌های آینده است و به‌معنای استخدام یا وعده‌ی فرصت نیست.
          </p>
        )}
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <InfoList title="شرح وظایف" text={position.duties || "شرح وظایف این موقعیت به‌زودی تکمیل می‌شود."} />
          <InfoList title="شرایط و پیش‌نیازها" text={position.requirements || "شرایط این موقعیت به‌زودی تکمیل می‌شود."} />
          <InfoList title="مهارت‌های موردنیاز" text={position.skills || "مهارت‌های این موقعیت به‌زودی تکمیل می‌شود."} />
        </div>
        <aside className="space-y-4">
          <section className="rounded-3xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-extrabold text-slate-900">شرایط همکاری و پرداخت</h2>
            <p className="mt-2 text-sm leading-7 text-slate-600">
              {position.paymentTerms || "مبلغ و مدل پرداخت پس از بررسی درخواست، مصاحبه و توافق مکتوب نهایی می‌شود."}
            </p>
            <h3 className="mt-4 text-sm font-extrabold text-slate-800">دورکاری و محل کار</h3>
            <p className="mt-1 text-sm leading-7 text-slate-600">{position.remotePolicy || "شرایط دورکاری یا حضور پس از بررسی و توافق اعلام می‌شود."}</p>
          </section>
          <section className="rounded-3xl border border-brand-100 bg-brand-50/60 p-5">
            <h2 className="text-base font-extrabold text-slate-900">فرم این موقعیت</h2>
            <p className="mt-2 text-sm leading-7 text-slate-600">
              برای این موقعیت فرم «{position.form.title}» استفاده می‌شود. پیش از شروع فرم، باید پروفایل همکاری شما تکمیل و شماره موبایل‌تان تأیید شده باشد.
              پاسخ‌ها به‌صورت خودکار ذخیره می‌شوند.
            </p>
            <p className="mt-2 text-xs leading-6 text-slate-500">
              این فرم ابزار غربالگری اولیه‌ی همکاری است، نه آزمون روان‌شناختی اعتبارسنجی‌شده. ارزیابی‌های داخلی محرمانه‌اند و نتیجه‌ی خودکار به‌تنهایی مبنای
              پذیرش یا رد نیست.
            </p>
          </section>
          <section className="rounded-3xl border border-amber-200 bg-amber-50 p-5 text-xs leading-7 text-amber-900">
            <p className="font-extrabold">توجه</p>
            <p className="mt-1">
              ثبت درخواست هیچ تعهد استخدامی یا تضمین درآمدی ایجاد نمی‌کند. در صورت نیاز به مدارک بیشتر، مصاحبه، ارزیابی عملی یا دوره‌ی آزمایشی، از طریق پرتال
              همکاری و پیامک اطلاع‌رسانی می‌شود. دوره‌ی آزمایشی پیش‌فرض هفت‌روزه است و شرایط آن پیش از شروع مکتوب توافق می‌شود.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
