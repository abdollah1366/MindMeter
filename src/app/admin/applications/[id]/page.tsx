import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/guards";
import { formatJalali } from "@/lib/jalali";
import ApplicationScoreForm from "@/components/ApplicationScoreForm";
import {
  APPLICATION_STATUS,
  BEHAVIORAL_ITEMS,
  CONDITION_ITEMS,
  DIMENSIONS,
  LIKERT_LABELS,
  PRIORITY,
  REVERSE_ITEMS,
  SITUATIONAL_ITEMS,
  SKILL_ITEMS,
  dimensionAnswerAverage,
  formatDuration,
  parseJsonNumbers,
  parseJsonObject,
  type ApplicationStatus,
  type DimensionKey,
  type DimensionScores,
  type PriorityKey,
} from "@/lib/applicant";

export const metadata: Metadata = { title: "بررسی درخواست همکاری" };

function fa(value: number | string) {
  return String(value).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

type Props = { params: Promise<{ id: string }> };

export default async function AdminApplicationDetail({ params }: Props) {
  await requireAdmin();
  const { id } = await params;

  const application = await db.jobApplication.findUnique({
    where: { id },
    include: { score: true, audioUpload: true },
  });
  if (!application) notFound();
  // رکوردهای سامانه‌ی جدید در صفحه‌ی اختصاصی خودشان بررسی می‌شوند
  if (application.source !== "LEGACY") {
    const { redirect } = await import("next/navigation");
    redirect(`/admin/careers/applications/${application.id}`);
  }

  const behavioral = parseJsonNumbers(application.behavioral);
  const skills = parseJsonNumbers(application.skills);
  const situational = parseJsonObject(application.situational);
  const conditions = parseJsonObject(application.conditions);
  const status: ApplicationStatus = Object.hasOwn(APPLICATION_STATUS, application.status) ? (application.status as ApplicationStatus) : "NEW";
  const priority = application.score ? (application.score.priority as PriorityKey) : null;
  const priorityInfo = priority ? (PRIORITY[priority] ?? PRIORITY.VERY_LOW) : null;

  const scores: DimensionScores | null = application.score
    ? {
        responsibility: application.score.responsibility,
        honesty: application.score.honesty,
        communication: application.score.communication,
        persistence: application.score.persistence,
        learning: application.score.learning,
        emotionalStability: application.score.emotionalStability,
        computerSkill: application.score.computerSkill,
      }
    : null;

  const hints = Object.fromEntries(
    DIMENSIONS.map((d) => [d.key, dimensionAnswerAverage(d, behavioral, skills)]),
  ) as Record<DimensionKey, number | null>;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin/applications" className="text-xs text-brand-700 hover:underline">
            ← بازگشت به فهرست درخواست‌ها
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold">{application.fullName}</h1>
          <p className="mt-1 text-xs text-slate-500">
            کد پیگیری <span dir="ltr">{application.reference}</span> · {formatJalali(application.createdAt)} ·{" "}
            <span className={`rounded-full px-2 py-0.5 ${APPLICATION_STATUS[status].style}`}>{APPLICATION_STATUS[status].label}</span>
          </p>
        </div>
        {application.score && priorityInfo ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-3 text-center">
            <p className="text-[11px] text-slate-500">امتیاز محرمانه</p>
            <p className="text-3xl font-extrabold text-brand-700">
              {fa(application.score.finalScore)}
              <span className="text-sm font-normal text-slate-400"> / ۱۰۰</span>
            </p>
            <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs ${priorityInfo.style}`}>{priorityInfo.label}</span>
          </div>
        ) : (
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500">هنوز امتیازدهی نشده</span>
        )}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "سن", value: fa(application.age) },
          { label: "تحصیلات", value: application.education || "—" },
          { label: "زبان", value: application.language ? `${application.language} · ${application.languageLevel}` : "—" },
          { label: "شماره تماس", value: fa(application.phone), ltr: true },
          { label: "ساعات در دسترس", value: application.availability },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{item.label}</p>
            <p className="mt-1 text-sm font-bold text-slate-700" dir={item.ltr ? "ltr" : undefined}>
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold">سابقه‌ی کاری</h2>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-600">{application.workHistory || "—"}</p>
      </section>

      {/* ───── بخش اول ───── */}
      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold">بخش اول: ویژگی‌های رفتاری</h2>
        <p className="mt-1 text-xs text-slate-500">گزینه‌ها: ۱ کاملاً مخالفم تا ۵ کاملاً موافقم. موارد «معکوس» در محاسبه‌ی کمک‌نمره برعکس می‌شوند.</p>
        <ol className="mt-3 grid gap-2 lg:grid-cols-2">
          {BEHAVIORAL_ITEMS.map((item) => {
            const value = behavioral[String(item.n)];
            const label = value ? LIKERT_LABELS.find((o) => o.value === value)?.label : null;
            return (
              <li key={item.n} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 p-3 text-sm">
                <span className="leading-6 text-slate-600">
                  <span className="font-bold text-brand-700">{fa(item.n)}.</span> {item.text}
                  {REVERSE_ITEMS.has(item.n) && <span className="ms-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-700">معکوس</span>}
                </span>
                <span className="shrink-0 rounded-lg bg-surface px-2 py-1 text-xs font-bold text-slate-700" title={label ?? ""}>
                  {value ? `${fa(value)} · ${label}` : "—"}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      {/* ───── بخش دوم ───── */}
      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold">بخش دوم: موقعیت‌های واقعی شغلی</h2>
        <div className="mt-3 space-y-4">
          {SITUATIONAL_ITEMS.map((item) => (
            <div key={item.n}>
              <p className="text-sm font-bold leading-6 text-slate-700">
                <span className="text-brand-700">{fa(item.n)}.</span> {item.text}
              </p>
              <p className="mt-1 whitespace-pre-wrap rounded-xl bg-surface p-3 text-sm leading-7 text-slate-600">{situational[String(item.n)] || "—"}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ───── بخش سوم ───── */}
      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold">بخش سوم: مهارت‌های عملی</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {SKILL_ITEMS.map((skill) => (
            <div key={skill.key} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-sm">
              <span className="text-slate-600">{skill.label}</span>
              <span className="font-bold text-slate-700">{skills[skill.key] ? `${fa(skills[skill.key])} / ۵` : "—"}</span>
            </div>
          ))}
        </div>

        <div className="mt-5">
          <p className="text-sm font-bold leading-6 text-slate-700">۳۰. پیام حرفه‌ای به کاربر علاقه‌مند</p>
          <p className="mt-1 whitespace-pre-wrap rounded-xl bg-surface p-3 text-sm leading-7 text-slate-600">{application.task30 || "—"}</p>
        </div>

        <div className="mt-5">
          <p className="text-sm font-bold leading-6 text-slate-700">۳۱. معرفی صوتی (۶۰ تا ۹۰ ثانیه)</p>
          {application.audioUploadId ? (
            <div className="mt-2 rounded-xl bg-surface p-3">
              <audio controls src={`/api/files/${application.audioUploadId}`} className="w-full">
                مرورگر شما پخش صدا را پشتیبانی نمی‌کند.
              </audio>
              <p className="mt-2 text-xs text-slate-500">
                مدت اعلام‌شده: {application.audioDuration ? formatDuration(application.audioDuration) : "—"}
                {application.audioUpload ? ` · ${application.audioUpload.name}` : ""} · دسترسی فقط برای ادمین
              </p>
            </div>
          ) : (
            <p className="mt-1 rounded-xl bg-slate-50 p-3 text-sm text-slate-500">فایل صوتی ارسال نشده است (اختیاری).</p>
          )}
        </div>

        <div className="mt-5">
          <p className="text-sm font-bold leading-6 text-slate-700">۳۲. روش مدیریت روزانه‌ی تماس‌ها، پیام‌ها و پیگیری‌ها</p>
          <p className="mt-1 whitespace-pre-wrap rounded-xl bg-surface p-3 text-sm leading-7 text-slate-600">{application.task32 || "—"}</p>
        </div>
      </section>

      {/* ───── بخش چهارم ───── */}
      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold">بخش چهارم: شرایط همکاری</h2>
        <div className="mt-3 space-y-3">
          {CONDITION_ITEMS.map((item) => (
            <div key={item.n}>
              <p className="text-sm font-bold leading-6 text-slate-700">
                <span className="text-brand-700">{fa(item.n)}.</span> {item.text}
              </p>
              <p className="mt-1 whitespace-pre-wrap rounded-xl bg-surface p-3 text-sm leading-7 text-slate-600">{conditions[String(item.n)] || "—"}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ───── کلید ارزیابی ───── */}
      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold">کلید ارزیابی سؤالات</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface text-slate-500">
              <tr>
                <th className="p-2 text-start">ویژگی</th>
                <th className="p-2 text-start">وزن</th>
                <th className="p-2 text-start">شماره سؤالات</th>
              </tr>
            </thead>
            <tbody>
              {DIMENSIONS.map((d) => (
                <tr key={d.key} className="border-t border-slate-100">
                  <td className="p-2 font-bold text-slate-700">{d.label}</td>
                  <td className="p-2 text-slate-600">{fa(d.weight)}٪</td>
                  <td className="p-2 text-slate-600">{d.questions.map((q) => fa(q)).join("، ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-800">
          سؤالات {Array.from(REVERSE_ITEMS).map((n) => fa(n)).join("، ")} نمره‌گذاری معکوس دارند. امتیاز نهایی از رابطه‌ی
          «مجموع (نمره‌ی هر ویژگی × وزن آن) ÷ ۵» به دست می‌آید و بین ۰ تا ۱۰۰ است.
        </p>
      </section>

      <div className="mt-4">
        <ApplicationScoreForm
          id={application.id}
          status={status}
          adminNote={application.adminNote ?? ""}
          scores={scores}
          hints={hints}
        />
      </div>
    </>
  );
}
