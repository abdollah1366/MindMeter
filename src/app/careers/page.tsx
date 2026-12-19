import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { isPositionAccepting, parseStringList, POSITION_STATUS_META, isPositionStatus } from "@/lib/careers/status";
import PositionCard from "@/components/careers/PositionCard";
import { toPersianDigits } from "@/lib/scoring";

export const metadata: Metadata = {
  title: "فرصت‌های همکاری و مسیرهای شغلی",
  description:
    "موقعیت‌های همکاری مایندمتر در پشتیبانی، تخصص بالینی، آموزش، پژوهش، فناوری، فروش، محتوا و کارآموزی. موقعیت‌ها را ببینید، پروفایل همکاری بسازید و درخواست خود را با کد پیگیری ثبت کنید.",
};

const SPECIAL_ROUTES: { href: string; title: string; desc: string; icon: string }[] = [
  { href: "/careers/support", title: "پشتیبانی و پذیرش", desc: "فرم ۳۸ سؤالی غربالگری اولیه‌ی همکاری (نسخه‌ی قدیمی حفظ‌شده)", icon: "🎧" },
  { href: "/careers/specialists", title: "متخصصان بالینی", desc: "روان‌شناسان، مشاوران و درمانگران", icon: "🩺" },
  { href: "/careers/instructors", title: "مدرسان و آموزش", desc: "طراحی و اجرای دوره و کارگاه", icon: "🎓" },
  { href: "/careers/researchers", title: "پژوهش و تحلیل", desc: "پژوهش، روان‌سنجی و تحلیل داده", icon: "🔬" },
  { href: "/careers/developers", title: "فناوری و نرم‌افزار", desc: "توسعه‌ی محصول، داده و تجربه‌ی کاربری", icon: "💻" },
  { href: "/careers/sales", title: "فروش و بازاریابی", desc: "توسعه‌ی بازار و ارتباط با مشتریان", icon: "📣" },
  { href: "/careers/representatives", title: "نمایندگان استانی", desc: "توسعه‌ی همکاری‌های محلی در استان‌ها", icon: "🗺️" },
  { href: "/careers/content", title: "محتوا و رسانه", desc: "تولید محتوای آموزشی و رسانه‌ای", icon: "🎬" },
  { href: "/careers/internship", title: "کارآموزی و دانشجویی", desc: "یادگیری همراه تیم در مسیر واقعی", icon: "🌱" },
  { href: "/careers/innovation", title: "نوآوری و مالکیت محصول", desc: "ارسال پیشنهاد و توسعه‌ی محصول جدید", icon: "🚀" },
];

const STEPS: { title: string; desc: string }[] = [
  { title: "انتخاب موقعیت", desc: "در صفحه‌ی /careers موقعیت مناسب را از میان دسته‌بندی‌ها انتخاب کنید و جزئیات آن را ببینید." },
  { title: "ورود یا ثبت‌نام", desc: "برای ثبت درخواست باید وارد حساب شوید. پس از ورود به همان موقعیت بازمی‌گردید." },
  { title: "تأیید شماره موبایل", desc: "شماره‌ی خود را یک بار با کد پیامکی تأیید می‌کنید تا کد پیگیری و اطلاع‌رسانی‌ها برای شما ارسال شود." },
  { title: "تکمیل پروفایل همکاری", desc: "تحصیلات، تجربه، مهارت‌ها و زمان در دسترس بودن را یک بار ثبت می‌کنید؛ در درخواست‌های بعدی قابل ویرایش است." },
  { title: "تکمیل فرم تخصصی", desc: "فرم همان موقعیت را کامل می‌کنید. پاسخ‌ها به‌صورت خودکار ذخیره می‌شوند و می‌توانید بعداً ادامه دهید." },
  { title: "بازبینی و ارسال", desc: "پس از تأیید رضایت‌نامه‌ها، درخواست را ارسال می‌کنید و کد پیگیری دریافت می‌کنید. وضعیت را در پرتال همکاری می‌بینید." },
];

const MODELS: { title: string; desc: string }[] = [
  { title: "تمام‌وقت یا پاره‌وقت", desc: "بر اساس نیاز موقعیت و هماهنگی ساعات کاری؛ مدل و ساعات در گفت‌وگو و قرارداد مکتوب نهایی می‌شود." },
  { title: "پروژه‌ای و قراردادی", desc: "برای وظایف مشخص با خروجی و زمان‌بندی روشن؛ مبلغ و شرایط پس از بررسی و توافق تعیین می‌شود." },
  { title: "ساعتی یا پاره‌وقت آموزشی", desc: "مناسب مدرسان و نقش‌های پشتیبانی؛ محاسبه‌ی پرداخت بر اساس توافق مکتوب و قواعد مالی انجام می‌شود." },
  { title: "پورسانت و ارجاع", desc: "برخی نقش‌های فروش و نمایندگان استانی ممکن است مدل پورسانتی داشته باشند؛ هیچ پرداخت خودکاری بدون تحقق شرایط قرارداد و تأیید مالی انجام نمی‌شود." },
  { title: "پژوهشی و آموزشی", desc: "همکاری در طراحی پژوهش، تحلیل داده و تولید محتوای علمی با شرایط و حقوق داده‌ها و انتشار مشخص." },
  { title: "کارآموزی", desc: "دوره‌ی یادگیری با راهنمایی همکاران و وظایف مشخص؛ جزئیات دستمزد یا کمکی‌هزینه پیش از شروع توافق می‌شود." },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "آیا ثبت درخواست به معنی استخدام یا درآمد تضمین‌شده است؟",
    a: "خیر. ثبت درخواست فقط شروع بررسی است و هیچ تعهد استخدامی، قراردادی یا تضمین درآمدی ایجاد نمی‌کند. هر همکاری پس از بررسی، مصاحبه/ارزیابی و توافق مکتوب آغاز می‌شود.",
  },
  {
    q: "فرم‌های همکاری چه نوع ابزاری هستند؟",
    a: "فرم‌ها ابزار غربالگری اولیه‌ی همکاری‌اند، نه آزمون روان‌شناختی اعتبارسنجی‌شده. پاسخ‌های بسته با موتور قاعده‌محور و پاسخ‌های تشریحی با کمک تحلیل هوشمند و بازبینی انسانی بررسی می‌شوند و نتیجه‌ی خودکار مبنای رد یا پذیرش قطعی نیست.",
  },
  {
    q: "چه اطلاعاتی جمع‌آوری می‌شود و آیا می‌توانم پاسخ‌هایم را ببینم یا اصلاح کنم؟",
    a: "فقط اطلاعات مرتبط با همکاری (تحصیلات، تجربه، مهارت‌ها، دسترس‌پذیری و پاسخ‌های فرم) جمع‌آوری می‌شود. سن، جنسیت، وضعیت تأهل و محل سکونت دقیق در امتیازدهی خودکار استفاده نمی‌شود. می‌توانید از پرتال همکاری درخواست اصلاح یا حذف اطلاعات دهید.",
  },
  {
    q: "اگر فرم را نیمه‌کاره رها کنم چه می‌شود؟",
    a: "پاسخ‌ها به‌صورت خودکار به‌عنوان پیش‌نویس برای حساب شما ذخیره می‌شود. با ورود به همان موقعیت یا فرم می‌توانید از همان مرحله ادامه دهید. پیش‌نویس‌ها فقط برای خود شما قابل مشاهده‌اند.",
  },
  {
    q: "آیا می‌توانم برای چند موقعیت درخواست بدهم؟",
    a: "بله؛ برای هر موقعیت یک درخواست فعال می‌توانید داشته باشید. برای جلوگیری از ارسال تکراری، تا زمانی که درخواست فعال همان موقعیت در جریان است امکان ثبت درخواست جدید برای همان موقعیت وجود ندارد.",
  },
  {
    q: "فایل صوتی معرفی اختیاری است؟",
    a: "بله. در فرم پشتیبانی می‌توانید یک فایل صوتی ۶۰ تا ۹۰ ثانیه‌ای بارگذاری کنید، اما این کار کاملاً اختیاری است؛ ارسال نکردن صوت هیچ جریمه یا امتیاز منفی ندارد و صوت در امتیاز اصلی اثری ندارد.",
  },
  {
    q: "بانک استعدادها چیست؟",
    a: "اگر موقعیتی در حال حاضر جذب فعال ندارد، می‌توانید با رضایت جداگانه اطلاعات خود را برای فرصت‌های آینده در بانک استعدادها بگذارید. می‌توانید هر زمان از پرتال همکاری از بانک خارج شوید یا حذف اطلاعات را درخواست کنید.",
  },
  {
    q: "وضعیت درخواستم را از کجا پیگیری کنم؟",
    a: "با «کد پیگیری» در صفحه‌ی پیگیری با کد، یا با ورود به پرتال همکاری می‌توانید وضعیت ساده‌شده‌ی درخواست‌ها، پیام‌های مدیر، دعوت به مصاحبه و درخواست مدارک را ببینید. امتیازها و یادداشت‌های داخلی هرگز در پرتال نمایش داده نمی‌شود.",
  },
];

export default async function CareersPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category = "" } = await searchParams;
  const [categories, positions, user] = await Promise.all([
    db.careerCategory.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
      include: {
        positions: { where: { active: true }, select: { slug: true, status: true, title: true } },
      },
    }),
    db.careerPosition.findMany({
      where: { active: true, category: { active: true } },
      orderBy: [{ featured: "desc" }, { sortOrder: "asc" }],
      include: { category: { select: { title: true, slug: true } } },
    }),
    getCurrentUser(),
  ]);

  const selectedCategory = categories.some((c) => c.slug === category) ? category : "";
  const acceptingStatuses = (Object.keys(POSITION_STATUS_META) as (keyof typeof POSITION_STATUS_META)[]).filter(
    (s) => isPositionStatus(s) && POSITION_STATUS_META[s].accepting,
  );
  const openPositions = positions.filter((p) => isPositionAccepting(p) && (!selectedCategory || p.category?.slug === selectedCategory));
  const filteredPositions = selectedCategory ? positions.filter((p) => p.category?.slug === selectedCategory) : positions;
  const acceptingCount = positions.filter((p) => isPositionAccepting(p)).length;
  const selectedTitle = categories.find((c) => c.slug === selectedCategory)?.title ?? "";

  return (
    <div className="space-y-10 pb-6">
      {/* معرفی */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-bl from-brand-700 via-brand-600 to-calm-700 p-6 text-white sm:p-10">
        <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-white/10" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-24 -right-10 h-64 w-64 rounded-full bg-white/10" aria-hidden="true" />
        <div className="relative max-w-3xl">
          <p className="text-xs font-bold text-white/80">مایندمتر · فرصت‌های همکاری</p>
          <h1 className="mt-2 text-2xl font-extrabold leading-tight sm:text-4xl">در مایندمتر، در مسیر ساختن ابزارهای دقیق سلامت روان همکاری کنید</h1>
          <p className="mt-4 text-sm leading-8 text-white/90 sm:text-base">
            مایندمتر ابزارهای ارزیابی، آموزش و همراهی روان‌شناختی می‌سازد. اگر به کار با مردم، دقت، یادگیری مستمر و ساختن تجربه‌ای
            قابل‌اعتماد علاقه دارید، موقعیت مناسب خود را ببینید، پروفایل همکاری‌تان را کامل کنید و درخواست‌تان را با کد پیگیری ثبت کنید.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <a href="#positions" className="rounded-xl bg-white px-4 py-2.5 text-sm font-extrabold text-brand-800 transition hover:bg-brand-50">
              مشاهده‌ی {toPersianDigits(acceptingCount)} موقعیت با پذیرش فعال
            </a>
            <Link href="/careers/profile" className="rounded-xl border border-white/40 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/10">
              تکمیل پروفایل همکاری
            </Link>
            <Link href="/careers/track" className="rounded-xl border border-white/40 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/10">
              پیگیری با کد
            </Link>
          </div>
          <p className="mt-5 rounded-2xl bg-white/10 p-3 text-xs leading-6 text-white/90">
            ثبت درخواست هیچ تعهد استخدامی یا تضمین درآمدی ایجاد نمی‌کند. همه‌ی همکاری‌ها پس از بررسی، مصاحبه/ارزیابی و توافق مکتوب آغاز می‌شوند.
            اطلاعات شما محرمانه است و امتیاز یا تحلیل داخلی در پرتال متقاضی نمایش داده نمی‌شود.
          </p>
          {user && (
            <p className="mt-3 text-xs text-white/90">
              وارد شده‌اید —{" "}
              <Link href="/careers/my" className="font-extrabold underline">
                پرتال درخواست‌های من
              </Link>{" "}
              ·{" "}
              <Link href="/careers/profile" className="font-extrabold underline">
                ویرایش پروفایل همکاری
              </Link>
            </p>
          )}
        </div>
      </header>

      {/* مزایا و اصول همکاری */}
      <section aria-labelledby="benefits-title">
        <h2 id="benefits-title" className="text-xl font-extrabold text-slate-900">
          تجربه‌ی همکاری در مایندمتر
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: "🎯", title: "کار معنادار و دقیق", desc: "محصولاتی که به مردم برای شناخت بهتر خودشان کمک می‌کند و دقت علمی و انسانی در آن اهمیت دارد." },
            { icon: "📚", title: "یادگیری و رشد", desc: "دوره‌ی آزمایشی و همراهی همکاران برای یادگیری ابزارها، فرایندها و مهارت‌های نقش." },
            { icon: "🕊️", title: "احترام و شفافیت", desc: "فرایند بررسی روشن، اطلاع‌رسانی وضعیت از طریق پرتال و پیامک، و احترام به وقت و حریم خصوصی شما." },
            { icon: "🏠", title: "انعطاف و دورکاری", desc: "امکان دورکاری در بخشی از نقش‌ها با هماهنگی قبلی؛ شرایط هر موقعیت را در جزئیات آن ببینید." },
          ].map((b) => (
            <div key={b.title} className="rounded-2xl border border-slate-200 bg-white p-4">
              <span className="text-2xl" aria-hidden="true">
                {b.icon}
              </span>
              <h3 className="mt-2 text-sm font-extrabold text-slate-800">{b.title}</h3>
              <p className="mt-1 text-xs leading-6 text-slate-500">{b.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* موقعیت‌ها */}
      <section id="positions" aria-labelledby="positions-title" className="scroll-mt-20">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="positions-title" className="text-xl font-extrabold text-slate-900">
              موقعیت‌های همکاری
            </h2>
            <p className="mt-1 text-sm leading-7 text-slate-500">
              {selectedCategory
                ? `موقعیت‌های دسته‌ی «${selectedTitle}» — ${toPersianDigits(openPositions.length)} موقعیت با پذیرش فعال`
                : `موقعیت‌های دارای پذیرش درخواست (${toPersianDigits(openPositions.length)} موقعیت). موقعیت‌های «به‌زودی» و «تکمیل ظرفیت» در فهرست زیر آمده‌اند اما دکمه‌ی ثبت ندارند.`}
            </p>
          </div>
          {selectedCategory && (
            <Link href="/careers#positions" className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:border-brand-300 hover:text-brand-700">
              نمایش همه‌ی دسته‌ها
            </Link>
          )}
        </div>

        {openPositions.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-sm font-bold text-slate-700">در این دسته در حال حاضر موقعیتی برای پذیرش درخواست فعال نیست.</p>
            <p className="mt-2 text-xs leading-6 text-slate-500">
              می‌توانید سایر موقعیت‌ها را ببینید یا در صورت تمایل، با رضایت جداگانه اطلاعات‌تان را در بانک استعدادها ثبت کنید.
            </p>
            <Link href="/careers#positions" className="mt-4 inline-block rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700">
              مشاهده‌ی موقعیت‌های فعال
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {openPositions.map((p) => (
              <PositionCard key={p.slug} p={p} />
            ))}
          </div>
        )}

        {filteredPositions.some((p) => !isPositionAccepting(p)) && (
          <div className="mt-6">
            <h3 className="text-sm font-extrabold text-slate-700">موقعیت‌های بدون پذیرش درخواست در حال حاضر</h3>
            <p className="mt-1 text-xs leading-6 text-slate-500">
              این موقعیت‌ها به‌زودی باز می‌شوند یا ظرفیتشان تکمیل شده است؛ در صورت ثبت در بانک استعدادها، درباره‌ی فرصت‌های آینده با شما ارتباط می‌گیریم.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredPositions
                .filter((p) => !isPositionAccepting(p))
                .map((p) => (
                  <PositionCard key={p.slug} p={p} />
                ))}
            </div>
          </div>
        )}
        <p className="mt-3 text-[11px] leading-6 text-slate-400">
          وضعیت‌های ممکن هر موقعیت: {acceptingStatuses.map((s) => POSITION_STATUS_META[s].label).join("، ")}، به‌زودی، تکمیل ظرفیت و غیرفعال. فعال بودن یک دسته‌بندی به‌معنای فعال بودن جذب در آن دسته نیست.
        </p>
      </section>

      {/* مسیرهای تخصصی */}
      <section aria-labelledby="routes-title">
        <h2 id="routes-title" className="text-xl font-extrabold text-slate-900">
          مسیرهای تخصصی و فرم‌های همکاری
        </h2>
        <p className="mt-1 text-sm leading-7 text-slate-500">
          هر مسیر فرم اختصاصی خود را دارد. با ورود به هر صفحه، توضیح فرم و موقعیت‌های مرتبط را می‌بینید و می‌توانید درخواست را شروع کنید.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SPECIAL_ROUTES.map((r) => (
            <Link
              key={r.href}
              href={r.href}
              className="group flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-brand-300 hover:bg-brand-50/40"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-lg" aria-hidden="true">
                {r.icon}
              </span>
              <span>
                <span className="block text-sm font-extrabold text-slate-800 group-hover:text-brand-800">{r.title}</span>
                <span className="mt-0.5 block text-xs leading-6 text-slate-500">{r.desc}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* دسته‌بندی‌ها */}
      <section id="categories" aria-labelledby="categories-title" className="scroll-mt-20">
        <h2 id="categories-title" className="text-xl font-extrabold text-slate-900">
          {toPersianDigits(categories.length)} دسته‌بندی همکاری
        </h2>
        <p className="mt-1 text-sm leading-7 text-slate-500">
          دسته‌بندی‌ها و موقعیت‌های هرکدام توسط تیم مدیریت به‌روز می‌شوند. برای دیدن موقعیت‌های هر دسته روی آن بزنید.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((c) => {
            const open = c.positions.filter((p) => isPositionAccepting({ status: p.status, active: true })).length;
            const active = selectedCategory === c.slug;
            return (
              <Link
                key={c.slug}
                href={`/careers?category=${encodeURIComponent(c.slug)}#positions`}
                className={`rounded-2xl border p-4 transition ${
                  active ? "border-brand-500 bg-brand-50" : "border-slate-200 bg-white hover:border-brand-300 hover:bg-brand-50/30"
                }`}
              >
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-xl" aria-hidden="true">
                    {c.icon}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold leading-6 text-slate-800">{c.title}</h3>
                    <p className="mt-1 text-xs leading-6 text-slate-500">{c.description}</p>
                    <p className="mt-2 text-[11px] font-bold text-brand-700">
                      {c.positions.length === 0
                        ? "هنوز موقعیتی ثبت نشده است"
                        : open > 0
                          ? `${toPersianDigits(open)} موقعیت با پذیرش درخواست`
                          : "در حال حاضر پذیرش فعال ندارد"}
                      {c.positions.length > 0 && ` · ${toPersianDigits(c.positions.length)} موقعیت`}
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] leading-6 text-slate-400">فعال بودن دسته‌بندی فقط یعنی این دسته در سایت نمایش داده می‌شود؛ جذب فعال بودن هر نقش را وضعیت همان موقعیت مشخص می‌کند.</p>
      </section>

      {/* مراحل */}
      <section id="steps" aria-labelledby="steps-title" className="scroll-mt-20">
        <h2 id="steps-title" className="text-xl font-extrabold text-slate-900">
          مسیر ثبت درخواست در ۶ گام
        </h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-2xl border border-slate-200 bg-white p-4">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-brand-50 text-sm font-extrabold text-brand-700">{toPersianDigits(i + 1)}</span>
              <h3 className="mt-2 text-sm font-extrabold text-slate-800">{s.title}</h3>
              <p className="mt-1 text-xs leading-6 text-slate-500">{s.desc}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* مدل‌های همکاری */}
      <section id="models" aria-labelledby="models-title" className="scroll-mt-20">
        <h2 id="models-title" className="text-xl font-extrabold text-slate-900">
          مدل‌های همکاری و پرداخت
        </h2>
        <p className="mt-1 text-sm leading-7 text-slate-500">
          نوع همکاری، مدل پرداخت و شرایط هر موقعیت در صفحه‌ی آن ذکر می‌شود. مبلغ، سهم و زمان‌بندی پرداخت پس از بررسی درخواست، مصاحبه و توافق مکتوب نهایی می‌شود.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MODELS.map((m) => (
            <div key={m.title} className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-extrabold text-slate-800">{m.title}</h3>
              <p className="mt-1 text-xs leading-6 text-slate-500">{m.desc}</p>
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-7 text-amber-900">
          <p className="font-extrabold">شفافیت درباره‌ی پرداخت و استخدام</p>
          <p className="mt-1">
            ارسال درخواست یا دعوت به مصاحبه/دوره‌ی آزمایشی به‌تنهایی هیچ تعهد مالی یا استخدامی ایجاد نمی‌کند. دوره‌ی آزمایشی پیش‌فرض هفت‌روزه است و شرایط آن
            (شامل مدت، وظایف، سرپرست و جبران مالی) پیش از شروع به‌صورت مکتوب توافق می‌شود. در مدل‌های پورسانتی/ارجاع، پرداخت فقط پس از تحقق شرایط قرارداد و تأیید مالی انجام می‌شود.
          </p>
        </div>
      </section>

      {/* بانک استعدادها و نوآوری */}
      <section aria-labelledby="pool-title" className="grid gap-4 lg:grid-cols-2">
        <div id="talent-pool" className="rounded-3xl border border-brand-100 bg-brand-50/60 p-5 sm:p-6">
          <h2 id="pool-title" className="text-lg font-extrabold text-slate-900">
            بانک استعدادها
          </h2>
          <p className="mt-2 text-sm leading-7 text-slate-600">
            اگر موقعیتی در حال حاضر جذب فعال ندارد یا می‌خواهید برای فرصت‌های آینده در دسترس باشید، می‌توانید با رضایت جداگانه‌ی خود اطلاعات‌تان را در بانک
            استعدادها ثبت کنید. این رضایت جدا از رضایت بررسی درخواست است و می‌توانید هر زمان آن را لغو کنید.
          </p>
          <ul className="mt-3 space-y-1.5 text-xs leading-6 text-slate-600">
            <li>• ثبت در بانک استعدادها به‌معنی استخدام یا وعده‌ی فرصت نیست.</li>
            <li>• تیم ما فقط برای موقعیت‌های مرتبط و با رضایت شما ارتباط می‌گیرد.</li>
            <li>• می‌توانید از پرتال همکاری، خود را از فهرست فعال بانک خارج کنید و حذف اطلاعات را درخواست دهید.</li>
            <li>• اطلاعات بانک استعدادها برای مدت محدود و طبق سیاست نگهداری بازبینی می‌شود.</li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/careers/my" className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700">
              مدیریت رضایت در پرتال من
            </Link>
            <Link href="/careers/support" className="rounded-xl border border-brand-200 bg-white px-4 py-2 text-sm font-bold text-brand-800 hover:bg-brand-50">
              مسیر پشتیبانی و پذیرش
            </Link>
          </div>
        </div>
        <div id="innovation" className="scroll-mt-20 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-lg font-extrabold text-slate-900">ارسال پیشنهاد نوآوری و محصول</h2>
          <p className="mt-2 text-sm leading-7 text-slate-600">
            ایده، محصول یا راه‌حل جدیدی برای نیازهای واقعی کاربران دارید؟ صفحه‌ی «نوآوری و مالکیت محصول» فرم مخصوص پذیرش پیشنهاد را توضیح می‌دهد. پیشنهاد شما
            محرمانه بررسی می‌شود و گفت‌وگو درباره‌ی مالکیت، همکاری و سهم احتمالی فقط پس از ارزیابی و با توافق مکتوب انجام می‌شود.
          </p>
          <p className="mt-2 text-xs leading-6 text-slate-500">
            ارسال پیشنهاد به‌تنهایی هیچ حق انحصاری یا تعهد مالی برای هیچ‌کدام از طرفین ایجاد نمی‌کند. لطفاً پیش از ارسال، اطلاعات محرمانه‌ی اشخاص ثالث را در
            فرم قرار ندهید.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/careers/innovation" className="rounded-xl bg-calm-700 px-4 py-2 text-sm font-bold text-white hover:bg-calm-800">
              ورود به مسیر نوآوری
            </Link>
            {user && (
              <Link href="/careers/profile" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:border-brand-300">
                تکمیل پروفایل همکاری
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* پرسش‌های متداول */}
      <section aria-labelledby="faq-title">
        <h2 id="faq-title" className="text-xl font-extrabold text-slate-900">
          پرسش‌های متداول
        </h2>
        <div className="mt-4 space-y-2">
          {FAQ.map((f) => (
            <details key={f.q} className="group rounded-2xl border border-slate-200 bg-white p-4 open:bg-surface">
              <summary className="cursor-pointer list-none text-sm font-extrabold leading-7 text-slate-800 marker:hidden">
                <span className="me-1 text-brand-600 group-open:hidden" aria-hidden="true">
                  +
                </span>
                {f.q}
              </summary>
              <p className="mt-2 text-sm leading-7 text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* پیگیری درخواست موجود */}
      <section aria-labelledby="track-title" className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <h2 id="track-title" className="text-lg font-extrabold text-slate-900">
              قبلاً درخواست داده‌اید؟
            </h2>
            <p className="mt-2 text-sm leading-7 text-slate-600">
              با کد پیگیری، وضعیت ساده‌شده‌ی درخواست را ببینید یا وارد پرتال همکاری شوید تا درخواست‌ها، پیش‌نویس‌ها، دعوت‌ها و پیام‌های مدیریت را ببینید و در
              صورت نیاز انصراف دهید یا درخواست اصلاح/حذف اطلاعات ثبت کنید.
            </p>
            <p className="mt-1 text-xs leading-6 text-slate-400">
              رکوردهای قدیمی فرم همکاری پشتیبانی نیز همچنان بررسی می‌شوند و در پرتال و پیگیری قابل مشاهده‌اند.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/careers/track" className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
              پیگیری با کد پیگیری
            </Link>
            <Link href="/careers/my" className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:border-brand-300 hover:text-brand-700">
              پرتال درخواست‌های من
            </Link>
          </div>
        </div>
      </section>

      <p className="text-center text-[11px] leading-6 text-slate-400">
        مایندمتر — همکاری برای ساختن ابزارهای دقیق سلامت روان. این صفحه و موقعیت‌های آن توسط تیم مدیریت به‌روز می‌شوند.
      </p>
    </div>
  );
}
