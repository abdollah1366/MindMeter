import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { formatTehran } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";
import { resolveRetentionDays } from "@/lib/moca/retention";
import {
  blandAltman,
  classifyAtCutoff,
  descriptiveStats,
  icc21,
  iccBootstrapCI,
  meanAbsoluteError,
  pearson,
  pearsonWithCI,
  rocCurve,
  rootMeanSquareError,
  spearman,
  weightedKappaQuadratic,
} from "@/lib/moca/validation-stats";
import {
  createMocaUsabilityAction,
  createMocaValidationRecordAction,
  purgeExpiredMocaRecordingsAction,
} from "@/server/moca-validation";
import { diagnosticAccuracy, standardErrorOfMeasurement } from "@/lib/moca/research-analytics";

export const metadata: Metadata = { title: "ابزار اعتبارسنجی بالینی موکا", robots: { index: false, follow: false } };

const SUS_STATEMENTS = [
  "فکر می‌کنم از این سیستم به‌طور مکرر استفاده می‌کنم.",
  "استفاده از این سیستم بی‌جهت پیچیده بود.",
  "کار با این سیستم آسان بود.",
  "برای استفاده از این سیستم به پشتیبانی فنی نیاز داشتم.",
  "بخش‌های مختلف سیستم به‌خوبی یکپارچه بودند.",
  "در سیستم ناسازگاری زیادی می‌دیدم.",
  "بیشتر افراد خیلی سریع یاد می‌گیرند با این سیستم کار کنند.",
  "استفاده از سیستم برایم دست‌وپاگیر بود.",
  "در استفاده از سیستم احساس اطمینان داشتم.",
  "برای یادگیری اولیه به آموزش زیادی نیاز داشتم.",
];

function fmt(value: number | null | undefined, digits = 3): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return toPersianDigits(Math.round(value * 10 ** digits) / 10 ** digits);
}

const inputCls = "mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3";
const primaryBtn = "min-h-12 rounded-xl bg-brand-600 px-5 font-bold text-white hover:bg-brand-700";

export default async function MocaValidationPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; cutoff?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/speech/moca/validation");
  const isAdmin = user.role === "ADMIN";
  if (!isAdmin) {
    const profile = await db.clinicianProfile.findUnique({ where: { userId: user.id }, select: { status: true } });
    if (profile?.status !== "APPROVED") notFound();
  }

  const { ok, error, cutoff: cutoffRaw } = await searchParams;
  const cutoffParsed = Number(cutoffRaw);
  const cutoff = Number.isInteger(cutoffParsed) && cutoffParsed >= 0 && cutoffParsed <= 30 ? cutoffParsed : 26;

  const records = await db.mocaValidationRecord.findMany({
    where: isAdmin ? {} : { raterId: user.id },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  const usability = await db.mocaUsabilityResponse.findMany({
    where: isAdmin ? {} : { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { susScore: true },
  });

  const includedRecords = records.filter((record) => record.observationStatus === "included");
  const baseline = includedRecords.filter((record) => record.timepoint === "baseline");
  const pdPairs = baseline.filter((record) => record.paperTotal !== null && record.digitalTotal !== null);
  const paPairs = baseline.filter((record) => record.paperTotal !== null && record.aiAssistedTotal !== null);
  const iccPaperDigital = icc21(pdPairs.map((record) => [record.paperTotal as number, record.digitalTotal as number]));
  const iccPaperAi = icc21(paPairs.map((record) => [record.paperTotal as number, record.aiAssistedTotal as number]));
  const baPaperDigital = blandAltman(
    pdPairs.map((record) => record.paperTotal as number),
    pdPairs.map((record) => record.digitalTotal as number),
  );
  const pearsonPD = pearson(
    pdPairs.map((record) => record.paperTotal as number),
    pdPairs.map((record) => record.digitalTotal as number),
  );
  const digitalTotals = pdPairs.map((record) => record.digitalTotal as number);
  const paperTotals = pdPairs.map((record) => record.paperTotal as number);
  const descriptiveDigital = descriptiveStats(digitalTotals.filter((v) => Number.isFinite(v)));
  const spearmanPD = spearman(paperTotals, digitalTotals);
  const kappaPD = weightedKappaQuadratic(pdPairs.map((record) => ({ a: record.paperTotal as number, b: record.digitalTotal as number })));
  const maePD = meanAbsoluteError(paperTotals, digitalTotals);
  const rmsePD = rootMeanSquareError(paperTotals, digitalTotals);
  const pearsonCI = pearsonWithCI(paperTotals, digitalTotals);
  const iccCI = await iccBootstrapCI(pdPairs.map((record) => [record.paperTotal as number, record.digitalTotal as number]));
  const classification = classifyAtCutoff(
    pdPairs.map((record) => record.paperTotal as number),
    pdPairs.map((record) => record.digitalTotal as number),
    cutoff,
  );
  const roc = rocCurve(
    pdPairs.map((record) => (record.paperTotal as number) <= cutoff),
    pdPairs.map((record) => -(record.digitalTotal as number)),
  );

  const bySubject = new Map<string, { baseline?: number; retest?: number }>();
  for (const record of includedRecords) {
    if (record.digitalTotal === null) continue;
    const entry = bySubject.get(record.subjectCode) ?? {};
    if (record.timepoint === "retest") entry.retest = record.digitalTotal;
    else entry.baseline = record.digitalTotal;
    bySubject.set(record.subjectCode, entry);
  }
  const retestPairs = [...bySubject.values()].filter(
    (entry): entry is { baseline: number; retest: number } => entry.baseline !== undefined && entry.retest !== undefined,
  );
  const retestPearson = pearson(
    retestPairs.map((pair) => pair.baseline),
    retestPairs.map((pair) => pair.retest),
  );
  const retestIcc = icc21(retestPairs.map((pair) => [pair.baseline, pair.retest]));
  const meanSus = usability.length ? usability.reduce((sum, row) => sum + row.susScore, 0) / usability.length : null;
  // SEM بازآزمایی (فاز ۹): فقط با ICC بازآزمایی معتبر؛ در غیر این صورت null و نمایش داده نمی‌شود.
  const baselineDigitalSd = descriptiveStats(retestPairs.map((p) => p.baseline))?.sd ?? null;
  const retestSem = baselineDigitalSd !== null ? standardErrorOfMeasurement(baselineDigitalSd, retestIcc.icc) : null;
  // دقت تشخیصی فقط در برابر مرجع مستقل POS/NEG (هرگز از نمره کاغذی به‌تنهایی).
  const diagRecords = includedRecords.filter(
    (r) => (r.referenceStandard === "POS" || r.referenceStandard === "NEG") && r.digitalTotal !== null,
  );
  let diagTp = 0, diagFp = 0, diagTn = 0, diagFn = 0;
  for (const r of diagRecords) {
    const predictedPositive = (r.digitalTotal as number) <= cutoff;
    if (r.referenceStandard === "POS" && predictedPositive) diagTp++;
    else if (r.referenceStandard === "POS") diagFn++;
    else if (predictedPositive) diagFp++;
    else diagTn++;
  }
  const diagnostic = diagRecords.length ? diagnosticAccuracy(diagTp, diagFp, diagTn, diagFn) : null;
  const studies = await db.mocaResearchStudy.findMany({
    where: isAdmin ? {} : { principalInvestigatorId: user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, titleFa: true },
  });

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="rounded-2xl bg-gradient-to-l from-brand-50 to-calm-50 p-5">
        <p className="text-xs text-slate-500">اعتبارسنجی بالینی</p>
        <h1 className="text-2xl font-extrabold">ابزار مقایسه‌ی کاغذی، دیجیتال و AI‌یار</h1>
        <p className="mt-1 text-sm leading-7 text-slate-600">
          رکوردها با کد آزمودنی ناشناس ثبت می‌شوند. تحلیل‌ها روی نمره‌های کل انجام می‌شوند؛ پایایی بین ارزیاب‌ها
          (ICC)، توافق (Bland–Altman)، پیرسون، حساسیت/ویژگی در نقطه‌ی برش، AUC و بازآزمایی محاسبه می‌شود.
        </p>
      </div>

      {ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{ok}</p>}
      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">شاخص‌های توافق و پایایی</h2>
        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">ICC(2,1) کاغذی–دیجیتال (n={toPersianDigits(iccPaperDigital.subjects)})</p>
            <p className="text-xl font-extrabold">{fmt(iccPaperDigital.icc)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">ICC(2,1) کاغذی–AI‌یار (n={toPersianDigits(iccPaperAi.subjects)})</p>
            <p className="text-xl font-extrabold">{fmt(iccPaperAi.icc)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">پیرسون کاغذی–دیجیتال</p>
            <p className="text-xl font-extrabold">{fmt(pearsonPD)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">سوگیری Bland–Altman (کاغذی−دیجیتال)</p>
            <p className="text-xl font-extrabold">{baPaperDigital ? fmt(baPaperDigital.bias) : "—"}</p>
            <p className="text-xs text-slate-500">
              {baPaperDigital
                ? `حدود توافق: ${fmt(baPaperDigital.lowerLimit)} تا ${fmt(baPaperDigital.upperLimit)}`
                : "داده‌ی کافی نیست"}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">بازآزمایی: پیرسون (n={toPersianDigits(retestPairs.length)})</p>
            <p className="text-xl font-extrabold">{fmt(retestPearson)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">بازآزمایی: ICC</p>
            <p className="text-xl font-extrabold">{fmt(retestIcc.icc)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">میانگین SUS قابلیت استفاده (n={toPersianDigits(usability.length)})</p>
            <p className="text-xl font-extrabold">{meanSus === null ? "—" : fmt(meanSus, 1)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">AUC در برابر مرجع کاغذی (برش {toPersianDigits(cutoff)})</p>
            <p className="text-xl font-extrabold">{fmt(roc.auc)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">اسپیرمن کاغذی–دیجیتال</p>
            <p className="text-xl font-extrabold">{fmt(spearmanPD)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">کاپای وزنی درجه‌دوم</p>
            <p className="text-xl font-extrabold">{fmt(kappaPD)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">MAE / RMSE (کاغذی–دیجیتال)</p>
            <p className="text-xl font-extrabold">{maePD === null ? "—" : `${fmt(maePD)} / ${fmt(rmsePD)}`}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">میانگین دیجیتال ± انحراف معیار</p>
            <p className="text-xl font-extrabold">{descriptiveDigital ? `${fmt(descriptiveDigital.mean, 1)} ± ${fmt(descriptiveDigital.sd, 1)}` : "—"}</p>
            <p className="text-xs text-slate-500">
              {descriptiveDigital ? `میانه ${fmt(descriptiveDigital.median, 1)} (IQR ${fmt(descriptiveDigital.iqr, 1)})` : ""}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">فاصله اطمینان پیرسون (فیشر z)</p>
            <p className="text-xl font-extrabold">{pearsonCI ? `${fmt(pearsonCI.lower)} تا ${fmt(pearsonCI.upper)}` : "—"}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">فاصله اطمینان بوت‌استرپ ICC</p>
            <p className="text-xl font-extrabold">{iccCI ? `${fmt(iccCI.lower)} تا ${fmt(iccCI.upper)}` : "—"}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">خطای استاندارد اندازه‌گیری بازآزمایی (SEM)</p>
            <p className="text-xl font-extrabold">{retestSem === null ? "—" : fmt(retestSem)}</p>
            <p className="text-xs text-slate-500">فقط با ICC بازآزمایی معتبر محاسبه می‌شود</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">PPV / NPV در برابر مرجع مستقل (برش {toPersianDigits(cutoff)})</p>
            <p className="text-xl font-extrabold">
              {diagnostic?.ppv ? `${fmt(diagnostic.ppv.estimate)} / ${fmt(diagnostic.npv?.estimate)}` : "—"}
            </p>
            <p className="text-xs text-slate-500">
              {diagnostic
                ? `n=${toPersianDigits(diagRecords.length)}؛ حساسیت ${fmt(diagnostic.sensitivity?.estimate)} (CI ${fmt(diagnostic.sensitivity?.lower)}–${fmt(diagnostic.sensitivity?.upper)})`
                : "مرجع تشخیصی مستقل POS/NEG ثبت نشده است"}
            </p>
          </div>
        </div>

        <form method="get" className="mt-4 flex flex-wrap items-end gap-2">
          <label className="text-sm">
            نقطه‌ی برش غربالگری (نمره ≤ برش = مثبت)
            <input name="cutoff" type="number" min={0} max={30} defaultValue={cutoff} className="mt-1 block min-h-12 w-36 rounded-xl border border-slate-300 px-3" />
          </label>
          <button type="submit" className="min-h-12 rounded-xl bg-slate-800 px-4 font-bold text-white">محاسبه‌ی مجدد</button>
        </form>
        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
          <p className="rounded-xl bg-slate-50 p-3">حساسیت: <b>{fmt(classification.sensitivity)}</b></p>
          <p className="rounded-xl bg-slate-50 p-3">ویژگی: <b>{fmt(classification.specificity)}</b></p>
          <p className="rounded-xl bg-slate-50 p-3">دقت کلی: <b>{fmt(classification.accuracy)}</b></p>
        </div>
        <p className="mt-3 text-xs leading-6 text-slate-500">
          این شاخص‌ها ابزار تحلیل پژوهش‌اند و بدون نمونه‌ی کافی و پروتکل اعتبارسنجی مصوب، نتیجه‌ی بالینی محسوب
          نمی‌شوند. رکوردهای فعلی: {toPersianDigits(records.length)}.
        </p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">ثبت رکورد اعتبارسنجی</h2>
        <form action={createMocaValidationRecordAction} className="mt-3 grid gap-3 md:grid-cols-3">
          <label className="text-sm">کد آزمودنی (ناشناس)<input name="subjectCode" required pattern="[A-Za-z0-9\-]{2,40}" className={inputCls} placeholder="SUBJ-001" /></label>
          <label className="text-sm">نقطه‌ی زمانی
            <select name="timepoint" defaultValue="baseline" className={inputCls}>
              <option value="baseline">خط پایه</option>
              <option value="retest">بازآزمایی</option>
            </select>
          </label>
          <label className="text-sm">یادداشت<input name="notes" className={inputCls} /></label>
          <label className="text-sm">نمره‌ی کل کاغذی (۰–۳۰)<input name="paperTotal" type="number" min={0} max={30} className={inputCls} /></label>
          <label className="text-sm">نمره‌ی کل دیجیتال متخصص‌اجرا<input name="digitalTotal" type="number" min={0} max={30} className={inputCls} /></label>
          <label className="text-sm">نمره‌ی کل دیجیتال AI‌یار<input name="aiAssistedTotal" type="number" min={0} max={30} className={inputCls} /></label>
          <label className="text-sm">حوزه‌های کاغذی (JSON، اختیاری)<input name="paperDomains" dir="ltr" className={inputCls} placeholder='{"attention":5}' /></label>
          <label className="text-sm">حوزه‌های دیجیتال (JSON، اختیاری)<input name="digitalDomains" dir="ltr" className={inputCls} placeholder='{"attention":5}' /></label>
          <label className="text-sm">حوزه‌های AI (JSON، اختیاری)<input name="aiDomains" dir="ltr" className={inputCls} placeholder='{"attention":5}' /></label>
          <label className="text-sm">نسخهٔ محتوا<input name="contentVersion" dir="ltr" className={inputCls} placeholder="fa-demo-1.0.0" /></label>
          <label className="text-sm">ترتیب اجرا (۱=اول)<input name="assessmentOrder" type="number" min={1} max={20} className={inputCls} /></label>
          <label className="text-sm">فاصله تا ارزیابی قبلی (روز)<input name="intervalDays" type="number" min={0} max={3650} className={inputCls} /></label>
          <label className="text-sm">معیارهای ورود<input name="inclusionCriteria" className={inputCls} /></label>
          <label className="text-sm">معیارهای خروج<input name="exclusionCriteria" className={inputCls} /></label>
          <label className="text-sm">وضعیت مشاهده
            <select name="observationStatus" defaultValue="included" className={inputCls}>
              <option value="included">شامل در تحلیل</option>
              <option value="missing">مفقود</option>
              <option value="excluded">حذف‌شده</option>
            </select>
          </label>
          <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" name="blinded" className="h-5 w-5 accent-brand-600" /> امتیازدهی کور</label>
          <label className="text-sm">توالی متوازن (A=کاغذی اول، B=دیجیتال اول)
            <select name="sequence" defaultValue="" className={inputCls}>
              <option value="">—</option><option value="A">A</option><option value="B">B</option>
            </select>
          </label>
          <label className="text-sm">مطالعه<input name="studyId" className={inputCls} placeholder={studies[0] ? studies[0].id.slice(-6) : "—"} list="study-ids" /><datalist id="study-ids">{studies.map((s) => <option key={s.id} value={s.id}>{s.titleFa}</option>)}</datalist></label>
          <label className="text-sm">فرم کاغذی<input name="paperForm" className={inputCls} /></label>
          <label className="text-sm">فرم دیجیتال<input name="digitalForm" className={inputCls} /></label>
          <label className="text-sm">نمره نهایی داوری‌شده (۰–۳۰)<input name="adjudicatedTotal" type="number" min={0} max={30} className={inputCls} /></label>
          <label className="text-sm">مرجع تشخیصی مستقل
            <select name="referenceStandard" defaultValue="" className={inputCls}>
              <option value="">ثبت نشده</option><option value="POS">مثبت (POS)</option><option value="NEG">منفی (NEG)</option>
            </select>
          </label>
          <div className="md:col-span-3">
            <button type="submit" className={primaryBtn}>ثبت رکورد</button>
          </div>
        </form>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-extrabold">پرسش‌نامه‌ی قابلیت استفاده (SUS)</h2>
          <form action={createMocaUsabilityAction} className="mt-3 space-y-2.5">
            {SUS_STATEMENTS.map((statement, index) => (
              <label key={index} className="block text-sm leading-7">
                {toPersianDigits(index + 1)}. {statement}
                <select name={`sus${index + 1}`} required defaultValue="" className={inputCls}>
                  <option value="">انتخاب کنید…</option>
                  {[1, 2, 3, 4, 5].map((value) => (
                    <option key={value} value={value}>{toPersianDigits(value)}</option>
                  ))}
                </select>
              </label>
            ))}
            <button type="submit" className={primaryBtn}>ثبت پاسخنامه</button>
          </form>
        </div>

        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-extrabold">آخرین رکوردها</h2>
            {records.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">رکوردی ثبت نشده است.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 text-sm">
                {records.slice(0, 15).map((record) => (
                  <li key={record.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span className="font-mono" dir="ltr">{record.subjectCode}</span>
                    <span className="text-slate-500">
                      {record.timepoint === "retest" ? "بازآزمایی" : "خط پایه"} ـ کاغذی: {record.paperTotal === null ? "—" : toPersianDigits(record.paperTotal)} ـ
                      دیجیتال: {record.digitalTotal === null ? "—" : toPersianDigits(record.digitalTotal)} ـ AI:{" "}
                      {record.aiAssistedTotal === null ? "—" : toPersianDigits(record.aiAssistedTotal)}
                    </span>
                    <span className="text-xs text-slate-400">{formatTehran(record.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {isAdmin && (
            <section className="rounded-2xl border border-rose-200 bg-rose-50 p-5">
              <h2 className="font-extrabold text-rose-900">نگه‌داری و پاک‌سازی ضبط‌ها</h2>
              <p className="mt-1 text-sm leading-7 text-rose-800">
                ضبط‌های جلسه‌های نهایی‌شده (بدون نگه‌داری قانونی) پس از {toPersianDigits(resolveRetentionDays())} روز
                قابل حذف‌اند. حذف با ثبت ممیزی انجام می‌شود.
              </p>
              <form action={purgeExpiredMocaRecordingsAction} className="mt-3">
                <button type="submit" className="min-h-12 rounded-xl bg-rose-600 px-5 font-bold text-white hover:bg-rose-700">
                  پاک‌سازی ضبط‌های منقضی
                </button>
              </form>
              <p className="mt-3 text-sm">
                <Link href="/api/moca/export?kind=summary&format=csv" className="font-bold text-brand-700 underline">دانلود خروجی پژوهشی (مدیر)</Link>
              </p>
            </section>
          )}
        </div>
      </section>
    </div>
  );
}
