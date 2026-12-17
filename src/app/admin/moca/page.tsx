import Link from "next/link";
import { requireAdminModule } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatTehran } from "@/lib/tehran-time";
import { toPersianDigits } from "@/lib/scoring";
import { resolveMocaFeatureFlags, clinicalModeMissingRequirements } from "@/lib/moca/feature-flags";
import { importMocaContentAction, setActiveMocaVersionAction, uploadMocaMediaAssetAction } from "@/server/moca-admin";
import { summarizeAiPerformance } from "@/lib/moca/ai-monitor";
import { ALL_MULTIMEDIA_ENTRIES } from "@/lib/moca/multimedia";
import { existsSync } from "node:fs";
import { join } from "node:path";

export const metadata = { title: "مدیریت محتوای موکا", robots: { index: false } };

export default async function AdminMocaPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  await requireAdminModule("moca");
  const { ok, error } = await searchParams;
  const flags = resolveMocaFeatureFlags();
  const missing = clinicalModeMissingRequirements(flags);

  const [versions, sessionTotal, finalizedCount, pendingReviews, interruptionCount, sttFailed, storageAgg, validationCount, usabilityCount, evaluationsSample] =
    await Promise.all([
      db.mocaAssessmentVersion.findMany({
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { sessions: true, items: true, stimuli: true } } },
      }),
      db.mocaSession.count(),
      db.mocaSession.count({ where: { status: "FINALIZED" } }),
      db.mocaAiEvaluation.count({ where: { status: "PENDING" } }),
      db.mocaSession.count({ where: { interruptionFlagged: true } }),
      db.mocaResponse.count({ where: { processingStatus: "FAILED" } }),
      db.upload.aggregate({ where: { kind: "MOCA_AUDIO" }, _sum: { size: true } }),
      db.mocaValidationRecord.count(),
      db.mocaUsabilityResponse.count(),
      db.mocaAiEvaluation.findMany({
        take: 500,
        orderBy: { createdAt: "desc" },
        select: { domain: true, status: true, suggestedScore: true, specialistScore: true, confidence: true, model: true, rationaleJson: true },
      }),
    ]);

  const summary = summarizeAiPerformance(
    evaluationsSample.map((evaluation) => {
      let itemKey = "";
      try {
        itemKey = ((JSON.parse(evaluation.rationaleJson) as { result?: { itemId?: string } }).result?.itemId ?? "") as string;
      } catch {
        itemKey = "";
      }
      return { ...evaluation, domain: evaluation.domain ?? "unknown", itemKey };
    }),
  );
  const storageMb = storageAgg._sum.size ? Math.round((storageAgg._sum.size / 1024 / 1024) * 10) / 10 : 0;

  const uploadDir = process.env.UPLOAD_DIR ? join(process.env.UPLOAD_DIR) : join(process.cwd(), "uploads");
  const multimediaRows = ALL_MULTIMEDIA_ENTRIES.map((entry) => {
    const disk = entry.filePath.startsWith("/moca-assets/")
      ? join(process.cwd(), "public", entry.filePath)
      : join(uploadDir, entry.filePath);
    return { entry, exists: existsSync(disk) };
  });
  const nonclinicalEntries = ALL_MULTIMEDIA_ENTRIES.filter((e) => e.usage !== "authorized");
  const authorizedEntries = ALL_MULTIMEDIA_ENTRIES.filter((e) => e.usage === "authorized");

  const checklist = [
    { label: "مجوز محتوای فارسی (AUTHORIZED)", ok: flags.contentAuthorized },
    { label: "اعتبارسنجی بالینی کامل", ok: flags.clinicalValidationComplete },
    { label: "بررسی امنیت و حریم خصوصی کامل", ok: flags.securityReviewComplete },
    { label: "گردش بازبینی متخصص عملیاتی", ok: flags.specialistWorkflowOperational },
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-gradient-to-l from-brand-50 to-calm-50 p-5">
        <p className="text-xs text-slate-500">مدیریت</p>
        <h1 className="text-2xl font-extrabold">مجوزها و محتوای موکا</h1>
        <p className="mt-1 text-sm text-slate-600">
          حالت بالینی تا احراز همه‌ی الزامات انتشار غیرفعال می‌ماند؛ فعال‌سازی نسخه به‌تنهایی آن را روشن نمی‌کند.
        </p>
      </div>

      {ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{ok}</p>}
      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

      <section className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">کل جلسه‌ها</p><p className="text-xl font-extrabold">{toPersianDigits(sessionTotal)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">نهایی‌شده</p><p className="text-xl font-extrabold">{toPersianDigits(finalizedCount)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">در انتظار بازبینی AI</p><p className="text-xl font-extrabold">{toPersianDigits(pendingReviews)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">وقفه‌ی فنی / خطای رونویسی</p><p className="text-xl font-extrabold">{toPersianDigits(interruptionCount)} / {toPersianDigits(sttFailed)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">حافظه‌ی ضبط‌ها (MB)</p><p className="text-xl font-extrabold">{toPersianDigits(storageMb)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">رکورد اعتبارسنجی / SUS</p><p className="text-xl font-extrabold">{toPersianDigits(validationCount)} / {toPersianDigits(usabilityCount)}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">موافقت دقیق AI–متخصص</p><p className="text-xl font-extrabold">{summary.exactAgreementRate === null ? "—" : `${toPersianDigits(Math.round(summary.exactAgreementRate * 100))}٪`}</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">میانگین زمان پردازش AI (ms)</p><p className="text-xl font-extrabold">{summary.averageProcessingMs === null ? "—" : toPersianDigits(summary.averageProcessingMs)}</p></div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">چک‌لیست آمادگی انتشار بالینی</h2>
        <ul className="mt-2 space-y-1.5 text-base">
          {checklist.map((entry) => (
            <li key={entry.label} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
              <span>{entry.label}</span>
              <span className={`font-bold ${entry.ok ? "text-emerald-700" : "text-rose-700"}`}>{entry.ok ? "برآورده شده" : "برآورده نشده"}</span>
            </li>
          ))}
        </ul>
        <p className={`mt-3 rounded-xl p-3 text-base font-bold ${flags.clinicalModeEnabled ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
          حالت بالینی: {flags.clinicalModeEnabled ? "فعال" : `غیرفعال${missing.length ? ` — ${missing.join(" ")}` : ""}`}
        </p>
        <p className="mt-2 text-sm text-slate-500">
          پرچم‌ها: نمایشی {flags.demoEnabled ? "روشن" : "خاموش"} ـ پژوهشی {flags.researchEnabled ? "روشن" : "خاموش"} ـ AI{" "}
          {flags.aiScoringEnabled ? "روشن" : "خاموش"} ـ از راه دور {flags.remoteEnabled ? "روشن" : "خاموش"} ـ AI خارجی{" "}
          {flags.externalAiEnabled ? "روشن" : "خاموش"} ـ خروجی پژوهشی {flags.researchExportEnabled ? "روشن" : "خاموش"} ـ PDF{" "}
          {flags.pdfReportEnabled ? "روشن" : "خاموش"}
        </p>
      </section>

      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">نسخه‌های محتوا</h2>
        <table className="mt-3 min-w-full text-sm">
          <thead className="text-right text-xs text-slate-500">
            <tr>
              <th className="py-2">نسخه</th><th className="py-2">زبان</th><th className="py-2">مجوز</th><th className="py-2">بالینی</th>
              <th className="py-2">قلم/محرک/جلسه</th><th className="py-2">وضعیت</th><th className="py-2">عملیات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {versions.map((version) => (
              <tr key={version.id}>
                <td className="py-2 font-mono text-xs" dir="ltr">{version.contentVersion}</td>
                <td className="py-2">{version.language}</td>
                <td className="py-2"><span dir="ltr">{version.licenseStatus}</span>{version.licenseReference ? <span className="block text-xs text-slate-400" dir="ltr">{version.licenseReference}</span> : null}</td>
                <td className="py-2">{version.approvedForClinicalUse ? "مجاز" : "غیرمجاز"}</td>
                <td className="py-2">{toPersianDigits(version._count.items)} / {toPersianDigits(version._count.stimuli)} / {toPersianDigits(version._count.sessions)}</td>
                <td className="py-2">{version.isActive ? "فعال" : "غیرفعال"}</td>
                <td className="py-2">
                  {!version.isActive && (
                    <form action={setActiveMocaVersionAction}>
                      <input type="hidden" name="versionId" value={version.id} />
                      <button type="submit" className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold hover:bg-slate-50">فعال‌سازی</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs leading-6 text-slate-500">
          ایجاد: {versions.map((v) => `${v.contentVersion} (${formatTehran(v.createdAt)})`).join("، ") || "—"}
        </p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">واردات محتوای مجاز (مانیفست JSON)</h2>
        <p className="mt-1 text-sm leading-7 text-slate-600">
          مانیفست باید با اعتبارسنجی نسخه‌ی فاز ۱ عبور کند (مجموع ۳۰، مجوز سازگار). محتوای تولیدشده هرگز تأیید
          بالینی نمی‌گیرد و در پوشه‌های practice/demo/interface می‌ماند.
        </p>
        <form action={importMocaContentAction} className="mt-3 space-y-3">
          <label className="block text-sm font-bold">
            مانیفست محتوا (JSON)
            <textarea name="manifestJson" required rows={8} dir="ltr" className="mt-1 w-full rounded-2xl border border-slate-300 p-3 font-mono text-xs" />
          </label>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-bold">
              ارجاع مجوز
              <input name="licenseReference" className="mt-1 block min-h-12 w-64 rounded-xl border border-slate-300 px-3 font-normal" />
            </label>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input type="checkbox" name="activate" className="h-5 w-5 accent-brand-600" />
              فعال‌سازی هم‌زمان
            </label>
            <button type="submit" className="min-h-12 rounded-xl bg-brand-600 px-5 font-bold text-white hover:bg-brand-700">
              واردات نسخه
            </button>
          </div>
        </form>
        <p className="mt-3 text-sm">
          <Link href="/speech/moca/validation" className="font-bold text-brand-700 underline">ابزار اعتبارسنجی و پاک‌سازی ضبط‌ها</Link>
          {" ـ "}
          <Link href="/speech/moca/metrics" className="font-bold text-brand-700 underline">نشانگرهای آزمایشی</Link>
        </p>
      </section>

      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-extrabold">مدیریت دارایی‌های چندرسانه‌ای (فاز ۷)</h2>
        <p className="mt-1 text-sm leading-7 text-slate-600">
          وضعیت از دیسک خوانده می‌شود. دارایی بالینی هرگز در پوشه عمومی قرار نمی‌گیرد؛ آپلود فقط با نام ثبت‌شده در
          مانیفست و پس از سنجش بایت واقعی فایل انجام می‌شود و ممیزی می‌گردد.
          اجرای خط فرمان: <span dir="ltr" className="font-mono">npm run moca:assets:check</span> و واردات:{" "}
          <span dir="ltr" className="font-mono">npm run moca:assets:import</span>
        </p>
        <table className="mt-3 min-w-full text-sm">
          <thead className="text-right text-xs text-slate-500">
            <tr><th className="py-2">شناسه</th><th className="py-2">نوع/کاربرد</th><th className="py-2">مسیر</th><th className="py-2">وضعیت فایل</th><th className="py-2">پیش‌نمایش</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {multimediaRows.filter((r) => r.entry.usage !== "authorized").map(({ entry, exists }) => (
              <tr key={entry.assetId}>
                <td className="py-2 font-mono text-xs" dir="ltr">{entry.assetId}</td>
                <td className="py-2">{entry.assetType} ـ {entry.usage}</td>
                <td className="py-2 font-mono text-xs" dir="ltr">{entry.filePath}</td>
                <td className="py-2"><span className={`font-bold ${exists ? "text-emerald-700" : "text-amber-700"}`}>{exists ? "موجود" : "مفقود"}</span></td>
                <td className="py-2">
                  {exists && entry.assetType === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={entry.filePath} alt={entry.altTextFa ?? entry.assetId} className="h-12 w-auto rounded-lg object-contain" />
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          دارایی بالینی مجاز موردنیاز: {toPersianDigits(authorizedEntries.length)} شناسه (instr-*) — هیچ‌کدام وارد نشده‌اند؛
          وضعیت: UNAUTHORIZED و حالت بالینی غیرفعال می‌ماند.
        </p>
        <form action={uploadMocaMediaAssetAction} encType="multipart/form-data" className="mt-4 space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-bold">
              دارایی ثبت‌شده
              <select name="assetId" required className="mt-1 block min-h-12 w-80 rounded-xl border border-slate-300 px-3 font-normal">
                <optgroup label="رابط/تمرین (غیربالینی)">
                  {nonclinicalEntries.map((e) => (
                    <option key={e.assetId} value={e.assetId}>{e.assetId} → {e.filePath}</option>
                  ))}
                </optgroup>
                <optgroup label="بالینی مجاز (فضای خصوصی)">
                  {authorizedEntries.map((e) => (
                    <option key={e.assetId} value={e.assetId}>{e.assetId} → {e.filePath}</option>
                  ))}
                </optgroup>
              </select>
            </label>
            <label className="text-sm font-bold">
              فایل (تصویر تا ۱۰MB / صوت تا ۲۵MB)
              <input type="file" name="file" required accept=".webp,.png,.svg,.mp3,.wav,.ogg,.m4a" className="mt-1 block min-h-12 rounded-xl border border-slate-300 px-3 py-2 font-normal" />
            </label>
            <label className="text-sm font-bold">
              ارجاع مجوز
              <input name="licenseReference" className="mt-1 block min-h-12 w-56 rounded-xl border border-slate-300 px-3 font-normal" />
            </label>
            <button type="submit" className="min-h-12 rounded-xl bg-brand-600 px-5 font-bold text-white hover:bg-brand-700">
              آپلود و ثبت ممیزی
            </button>
          </div>
          <p className="text-xs leading-6 text-slate-500">
            پسوند فایل آپلودشده باید با پسوند ثبت‌شده بخواند و فرمت واقعی از بایت‌ها سنجیده می‌شود؛ آپلود به‌تنهایی مجوز بالینی ایجاد نمی‌کند.
          </p>
        </form>
      </section>
    </div>
  );
}
