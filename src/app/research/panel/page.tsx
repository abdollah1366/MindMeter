import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatTehran } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";
import { getAccessibleStudies, requireResearchUser, requireStudyViewer } from "@/lib/research-access";
import {
  RESEARCH_MEMBER_ROLE,
  RESEARCH_QUALITY_LABEL,
  RESEARCH_RUN_STATUS_LABEL,
  RESEARCH_SESSION_LABEL,
  RESEARCH_SESSION_STATUS_LABEL,
  RESEARCH_TASK_LABEL,
  researchTaskShort,
} from "@/lib/research-types";
import { markResearchRunIncomplete, recomputeResearchRunAction, selectResearchRun, createResearchStudy } from "@/server/research";

export const metadata: Metadata = { title: "پنل پژوهش", robots: { index: false, follow: false } };

function fmtScore(value: number | null) {
  if (value == null) return "—";
  return toPersianDigits(Math.round(value * 100) / 100);
}

function directionLabel(taskKey: string) {
  return taskKey === "vs" || taskKey === "sst" ? "کمتر بهتر" : "بالاتر بهتر";
}

export default async function ResearchPanelPage({
  searchParams,
}: {
  searchParams: Promise<{ studyId?: string; session?: string; task?: string; validity?: string; error?: string; ok?: string }>;
}) {
  const user = await requireResearchUser();
  const params = await searchParams;
  const studies = await getAccessibleStudies(user);
  const canCreate = user.role === "ADMIN" || Boolean(
    await db.researchMember.findFirst({ where: { userId: user.id, role: "PI" }, select: { id: true } }),
  );
  if (!studies.length) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-extrabold">پنل پژوهش</h1>
        {params.error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{params.error}</p>}
        {params.ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{params.ok}</p>}
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          هنوز به هیچ مطالعه‌ای دسترسی ندارید. مدیر پژوهش باید حساب شما را به مطالعه اضافه کند.
        </p>
        {canCreate && <NewStudyForm />}
      </div>
    );
  }

  const studyId = params.studyId && studies.some((study) => study.id === params.studyId) ? params.studyId : studies[0].id;
  const access = await requireStudyViewer(studyId);
  const sessionFilter = ["PRE", "POST", "FOLLOW_UP", "CUSTOM"].includes(params.session ?? "") ? params.session : "";
  const taskFilter = ["cpt", "vs", "sst"].includes(params.task ?? "") ? params.task : "";
  const validityFilter = ["PENDING", "OK", "FLAGGED", "INVALID"].includes(params.validity ?? "") ? params.validity : "";

  const runs = await db.researchRun.findMany({
    where: {
      studyId,
      ...(sessionFilter ? { session: { label: sessionFilter } } : {}),
      ...(taskFilter ? { taskKey: taskFilter } : {}),
      ...(validityFilter ? { qualityStatus: validityFilter } : {}),
    },
    include: {
      participant: { select: { researchCode: true } },
      session: { select: { label: true, sequence: true, status: true, interventionGapDays: true } },
      protocolVersion: { select: { version: true } },
    },
    orderBy: [{ startedAt: "desc" }],
    take: 400,
  });

  const selectedRuns = await db.researchRun.findMany({
    where: {
      studyId,
      selectedForAnalysis: true,
      status: "COMPLETED",
      session: { label: { in: ["PRE", "POST"] } },
    },
    include: {
      participant: { select: { researchCode: true } },
      session: { select: { label: true, sequence: true } },
    },
    orderBy: [{ startedAt: "asc" }],
  });
  const comparison = new Map<string, { code: string; taskKey: string; pre?: (typeof selectedRuns)[number]; post?: (typeof selectedRuns)[number] }>();
  for (const run of selectedRuns) {
    const key = `${run.participant.researchCode}|${run.taskKey}`;
    const entry = comparison.get(key) ?? { code: run.participant.researchCode, taskKey: run.taskKey };
    if (run.session?.label === "PRE" && !entry.pre) entry.pre = run;
    if (run.session?.label === "POST" && !entry.post) entry.post = run;
    comparison.set(key, entry);
  }

  const counts = {
    total: runs.length,
    complete: runs.filter((run) => run.status === "COMPLETED").length,
    running: runs.filter((run) => run.status === "RUNNING").length,
    incomplete: runs.filter((run) => run.status === "INCOMPLETE").length,
    invalid: runs.filter((run) => run.qualityStatus === "INVALID").length,
    flagged: runs.filter((run) => run.qualityStatus === "FLAGGED").length,
    selected: runs.filter((run) => run.selectedForAnalysis).length,
  };
  const exportQuery = new URLSearchParams({ studyId });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-gradient-to-l from-brand-50 to-calm-50 p-5">
        <div>
          <p className="text-xs text-slate-500">پژوهش</p>
          <h1 className="text-2xl font-extrabold">پنل محقق</h1>
          <p className="mt-1 text-sm text-slate-600">
            مطالعه‌ی <span className="font-bold">{access.study.title}</span> — کد {access.study.code}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            نقش شما: {access.isAdmin ? "مدیر سایت" : RESEARCH_MEMBER_ROLE[access.member?.role ?? ""] ?? access.member?.role}
            {access.canViewGroup ? " — مجاز به مشاهده‌ی گروه" : " — گروه پنهان است"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {access.canManage && (
            <Link href={`/research/panel/studies/${studyId}`} className="rounded-xl bg-brand-600 px-4 py-2 font-bold text-white hover:bg-brand-700">
              مدیریت مطالعه
            </Link>
          )}
          <a href={`/api/research/export?${new URLSearchParams({ ...Object.fromEntries(exportQuery), kind: "summary" })}`} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-700 hover:bg-slate-50">
            CSV خلاصه
          </a>
          <a href={`/api/research/export?${new URLSearchParams({ ...Object.fromEntries(exportQuery), kind: "raw" })}`} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-700 hover:bg-slate-50">
            CSV داده خام
          </a>
          <a href={`/api/research/export?${new URLSearchParams({ ...Object.fromEntries(exportQuery), kind: "comparison" })}`} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-700 hover:bg-slate-50">
            CSV مقایسه
          </a>
          <a href="/api/research/export?kind=dictionary" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-700 hover:bg-slate-50">
            واژه‌نامه
          </a>
        </div>
      </div>

      {params.error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{params.error}</p>}
      {params.ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{params.ok}</p>}

      {canCreate && <NewStudyForm />}

      <form method="get" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:grid-cols-5">
        <label className="text-sm">
          مطالعه
          <select name="studyId" defaultValue={studyId} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2">
            {studies.map((study) => (
              <option key={study.id} value={study.id}>{study.title}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          نوبت
          <select name="session" defaultValue={sessionFilter} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2">
            <option value="">همه</option>
            {Object.entries(RESEARCH_SESSION_LABEL).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          آزمون
          <select name="task" defaultValue={taskFilter} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2">
            <option value="">همه</option>
            {Object.entries(RESEARCH_TASK_LABEL).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          اعتبار داده
          <select name="validity" defaultValue={validityFilter} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2">
            <option value="">همه</option>
            {Object.entries(RESEARCH_QUALITY_LABEL).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="mt-6 h-10 rounded-xl bg-slate-800 px-4 font-bold text-white">اعمال فیلتر</button>
      </form>

      <div className="grid gap-2 text-xs sm:grid-cols-4 lg:grid-cols-7">
        {[
          ["کل اجرا", counts.total],
          ["تکمیل‌شده", counts.complete],
          ["در حال اجرا", counts.running],
          ["ناتمام", counts.incomplete],
          ["معتبر", counts.total - counts.invalid - counts.flagged],
          ["نیازمند بازبینی", counts.flagged],
          ["نامعتبر", counts.invalid],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-xl bg-slate-100 p-3 text-center">
            <p className="font-extrabold text-slate-800">{toPersianDigits(Number(value))}</p>
            <p className="text-slate-500">{label}</p>
          </div>
        ))}
      </div>

      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-right text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2">کد پژوهشی</th>
              <th className="px-3 py-2">نوبت</th>
              <th className="px-3 py-2">آزمون</th>
              <th className="px-3 py-2">اجرا</th>
              <th className="px-3 py-2">پروتکل</th>
              <th className="px-3 py-2">نمره</th>
              <th className="px-3 py-2">کیفیت</th>
              <th className="px-3 py-2">منتخب</th>
              <th className="px-3 py-2">زمان شروع</th>
              {access.canManage && <th className="px-3 py-2">اقدام</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {runs.map((run) => (
              <tr key={run.id} className={run.selectedForAnalysis ? "bg-brand-50/40" : ""}>
                <td className="px-3 py-2 font-bold">{run.participant.researchCode}</td>
                <td className="px-3 py-2">
                  {run.session ? `${RESEARCH_SESSION_LABEL[run.session.label] ?? run.session.label}${run.session.sequence > 1 ? ` ${toPersianDigits(run.session.sequence)}` : ""}` : "—"}
                  {run.session && <span className="block text-[10px] text-slate-500">{RESEARCH_SESSION_STATUS_LABEL[run.session.status] ?? run.session.status}</span>}
                </td>
                <td className="px-3 py-2">{researchTaskShort(run.taskKey)}</td>
                <td className="px-3 py-2">
                  <span className="block">{RESEARCH_RUN_STATUS_LABEL[run.status] ?? run.status}</span>
                  <span className="block text-[10px] text-slate-500">{run.id.slice(-8)}</span>
                </td>
                <td className="px-3 py-2">{toPersianDigits(run.protocolVersion.version)}</td>
                <td className="px-3 py-2">
                  <span className="font-extrabold">{fmtScore(run.scoreMain)}</span>
                  <span className="block text-[10px] text-slate-500">{directionLabel(run.taskKey)}</span>
                </td>
                <td className="max-w-56 px-3 py-2">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] ${run.qualityStatus === "OK" ? "bg-emerald-50 text-emerald-700" : run.qualityStatus === "INVALID" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>
                    {RESEARCH_QUALITY_LABEL[run.qualityStatus] ?? run.qualityStatus}
                  </span>
                  {run.qualityReason && <span className="mt-1 block text-[10px] leading-4 text-slate-500">{run.qualityReason}</span>}
                </td>
                <td className="px-3 py-2">{run.selectedForAnalysis ? <span className="font-bold text-brand-700">بله</span> : <span className="text-slate-400">خیر</span>}</td>
                <td className="px-3 py-2 text-xs text-slate-500">{formatTehran(run.startedAt)}</td>
                {access.canManage && (
                  <td className="px-3 py-2">
                    <div className="flex flex-col gap-1">
                      <form action={selectResearchRun}>
                        <input type="hidden" name="runId" value={run.id} />
                        <input type="hidden" name="selected" value={run.selectedForAnalysis ? "false" : "true"} />
                        <button type="submit" className="text-xs text-brand-700 underline">
                          {run.selectedForAnalysis ? "برداشتن انتخاب" : "انتخاب تحلیل"}
                        </button>
                      </form>
                      {run.status !== "INCOMPLETE" && (
                        <form action={markResearchRunIncomplete}>
                          <input type="hidden" name="runId" value={run.id} />
                          <button type="submit" className="text-xs text-rose-700 underline">ناتمام</button>
                        </form>
                      )}
                      <form action={recomputeResearchRunAction}>
                        <input type="hidden" name="runId" value={run.id} />
                        <button type="submit" className="text-xs text-slate-500 underline">محاسبه مجدد</button>
                      </form>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {!runs.length && (
              <tr>
                <td colSpan={access.canManage ? 10 : 9} className="px-3 py-8 text-center text-slate-500">اجرایی با این فیلترها یافت نشد.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-extrabold">مقایسه‌ی توصیفی پیش و پس (فقط اجراهای منتخب)</h2>
        <p className="mt-1 text-xs text-slate-500">اختلاف به‌صورت «پس منهای پیش» محاسبه می‌شود. فقط اجراهای تکمیل‌شده و منتخب وارد این جدول می‌شوند. تحلیل آماری رسمی از فایل‌های CSV انجام شود.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-right text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2">کد پژوهشی</th>
                <th className="px-3 py-2">آزمون</th>
                <th className="px-3 py-2">پیش</th>
                <th className="px-3 py-2">پس</th>
                <th className="px-3 py-2">تغییر (پس − پیش)</th>
                <th className="px-3 py-2">جهت</th>
                <th className="px-3 py-2">وضعیت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...comparison.values()].map((entry) => {
                const pre = entry.pre;
                const post = entry.post;
                const valid = pre?.qualityStatus !== "INVALID" && post?.qualityStatus !== "INVALID" && pre?.scoreMain != null && post?.scoreMain != null;
                const change = valid && pre?.scoreMain != null && post?.scoreMain != null ? post.scoreMain - pre.scoreMain : null;
                return (
                  <tr key={`${entry.code}|${entry.taskKey}`}>
                    <td className="px-3 py-2 font-bold">{entry.code}</td>
                    <td className="px-3 py-2">{researchTaskShort(entry.taskKey)}</td>
                    <td className="px-3 py-2">{fmtScore(pre?.scoreMain ?? null)}</td>
                    <td className="px-3 py-2">{fmtScore(post?.scoreMain ?? null)}</td>
                    <td className="px-3 py-2">{change == null ? "—" : toPersianDigits(Math.round(change * 100) / 100)}</td>
                    <td className="px-3 py-2 text-xs">{directionLabel(entry.taskKey)}</td>
                    <td className="px-3 py-2 text-xs">
                      {!pre ? "پیش‌آزمون منتخب ندارد" : !post ? "پس‌آزمون منتخب ندارد" : valid ? "کامل" : "نمره‌ی نامعتبر"}
                    </td>
                  </tr>
                );
              })}
              {!comparison.size && (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-slate-500">برای مقایسه، ابتدا اجرای پیش و پس هر آزمون را انتخاب کنید.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function NewStudyForm() {
  return (
    <details className="rounded-2xl border border-slate-200 bg-white p-4">
      <summary className="cursor-pointer text-sm font-bold text-slate-700">ایجاد مطالعه‌ی جدید</summary>
      <form action={createResearchStudy} className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="text-sm">
          کد یکتای مطالعه
          <input
            name="code"
            required
            placeholder="مثلاً COG-2026"
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono"
          />
        </label>
        <label className="text-sm">
          عنوان مطالعه
          <input name="title" required className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2" />
        </label>
        <label className="text-sm md:col-span-2">
          توضیح کوتاه
          <textarea name="description" rows={2} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2" />
        </label>
        <div className="md:col-span-2">
          <button type="submit" className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-bold text-white">
            ایجاد مطالعه
          </button>
          <p className="mt-2 text-xs text-slate-500">
            مطالعه در وضعیت پیش‌نویس ساخته می‌شود و جمع‌آوری رسمی تا فعال‌سازی صریح در صفحه‌ی مدیریت مطالعه خاموش است.
          </p>
        </div>
      </form>
    </details>
  );
}
