import type { Metadata } from "next";
import JobApplicationForm from "@/components/JobApplicationForm";

export const metadata: Metadata = {
  title: "فرصت‌های همکاری",
  description:
    "فرم درخواست همکاری با مایندمتر؛ پاسخ‌ها و فایل صوتی فقط برای بررسی درخواست استفاده می‌شود و نتیجه‌ی ارزیابی محرمانه است.",
};

export default function CareersPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <header className="rounded-3xl bg-gradient-to-br from-brand-600 to-calm-600 p-6 text-white sm:p-8">
        <p className="text-sm text-white/80">مایندمتر</p>
        <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">فرصت همکاری با تیم مایندمتر</h1>
        <p className="mt-3 text-sm leading-7 text-white/90">
          اگر به کار با مردم، پیگیری دقیق و یادگیری ابزارهای جدید علاقه دارید، این فرم را کامل کنید. پاسخ‌ها به ما کمک می‌کند
          تناسب شما با نیازهای تیم را بهتر بسنجیم.
        </p>
        <ul className="mt-4 grid gap-2 text-sm leading-6 text-white/90 sm:grid-cols-2">
          <li>• پاسخ‌دهی تلفنی و پیام‌رسان‌ها</li>
          <li>• پیگیری ثبت‌نام و پشتیبانی کاربران</li>
          <li>• کار با پنل مدیریت و ابزارهای هوش مصنوعی</li>
          <li>• امکان همکاری دورکاری</li>
        </ul>
      </header>

      <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-7 text-slate-600">
        <p className="font-bold text-slate-800">نکته‌ی مهم درباره‌ی محرمانگی</p>
        <p>
          پاسخ‌های این فرم و فایل صوتی شما فقط در اختیار مدیر سایت قرار می‌گیرد. نتیجه‌ی ارزیابی و امتیازدهی داخلی
          <span className="font-bold"> محرمانه </span>
          است و در هیچ صفحه‌ای به متقاضی نمایش داده نمی‌شود. پس از ارسال، فقط یک کد پیگیری برای تأیید دریافت می‌بینید.
        </p>
      </div>

      <div className="mt-6">
        <JobApplicationForm />
      </div>
    </div>
  );
}
