import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireAdminModule } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { APP_DETAIL_INCLUDE } from "@/lib/careers/admin-queries";
import type { CareerFormDefinition } from "@/lib/careers/types";
import { APPLICATION_STATUS_LABEL, normalizeApplicationStatus, positionStatusMeta, publicStatusFor } from "@/lib/careers/status";
import { APPLICATION_SOURCE_LABEL } from "@/lib/careers/admin";
import { ADMIN_CARD, fa, faDateTime, parseStoredJson } from "@/lib/careers/admin-ui";
import { getTrialDefaultDays } from "@/lib/careers/admin.server";
import CareerDetailAnswers from "@/components/admin/careers/CareerDetailAnswers";
import CareerDetailEvaluation from "@/components/admin/careers/CareerDetailEvaluation";
import CareerDetailProcess from "@/components/admin/careers/CareerDetailProcess";
import CareerDetailOps from "@/components/admin/careers/CareerDetailOps";

export const metadata: Metadata = { title: "جزئیات درخواست همکاری | مدیریت" };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function AdminCareerApplicationDetailPage({ params }: Props) {
  const admin = await requireAdminModule("careers");
  const { id } = await params;
  const app = await db.jobApplication.findUnique({ where: { id }, include: APP_DETAIL_INCLUDE });
  if (!app) notFound();
  // رکوردهای فرم قدیمی در صفحه‌ی مدیریت قدیمی (با امتیازدهی هفت‌ویژگی و ابزارهای خودش) نمایش داده می‌شوند.
  if (app.source === "LEGACY") redirect(`/admin/applications/${app.id}`);

  const [acceptingPositions, defaultTrialDays] = await Promise.all([
    db.careerPosition.findMany({
      where: { active: true, status: { in: ["RECRUITING", "LIMITED"] } },
      orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
      select: { id: true, title: true, slug: true },
    }),
    getTrialDefaultDays(),
  ]);

  await audit(admin.id, "career.application.view", {
    targetType: "JobApplication",
    targetId: app.id,
    meta: { source: app.source, status: normalizeApplicationStatus(app.status) },
  });

  const parsedDef = parseStoredJson<CareerFormDefinition | null>(app.formVersion?.definitionJson, null);
  const definition = parsedDef && Array.isArray(parsedDef.sections) ? parsedDef : null;
  const internalStatus = normalizeApplicationStatus(app.status);
  const pub = publicStatusFor(app.status);
  const aiFailed = app.careerAIAnalyses.filter((a) => a.status === "FAILED").length;
  const currentAssessment = app.careerAssessments.find((a) => a.isCurrent) ?? app.careerAssessments[0] ?? null;

  const nav = [
    { href: "#answers", label: "پروفایل و پاسخ‌ها" },
    { href: "#evaluation", label: "ارزیابی و تحلیل هوشمند" },
    { href: "#process", label: "وضعیت، یادداشت‌ها و بانک استعدادها" },
    { href: "#ops", label: "مصاحبه، ارزیابی عملی و دوره‌ی آزمایشی" },
  ];

  return (
    <div className="space-y-5">
      <header className={`${ADMIN_CARD} space-y-3`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link href="/admin/careers/applications" className="text-xs font-bold text-brand-700 hover:underline">
              → بازگشت به فهرست درخواست‌ها
            </Link>
            <h1 className="mt-2 text-2xl font-extrabold text-slate-900">{app.fullName}</h1>
            <p className="mt-1 text-xs leading-6 text-slate-500">
              موقعیت: <span className="font-bold text-slate-700">{app.position?.title ?? "—"}</span>
              {app.position && ` (${positionStatusMeta(app.position.status).label}${app.position.status === "INACTIVE" ? "" : ""})`}
              {app.formVersion && ` · فرم: ${app.formVersion.form.title} — نسخه‌ی ${fa(app.formVersion.version)}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="rounded-full bg-brand-50 px-3 py-1 font-bold text-brand-700">{APPLICATION_STATUS_LABEL[internalStatus]}</span>
            <span className="rounded-full bg-slate-100 px-3 py-1 font-bold text-slate-600">نمایش به متقاضی: {pub.label}</span>
            <span className="rounded-full bg-slate-100 px-3 py-1 font-bold text-slate-600">{APPLICATION_SOURCE_LABEL[app.source] ?? app.source}</span>
            {aiFailed > 0 && <span className="rounded-full bg-rose-50 px-3 py-1 font-bold text-rose-700">{fa(aiFailed)} تحلیل ناموفق</span>}
          </div>
        </div>

        <dl className="grid gap-2 text-[11px] sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl bg-surface p-3">
            <dt className="text-slate-500">کد پیگیری</dt>
            <dd dir="ltr" className="mt-0.5 text-start font-mono font-bold text-slate-800">{app.trackingCode ?? "—"}</dd>
          </div>
          <div className="rounded-xl bg-surface p-3">
            <dt className="text-slate-500">مرجع داخلی</dt>
            <dd dir="ltr" className="mt-0.5 text-start font-mono font-bold text-slate-800">{app.reference}</dd>
          </div>
          <div className="rounded-xl bg-surface p-3">
            <dt className="text-slate-500">موبایل / حساب کاربری</dt>
            <dd className="mt-0.5 font-bold text-slate-800">
              <span dir="ltr">{app.phone}</span>
              {app.user && <span className="ms-1 text-slate-500">· {app.user.username || app.user.id.slice(0, 8)}</span>}
              {app.user?.phoneVerifiedAt && <span className="ms-1 text-emerald-700">(تأییدشده)</span>}
            </dd>
          </div>
          <div className="rounded-xl bg-surface p-3">
            <dt className="text-slate-500">زمان ثبت / آخرین تغییر</dt>
            <dd className="mt-0.5 font-bold text-slate-800">
              {faDateTime(app.createdAt)}
              <span className="block text-[10px] font-normal text-slate-500">آخرین تغییر: {faDateTime(app.updatedAt)}</span>
            </dd>
          </div>
        </dl>

        <dl className="flex flex-wrap gap-2 text-[11px]">
          <div className="rounded-xl border border-slate-100 px-3 py-2">
            <dt className="inline text-slate-500">ارزیابی فعلی: </dt>
            <dd className="inline font-extrabold text-slate-800">
              {currentAssessment && currentAssessment.status !== "NOT_SCORED"
                ? `${currentAssessment.totalScore !== null ? fa(currentAssessment.totalScore.toFixed(2)) : "—"} از ۱۰۰ (${currentAssessment.status === "PARTIAL" ? "ناقص" : "کامل"}، نسخه‌ی ${fa(currentAssessment.revision)})`
                : "بدون ارزیابی"}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-100 px-3 py-2">
            <dt className="inline text-slate-500">تحلیل‌های هوشمند: </dt>
            <dd className="inline font-extrabold text-slate-800">{fa(app.careerAIAnalyses.length)} مورد</dd>
          </div>
          <div className="rounded-xl border border-slate-100 px-3 py-2">
            <dt className="inline text-slate-500">پیوست‌ها: </dt>
            <dd className="inline font-extrabold text-slate-800">{fa(app.careerAttachments.length)} · فایل صوتی: {app.audioUpload ? "دارد" : "ندارد"}</dd>
          </div>
        </dl>

        <nav aria-label="بخش‌های صفحه‌ی جزئیات" className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
          {nav.map((n) => (
            <a key={n.href} href={n.href} className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:border-brand-300 hover:text-brand-700">
              {n.label}
            </a>
          ))}
        </nav>
      </header>

      <section id="evaluation" className="scroll-mt-4">
        <CareerDetailEvaluation app={app} definition={definition} />
      </section>

      <section id="answers" className="scroll-mt-4">
        <CareerDetailAnswers app={app} definition={definition} />
      </section>

      <section id="process" className="scroll-mt-4">
        <CareerDetailProcess app={app} acceptingPositions={acceptingPositions} />
      </section>

      <section id="ops" className="scroll-mt-4">
        <CareerDetailOps app={app} defaultTrialDays={defaultTrialDays} />
      </section>
    </div>
  );
}
