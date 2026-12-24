import Link from "next/link";
import { categories } from "@/data/categories";
import { SITE_CONTACT } from "@/lib/site";

export default function Footer() {
  return (
    <footer className="no-print mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:grid-cols-3">
        <div>
          <p className="text-lg font-extrabold text-brand-600">مایندمتر</p>
          <p className="mt-3 leading-7 text-slate-500">
            تست‌های روانشناسی آنلاین به زبان فارسی، برای شناخت بهتر خود.
          </p>
          <p className="mt-4 font-bold text-slate-700">تماس با ما</p>
          <p className="mt-2 leading-7 text-slate-500">
            نشانی: {SITE_CONTACT.address}
          </p>
          <p className="mt-1 leading-7 text-slate-500">
            تلفن:{" "}
            <a href={SITE_CONTACT.phoneTel} dir="ltr" className="font-bold text-slate-700 hover:text-brand-600">
              {SITE_CONTACT.phoneDisplay}
            </a>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={SITE_CONTACT.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
            >
              واتس‌اپ
            </a>
            <a
              href={SITE_CONTACT.telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700 hover:bg-sky-100"
            >
              تلگرام
            </a>
          </div>
        </div>
        <div>
          <p className="font-bold">دسته‌بندی‌ها</p>
          <ul className="mt-3 space-y-2 text-slate-500">
            {categories.map((c) => (
              <li key={c.slug}>
                <Link href={`/categories/${c.slug}`} className="hover:text-brand-600">
                  {c.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-bold">لینک‌ها</p>
          <ul className="mt-3 space-y-2 text-slate-500">
            <li><Link href="/tests" className="hover:text-brand-600">همه‌ی تست‌ها</Link></li>
            <li><Link href="/speech" className="hover:text-brand-600">ارزیابی گفتار و زبان</Link></li>
            <li><Link href="/blog" className="hover:text-brand-600">مقالات</Link></li>
            <li><Link href="/clinicians" className="hover:text-brand-600">روانشناسان و پزشکان</Link></li>
            <li><Link href="/academy" className="hover:text-brand-600">آکادمی و دوره‌ها</Link></li>
            <li><Link href="/certificates" className="hover:text-brand-600">استعلام گواهی</Link></li>
            <li><Link href="/clinician/apply" className="hover:text-brand-600">عضویت متخصصان</Link></li>
            <li><Link href="/subscriptions" className="hover:text-brand-600">اشتراک متخصصان</Link></li>
            <li><Link href="/pricing" className="hover:text-brand-600">سیاست قیمت‌گذاری</Link></li>
            <li><Link href="/game" className="hover:text-brand-600">بازی روزانه</Link></li>
            <li><Link href="/careers" className="hover:text-brand-600">فرصت‌های همکاری</Link></li>
            <li><Link href="/support" className="hover:text-brand-600">پشتیبانی و سوالات متداول</Link></li>
            <li><Link href="/about" className="hover:text-brand-600">درباره ما</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-sand-200 bg-sand-50 px-4 py-4 text-center text-xs leading-6 text-slate-500">
        <p>نتایج تست‌های این سایت جنبه‌ی آگاهی‌بخشی دارد و جایگزین تشخیص یا مشاوره‌ی متخصص نیست.</p>
        <p dir="ltr">www.mindmetr.ir</p>
      </div>
    </footer>
  );
}
