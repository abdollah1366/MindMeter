import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminModule } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { DEFAULT_SCORE_BANDS } from "@/lib/careers/types";
import { ADMIN_CARD, ADMIN_INPUT, ADMIN_LABEL, fa, faDateTime, parseStoredJson } from "@/lib/careers/admin-ui";
import AdminActionForm from "@/components/admin/careers/AdminActionForm";
import { publishCareerFormVersionAction, updateCareerFormMetaAction } from "@/server/careers-admin";

export const metadata: Metadata = { title: "ویرایش فرم همکاری | مدیریت" };
export const dynamic = "force-dynamic";

const FORM_KIND_LABEL: Record<string, string> = {
  STANDARD: "استاندارد (فرم عمومی)",
  SUPPORT_LEGACY: "فرم قدیمی ۳۸ سؤالی پشتیبانی",
  SPECIALIZED: "تخصصی موقعیت",
};

const VERSION_STATUS_LABEL: Record<string, string> = {
  DRAFT: "پیش‌نویس",
  PUBLISHED: "منتشرشده",
  ARCHIVED: "بایگانی‌شده",
};

function pretty(raw: string | null | undefined, fallback: unknown): string {
  if (!raw) return JSON.stringify(fallback, null, 2);
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

const EDITOR_CLASS =
  "mt-1 w-full rounded-xl border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] leading-5 text-slate-100 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

type Props = { params: Promise<{ id: string }> };

export default async function AdminCareerFormDetailPage({ params }: Props) {
  await requireAdminModule("careers");
  const { id } = await params;
  const form = await db.careerForm.findUnique({
    where: { id },
    include: {
      versions: {
        orderBy: { version: "desc" },
        include: { _count: { select: { sections: true, applications: true } } },
      },
      positions: { select: { id: true, title: true, slug: true }, orderBy: { title: "asc" } },
    },
  });
  if (!form) notFound();

  const latest = form.versions[0] ?? null;
  const latestMeta = latest ? parseStoredJson<{ ruleVersion?: string; dimensions?: unknown[]; bands?: unknown[] }>(latest.scoringJson, {}) : null;

  const definitionScaffold = {
    title: form.title,
    description: form.description || "",
    sections: [
      {
        key: "main",
        title: "بخش اصلی",
        questions: [
          {
            key: "q1",
            type: "TEXTAREA",
            text: "پرسش نمونه",
            required: true,
            aiAnalysis: true,
            aiCriteria: [{ key: "clarity", label: "وضوح و ارتباط پاسخ" }],
          },
        ],
      },
    ],
  };
  const scoringScaffold = {
    ruleVersion: "1",
    dimensions: [{ key: "main", label: "ارزیابی اصلی", weightPct: 100 }],
    bands: DEFAULT_SCORE_BANDS,
    ignoreAudioInScore: true,
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin/careers/forms" className="text-xs font-bold text-brand-700 hover:underline">→ بازگشت به فهرست فرم‌ها</Link>
          <h1 className="mt-2 text-2xl font-extrabold text-slate-900">{form.title}</h1>
          <p className="mt-1 text-xs text-slate-500">
            کلید: <span dir="ltr" className="font-mono">{form.key}</span> · نوع: {FORM_KIND_LABEL[form.kind] ?? form.kind} ·{" "}
            {latest ? `آخرین نسخه‌ی ${fa(latest.version)} (${VERSION_STATUS_LABEL[latest.status] ?? latest.status})` : "هنوز نسخه‌ای ندارد"}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          <span className={`rounded-full px-3 py-1 font-bold ${form.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
            {form.active ? "فرم فعال" : "فرم غیرفعال"}
          </span>
          <span className="rounded-full bg-slate-100 px-3 py-1 font-bold text-slate-600">{fa(form.versions.length)} نسخه</span>
        </div>
      </header>

      {form.positions.length > 0 && (
        <p className="rounded-2xl border border-slate-200 bg-surface p-3 text-xs leading-6 text-slate-600">
          موقعیت‌های متصل:{" "}
          {form.positions.map((p, i) => (
            <span key={p.id}>
              {i > 0 && "، "}
              <Link href={`/admin/careers/positions?edit=${p.id}`} className="font-bold text-brand-700 hover:underline">{p.title}</Link>
            </span>
          ))}
        </p>
      )}

      <section className={ADMIN_CARD} aria-label="مشخصات فرم">
        <h2 className="text-base font-extrabold text-slate-900">مشخصات فرم</h2>
        <div className="mt-3">
          <AdminActionForm
            action={updateCareerFormMetaAction}
            hidden={{ id: form.id }}
            submitLabel="ذخیره‌ی مشخصات"
            pendingLabel="در حال ذخیره…"
            buttonClassName="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <label htmlFor="fm-title" className={ADMIN_LABEL}>عنوان فرم (۲ تا 120 نویسه)</label>
                <input id="fm-title" name="title" type="text" minLength={2} maxLength={120} required defaultValue={form.title} className={ADMIN_INPUT} />
              </div>
              <div>
                <label htmlFor="fm-kind" className={ADMIN_LABEL}>نوع فرم</label>
                <select id="fm-kind" name="kind" defaultValue={form.kind} className={ADMIN_INPUT}>
                  {Object.entries(FORM_KIND_LABEL).map(([k, label]) => (
                    <option key={k} value={k}>{label}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="fm-desc" className={ADMIN_LABEL}>توضیح فرم (حداکثر ۱۰۰۰ نویسه)</label>
                <input id="fm-desc" name="description" type="text" maxLength={1000} defaultValue={form.description} className={ADMIN_INPUT} />
              </div>
              <label htmlFor="fm-active" className="flex items-start gap-2 rounded-xl bg-surface p-3 text-xs font-bold leading-6 text-slate-700">
                <input id="fm-active" name="active" type="checkbox" defaultChecked={form.active} className="mt-1" />
                <span>فرم فعال (قابل انتخاب برای موقعیت‌های جدید)</span>
              </label>
            </div>
          </AdminActionForm>
        </div>
      </section>

      <section className={ADMIN_CARD} aria-label="انتشار نسخه‌ی جدید">
        <h2 className="text-base font-extrabold text-slate-900">انتشار نسخه‌ی جدید (ویرایشگر ساخت‌یافته‌ی JSON)</h2>
        <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-6 text-amber-900">
          <p className="font-extrabold">نکات مهم ویرایشگر:</p>
          <ul className="mt-1 list-inside list-disc space-y-0.5">
            <li>ویرایشگر فعلی مبتنی بر JSON معتبرسنجی‌شده است (ویرایشگر کشیدن‌ورها کردن بصری در این نسخه پیاده‌سازی نشده)؛ ساختار تعریف فرم و پیکربندی امتیازدهی باید با مدل داده سازگار باشد.</li>
            <li>هر انتشار، نسخه‌ای جدید و تغییرناپذیر می‌سازد؛ نسخه‌های قبلی و ارزیابی‌های ثبت‌شده‌ی درخواست‌ها دست‌نخورده می‌مانند. برای ویرایش، JSON نسخه‌ی فعلی را تغییر دهید و دوباره منتشر کنید.</li>
            <li>سؤالات بسته (لیکرت، چهارگزینه‌ای، چندگزینه‌ای، بله/خیر، طیف عددی، ماتریس مهارت) به‌صورت قطعی و قاعده‌محور و بدون هوش مصنوعی امتیازدهی می‌شوند؛ وزن‌ها، امتیاز گزینه‌ها، rationale و معیارهای تحلیل هوشمند فقط در سرور می‌مانند و به مرورگر متقاضی ارسال نمی‌شوند.</li>
            <li>گزینه‌ی <span dir="ltr" className="font-mono">shuffleOptions</span> فقط ترتیب نمایش را تغییر می‌دهد و امتیاز به شناسه‌ی گزینه متصل است. سؤال صوتی هرگز در امتیاز اصلی لحاظ نمی‌شود.</li>
            <li>متن‌های رضایت‌نامه (در صورت وجود در تعریف) به‌جای متن پیش‌فرض استفاده می‌شوند.</li>
          </ul>
        </div>
        <div className="mt-4">
          <AdminActionForm
            action={publishCareerFormVersionAction}
            hidden={{ formId: form.id }}
            submitLabel="اعتبارسنجی و انتشار نسخه‌ی جدید"
            pendingLabel="در حال اعتبارسنجی و انتشار…"
            confirmText="نسخه‌ی جدید منتشر می‌شود و برای درخواست‌های جدید قابل استفاده خواهد بود. نسخه‌های قبلی تغییری نمی‌کنند. ادامه می‌دهید؟"
            buttonClassName="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            <div className="grid gap-4 xl:grid-cols-2">
              <div>
                <label htmlFor="fm-definition" className={ADMIN_LABEL}>تعریف فرم — definitionJson (بخش‌ها، سؤالات، گزینه‌ها، معیارهای هوشمند)</label>
                <textarea
                  id="fm-definition"
                  name="definitionJson"
                  rows={22}
                  dir="ltr"
                  spellCheck={false}
                  required
                  defaultValue={pretty(latest?.definitionJson, definitionScaffold)}
                  className={EDITOR_CLASS}
                />
              </div>
              <div>
                <label htmlFor="fm-scoring" className={ADMIN_LABEL}>پیکربندی امتیازدهی — scoringJson (مؤلفه‌ها، وزن‌ها، باندها، ruleVersion)</label>
                <textarea
                  id="fm-scoring"
                  name="scoringJson"
                  rows={22}
                  dir="ltr"
                  spellCheck={false}
                  required
                  defaultValue={pretty(latest?.scoringJson, scoringScaffold)}
                  className={EDITOR_CLASS}
                />
              </div>
            </div>
            <p className="text-[11px] leading-6 text-slate-500">
              مجموع وزن مؤلفه‌ها باید ۱۰۰٪ باشد؛ باندهای امتیاز باید بازه‌های معتبر ۰ تا ۱۰۰ را پوشش دهند؛ پرسش‌ها کلید یکتا داشته باشند و شرط‌های نمایش (visibility) به سؤالات موجود ارجاع دهند. در صورت خطا، هیچ نسخه‌ای ساخته نمی‌شود و متن خطا نمایش داده می‌شود.
            </p>
          </AdminActionForm>
        </div>
      </section>

      <section className={ADMIN_CARD} aria-label="تاریخچه‌ی نسخه‌ها">
        <h2 className="text-base font-extrabold text-slate-900">تاریخچه‌ی نسخه‌ها (تغییرناپذیر)</h2>
        <p className="mt-1 text-[11px] leading-6 text-slate-500">
          هر نسخه در جدول‌های نرمال‌شده (بخش‌ها، سؤالات، گزینه‌ها، ابعاد و قواعد امتیازدهی) نیز عکس‌برداری شده و درخواست‌های ثبت‌شده به نسخه‌ی زمان ثبت خود ارجاع دارند.
        </p>
        {form.versions.length === 0 ? (
          <p className="mt-3 rounded-xl bg-surface p-4 text-xs text-slate-500">هنوز نسخه‌ای برای این فرم منتشر نشده است؛ از ویرایشگر بالا نسخه‌ی اول را منتشر کنید.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[760px] text-xs">
              <thead className="text-slate-500">
                <tr>
                  <th className="p-2 text-start">نسخه</th>
                  <th className="p-2 text-start">وضعیت</th>
                  <th className="p-2 text-start">بخش‌ها</th>
                  <th className="p-2 text-start">مؤلفه‌ها / باندها</th>
                  <th className="p-2 text-start">قانون</th>
                  <th className="p-2 text-start">درخواست‌های ارجاع‌دار</th>
                  <th className="p-2 text-start">زمان ساخت</th>
                  <th className="p-2 text-start">زمان انتشار</th>
                </tr>
              </thead>
              <tbody>
                {form.versions.map((v) => {
                  const meta = parseStoredJson<{ ruleVersion?: string; dimensions?: unknown[]; bands?: unknown[] }>(v.scoringJson, {});
                  return (
                    <tr key={v.id} className="border-t border-slate-100">
                      <td className="p-2 font-extrabold text-slate-800">
                        {fa(v.version)}
                        {latest?.id === v.id && <span className="ms-1 rounded-full bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand-700">فعلی</span>}
                      </td>
                      <td className="p-2">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${v.status === "PUBLISHED" ? "bg-emerald-50 text-emerald-700" : v.status === "DRAFT" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
                          {VERSION_STATUS_LABEL[v.status] ?? v.status}
                        </span>
                      </td>
                      <td className="p-2 text-slate-600">{fa(v._count.sections)}</td>
                      <td className="p-2 text-slate-600">
                        {Array.isArray(meta.dimensions) ? fa(meta.dimensions.length) : "—"} / {Array.isArray(meta.bands) ? fa(meta.bands.length) : "—"}
                      </td>
                      <td className="p-2 text-slate-500">{meta.ruleVersion ?? "—"}</td>
                      <td className="p-2 text-slate-600">{fa(v._count.applications)}</td>
                      <td className="whitespace-nowrap p-2 text-slate-500">{faDateTime(v.createdAt)}</td>
                      <td className="whitespace-nowrap p-2 text-slate-500">{v.publishedAt ? faDateTime(v.publishedAt) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {latest && latestMeta && (
          <p className="mt-2 text-[10px] leading-5 text-slate-400">
            آخرین نسخه ({fa(latest.version)}) دارای {Array.isArray(latestMeta.dimensions) ? fa(latestMeta.dimensions.length) : "۰"} مؤلفه و {Array.isArray(latestMeta.bands) ? fa(latestMeta.bands.length) : "۰"} باند امتیاز است.
          </p>
        )}
      </section>
    </div>
  );
}
