import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { isPositionAccepting, positionStatusMeta } from "@/lib/careers/status";
import { loadPublishedVersion } from "@/lib/careers/forms.server";
import { toPublicFormDefinition } from "@/lib/careers/public";
import { parseAnswersJson } from "@/lib/careers/safety";
import { toPersianDigits } from "@/lib/scoring";
import CareerFormRenderer from "@/components/careers/CareerFormRenderer";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const position = await db.careerPosition.findUnique({ where: { slug }, select: { title: true, active: true } });
  return { title: position?.active ? `ثبت درخواست — ${position.title}` : "موقعیت پیدا نشد" };
}

function Shell({ title, children, backHref = "/careers" }: { title: string; children: React.ReactNode; backHref?: string }) {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={backHref} className="text-xs font-bold text-brand-700 hover:underline">
          → بازگشت
        </Link>
        <Link href="/careers/my" className="text-xs text-slate-500 hover:text-brand-700 hover:underline">
          پرتال درخواست‌های من
        </Link>
      </div>
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
        <h1 className="text-xl font-extrabold text-slate-900">{title}</h1>
        <div className="mt-3 space-y-3 text-sm leading-7 text-slate-600">{children}</div>
      </div>
    </div>
  );
}

export default async function CareerApplyPage({ params }: Props) {
  const { slug } = await params;
  const position = await db.careerPosition.findUnique({
    where: { slug },
    include: {
      category: { select: { title: true, slug: true, active: true } },
      form: { select: { id: true, key: true, title: true, active: true } },
    },
  });
  if (!position || !position.active || !position.category.active) notFound();

  const next = `/careers/apply/${encodeURIComponent(slug)}`;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!user.phone || !user.phoneVerifiedAt) redirect(`/careers/verify?next=${encodeURIComponent(next)}`);
  const profile = await db.careerProfile.findUnique({ where: { userId: user.id }, select: { completedAt: true } });
  if (!profile || !profile.completedAt) redirect(`/careers/profile?next=${encodeURIComponent(next)}`);

  const backHref = `/careers/positions/${position.slug}`;
  const meta = positionStatusMeta(position.status);
  const isBank = position.status === "TALENT_BANK";

  if (!isPositionAccepting(position)) {
    return (
      <Shell title={`موقعیت «${position.title}» در حال حاضر پذیرش درخواست ندارد`} backHref={backHref}>
        <p className="rounded-2xl border border-slate-200 bg-surface p-4">
          وضعیت این موقعیت: <span className="font-bold text-slate-800">{meta.label}</span> — {meta.description}
        </p>
        <p>می‌توانید موقعیت‌های فعال دیگر را ببینید. پروفایل همکاری شما ذخیره شده و برای درخواست‌های بعدی قابل استفاده است.</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href="/careers#positions" className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
            مشاهده‌ی موقعیت‌های فعال
          </Link>
          <Link href="/careers/track" className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:border-brand-300">
            پیگیری درخواست قبلی
          </Link>
        </div>
      </Shell>
    );
  }

  const [version, existing, draft] = await Promise.all([
    loadPublishedVersion(position.formId),
    db.jobApplication.findUnique({
      where: { activeSlot: `${user.id}:${position.id}` },
      select: { trackingCode: true, reference: true, status: true },
    }),
    db.careerDraft.findUnique({
      where: { scopeKey: `${user.id}:pos:${slug}` },
      select: { answersJson: true, currentStep: true },
    }),
  ]);

  if (existing) {
    const code = existing.trackingCode ?? existing.reference;
    return (
      <Shell title="شما برای این موقعیت یک درخواست فعال دارید" backHref={backHref}>
        <p>
          برای جلوگیری از ثبت تکراری، تا زمانی که درخواست فعال شما برای «{position.title}» در جریان است امکان ارسال درخواست جدید وجود ندارد. می‌توانید برای
          موقعیت‌های دیگر درخواست جداگانه ثبت کنید.
        </p>
        <p className="rounded-2xl border border-brand-100 bg-brand-50 p-4 text-brand-900">
          کد پیگیری درخواست فعال شما:{" "}
          <span dir="ltr" className="rounded-lg bg-white px-2 py-1 font-mono font-bold tracking-wider">
            {code}
          </span>
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href="/careers/my" className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
            مشاهده در پرتال همکاری
          </Link>
          <Link href="/careers#positions" className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:border-brand-300">
            سایر موقعیت‌ها
          </Link>
        </div>
      </Shell>
    );
  }

  if (!version || !position.form.active) {
    return (
      <Shell title="فرم این موقعیت هنوز آماده نیست" backHref={backHref}>
        <p>نسخه‌ی منتشرشده‌ای برای فرم «{position.form.title}» وجود ندارد. لطفاً کمی بعد دوباره تلاش کنید یا با پشتیبانی تماس بگیرید.</p>
        <Link href="/careers#positions" className="inline-block rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
          سایر موقعیت‌ها
        </Link>
      </Shell>
    );
  }

  const clientDefinition = toPublicFormDefinition(version.definition);
  const fallbackDraft = draft
    ? null
    : await db.careerDraft.findUnique({
        where: { scopeKey: `${user.id}:form:${position.form.key}` },
        select: { answersJson: true, currentStep: true },
      });
  const savedDraft = draft ?? fallbackDraft;
  const initialAnswers = parseAnswersJson(savedDraft?.answersJson ?? "{}");
  const initialStep = savedDraft?.currentStep ?? 0;
  const activeSections = clientDefinition.sections.filter((s) => s.questions.some((q) => q.active !== false)).length;
  const hasDraft = Boolean(savedDraft && Object.keys(initialAnswers).length > 0);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <nav aria-label="مسیر صفحه" className="text-xs text-slate-500">
        <Link href="/careers" className="hover:text-brand-700 hover:underline">
          فرصت‌های همکاری
        </Link>
        <span className="mx-1.5" aria-hidden="true">
          /
        </span>
        <Link href={backHref} className="hover:text-brand-700 hover:underline">
          {position.title}
        </Link>
        <span className="mx-1.5" aria-hidden="true">
          /
        </span>
        <span className="text-slate-700">ثبت درخواست</span>
      </nav>

      <header className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-2xl" aria-hidden="true">
              {position.icon || "💼"}
            </span>
            <div>
              <p className="text-xs text-slate-500">{position.category.title}</p>
              <h1 className="text-xl font-extrabold leading-8 text-slate-900">ثبت درخواست برای «{position.title}»</h1>
            </div>
          </div>
          <span className={`rounded-full border px-3 py-1 text-xs font-bold ${meta.style}`}>{meta.label}</span>
        </div>
        <p className="mt-3 text-xs leading-6 text-slate-500">
          شما با حساب {user.firstName ? `${user.firstName} ` : ""}و شماره‌ی تأییدشده وارد شده‌اید و پروفایل همکاری‌تان کامل است.{" "}
          <Link href="/careers/profile" className="font-bold text-brand-700 hover:underline">
            ویرایش پروفایل همکاری
          </Link>
        </p>
        {isBank && (
          <p className="mt-3 rounded-2xl border border-brand-100 bg-brand-50 p-3 text-xs leading-7 text-brand-900">
            این موقعیت جذب فعال ندارد و ثبت آن فقط برای «بانک استعدادها» است؛ در مرحله‌ی بازبینی باید رضایت جداگانه‌ی بانک استعدادها را تأیید کنید. این کار به‌معنای
            استخدام یا وعده‌ی فرصت نیست و هر زمان می‌توانید از بانک خارج شوید.
          </p>
        )}
        {hasDraft && (
          <p className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-6 text-emerald-900">
            پیش‌نویس قبلی شما بازیابی شد ({toPersianDigits(Object.keys(initialAnswers).length)} پاسخ ذخیره‌شده در {toPersianDigits(activeSections + 1)} مرحله).
            می‌توانید از همان‌جا ادامه دهید؛ پاسخ‌ها تا زمان ارسال موفق حفظ می‌شوند.
          </p>
        )}
        <p className="mt-3 text-[11px] leading-6 text-slate-400">
          این فرم ابزار غربالگری اولیه‌ی همکاری است، نه آزمون روان‌شناختی اعتبارسنجی‌شده. ارزیابی‌های داخلی محرمانه‌اند و نتیجه‌ی خودکار به‌تنهایی مبنای پذیرش یا رد
          نیست. ارسال درخواست هیچ تعهد استخدامی یا تضمین درآمدی ایجاد نمی‌کند.
        </p>
      </header>

      <CareerFormRenderer
        key={`${position.slug}:${version.id}`}
        positionSlug={position.slug}
        positionTitle={position.title}
        formKey={position.form.key}
        definition={clientDefinition}
        initialAnswers={initialAnswers}
        initialStep={initialStep}
        requiresTalentPoolConsent={isBank}
        backHref={backHref}
      />
    </div>
  );
}
