import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminModule } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { getTest } from "@/data/tests";
import { CONNERS_SLUGS } from "@/lib/conners/types";
import { connersActivationBlockers, getConnersGateState, loadCaarsSvItemTexts, loadConnersItemTexts } from "@/lib/conners/conners.server";
import { faDate, faNum } from "@/lib/conners/ui";
import AdminActionForm from "@/components/admin/careers/AdminActionForm";
import {
  activateConnersNormSetAction,
  approveConnersSpecialistAction,
  deleteConnersReferenceAction,
  seedConnersDemoNormsAction,
  setConnersActivationAction,
  setConnersLicenseStatusAction,
  setConnersPriceAction,
  uploadConnersReferenceAction,
  saveCaarsSvItemsAction,
  saveConnersParentItemsAction,
  saveConnersTeacherItemsAction,
} from "@/server/conners-admin";

export const metadata: Metadata = { title: "مدیریت کانرز | مدیریت" };
export const dynamic = "force-dynamic";

const CARD = "rounded-2xl border border-slate-200 bg-white p-4 sm:p-5";
const INPUT = "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400";
const LABEL = "block text-xs font-bold text-slate-700";
const BTN_GHOST = "rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-brand-300 disabled:opacity-60";

export default async function AdminConnersPage() {
  await requireAdminModule("conners");
  const svTexts = loadCaarsSvItemTexts();
  const parentTexts = loadConnersItemTexts("conners-parent");
  const teacherTexts = loadConnersItemTexts("conners-teacher");
  const [gates, normSets, references, sessionCount, resultCount] = await Promise.all([
    Promise.all(CONNERS_SLUGS.map((slug) => getConnersGateState(slug))),
    db.connersNormSet.findMany({
      orderBy: [{ testSlug: "asc" }, { createdAt: "desc" }],
      include: { _count: { select: { groups: true } } },
    }),
    db.connersReference.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { upload: { select: { id: true, name: true, size: true } } },
    }),
    db.connersSession.count(),
    db.connersResult.count(),
  ]);
  const gateBySlug = new Map(CONNERS_SLUGS.map((slug, i) => [slug, gates[i]]));

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-extrabold text-slate-900">مدیریت ارزیابی کانرز</h1>
        <p className="mt-1 max-w-4xl text-xs leading-6 text-slate-500">
          وضعیت انتشار هر فرم با گیت fail-closed کنترل می‌شود: فعال‌سازی عمومی فقط با ثبت مجوز انتشار دیجیتال، تأیید متخصص ناظر و
          جدول هنجار فعالِ دارای مجوز ممکن است. جلسات: {faNum(sessionCount)} · نتایج: {faNum(resultCount)}
        </p>
      </header>

      <section className={CARD} aria-label="هنجار نمایشی">
        <h2 className="text-sm font-extrabold text-slate-900">جداول هنجار نمایشی (زیرساخت)</h2>
        <p className="mt-1 text-[11px] leading-6 text-slate-500">
          برای توسعه و تست موتور، جدول مصنوعی با منبع DEMO ساخته می‌شود. این جداول برای گزارش بالینی واقعی قابل استفاده نیستند و فعال‌سازی را باز نمی‌کنند.
        </p>
        <div className="mt-3">
          <AdminActionForm
            action={seedConnersDemoNormsAction}
            submitLabel="ساخت هنجار نمایشی"
            pendingLabel="در حال ساخت…"
            confirmText="جداول هنجار نمایشی ساخته/فعال می‌شوند. ادامه می‌دهید؟"
            buttonClassName={BTN_GHOST}
            className="flex flex-wrap items-center gap-2"
          />
        </div>
      </section>

      {CONNERS_SLUGS.map((slug) => {
        const gate = gateBySlug.get(slug)!;
        const def = getTest(slug);
        const blockers = connersActivationBlockers(gate);
        return (
          <section key={slug} className={CARD} aria-label={`مدیریت ${def?.title ?? slug}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">{def?.title ?? slug}</h2>
                <p dir="ltr" className="mt-0.5 text-left font-mono text-[11px] text-slate-400">
                  {slug} · {def?.code}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                <span className={`rounded-full px-2.5 py-1 ${gate.licenseStatus === "AUTHORIZED" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                  مجوز: {gate.licenseStatus === "AUTHORIZED" ? "ثبت‌شده" : "ثبت‌نشده"}
                </span>
                <span className={`rounded-full px-2.5 py-1 ${gate.specialistApprovedBy ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                  تأیید متخصص: {gate.specialistApprovedBy ? "ثبت‌شده" : "ثبت‌نشده"}
                </span>
                <span className={`rounded-full px-2.5 py-1 ${gate.enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                  {gate.enabled ? "فعال" : "غیرفعال"}
                </span>
              </div>
            </div>
            <p className="mt-2 text-[11px] leading-6 text-slate-500">
              هنجار فعال: {gate.activeNormSet ? `${gate.activeNormSet.version} · ${gate.activeNormSet.source} · ${gate.activeNormSet.licenseStatus}` : "وجود ندارد"}
              {" · "}قیمت فعلی: {faNum(gate.price)} تومان
            </p>
            {blockers.length > 0 && (
              <p role="note" className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] font-bold leading-6 text-amber-900">
                موانع فعال‌سازی: {blockers.join(" ")}
              </p>
            )}

            <div className="mt-4 grid gap-4 xl:grid-cols-2">
              <AdminActionForm action={setConnersLicenseStatusAction} hidden={{ testSlug: slug }} submitLabel="ثبت وضعیت مجوز" buttonClassName={BTN_GHOST}>
                <p className="text-xs font-extrabold text-slate-700">مجوز انتشار</p>
                <label className={LABEL}>
                  وضعیت
                  <select name="licenseStatus" defaultValue={gate.licenseStatus} className={INPUT}>
                    <option value="DEMO_ONLY">بدون مجوز انتشار (DEMO_ONLY)</option>
                    <option value="AUTHORIZED">دارای مجوز انتشار (AUTHORIZED)</option>
                  </select>
                </label>
                <label className={LABEL}>
                  مرجع مجوز (برای AUTHORIZED حداقل ۱۰ نویسه)
                  <input name="licenseNote" maxLength={1000} className={INPUT} placeholder="مثلاً: قرارداد شماره … با ناشر MHS مورخ …" />
                </label>
              </AdminActionForm>

              <AdminActionForm action={approveConnersSpecialistAction} hidden={{ testSlug: slug }} submitLabel="ثبت تأیید متخصص" buttonClassName={BTN_GHOST}>
                <p className="text-xs font-extrabold text-slate-700">تأیید علمی متخصص ناظر</p>
                <label className={LABEL}>
                  مشخصات و مبنای تأیید متخصص
                  <input name="specialistNote" required minLength={10} maxLength={1000} className={INPUT} placeholder="مثلاً: دکتر … روان‌سنج؛ کلید و هنجار نسخه … بررسی و تأیید شد." />
                </label>
              </AdminActionForm>

              <AdminActionForm
                action={setConnersActivationAction}
                hidden={{ testSlug: slug }}
                submitLabel="تغییر وضعیت فعال‌سازی"
                confirmText="وضعیت فعال‌سازی این فرم تغییر می‌کند. ادامه می‌دهید؟"
                buttonClassName={BTN_GHOST}
              >
                <p className="text-xs font-extrabold text-slate-700">فعال‌سازی عمومی</p>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <input type="checkbox" name="enabled" defaultChecked={gate.enabled} />
                  آزمون فعال (فقط با رفع همه موانع بالا)
                </label>
              </AdminActionForm>

              <AdminActionForm action={setConnersPriceAction} hidden={{ testSlug: slug }} submitLabel="ذخیره قیمت" buttonClassName={BTN_GHOST}>
                <p className="text-xs font-extrabold text-slate-700">قیمت آزمون (تومان؛ صفر یعنی رایگان)</p>
                <label className={LABEL}>
                  قیمت
                  <input name="price" type="text" inputMode="numeric" dir="ltr" defaultValue={gate.price} className={`${INPUT} text-left`} />
                </label>
              </AdminActionForm>
            </div>
          </section>
        );
      })}

      <section className={CARD} aria-label="مجموعه‌های هنجار">
        <h2 className="text-sm font-extrabold text-slate-900">مجموعه‌های هنجار</h2>
        {normSets.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">هنوز مجموعه هنجاری ساخته نشده است.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-xs">
              <thead className="text-slate-500">
                <tr>
                  <th className="p-2 text-start">فرم</th>
                  <th className="p-2 text-start">نسخه</th>
                  <th className="p-2 text-start">منبع</th>
                  <th className="p-2 text-start">مجوز</th>
                  <th className="p-2 text-start">گروه‌ها</th>
                  <th className="p-2 text-start">وضعیت</th>
                  <th className="p-2 text-start">اقدام</th>
                </tr>
              </thead>
              <tbody>
                {normSets.map((n) => (
                  <tr key={n.id} className="border-t border-slate-100">
                    <td className="p-2 font-bold text-slate-700">{getTest(n.testSlug)?.title ?? n.testSlug}</td>
                    <td dir="ltr" className="p-2 text-left font-mono text-[11px]">{n.version}</td>
                    <td className="p-2 text-slate-600">{n.source}</td>
                    <td className="p-2">{n.licenseStatus}</td>
                    <td className="p-2 text-slate-600">{faNum(n._count.groups)}</td>
                    <td className="p-2">
                      {n.isActive ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">فعال</span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">غیرفعال</span>
                      )}
                    </td>
                    <td className="p-2">
                      {!n.isActive && (
                        <AdminActionForm action={activateConnersNormSetAction} hidden={{ normSetId: n.id }} submitLabel="فعال‌سازی" buttonClassName={BTN_GHOST} className="" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={CARD} aria-label="متن گویه‌های بزرگسالان">
        <h2 className="text-sm font-extrabold text-slate-900">متن گویه‌های کانرز بزرگسالان (CAARS-S:SV)</h2>
        <p className="mt-1 text-[11px] leading-6 text-slate-500">
          متن هر گویه را از نسخه‌ای که حق انتشارش را دارید وارد کنید و ذخیره بزنید. متن‌ها فقط روی سرور (مسیر خصوصی) ذخیره می‌شوند و در کد یا گیت منتشر نمی‌شوند.
          تا وقتی هر ۳۰ گویه کامل نباشد، اجرای آزمون بزرگسالان ممکن نیست.
        </p>
        <div className="mt-3">
          <AdminActionForm
            action={saveCaarsSvItemsAction}
            submitLabel="ذخیره متن گویه‌ها"
            pendingLabel="در حال ذخیره…"
            confirmText="متن گویه‌ها روی سرور ذخیره می‌شود. ادامه می‌دهید؟"
            buttonClassName={BTN_GHOST}
          >
            <label className={LABEL}>
              دستورالعمل فرم (اختیاری)
              <textarea name="instructions" rows={3} maxLength={3000} defaultValue={svTexts?.instructions ?? ""} className={INPUT} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
                <label key={n} className={LABEL}>
                  متن گویهٔ {faNum(n)}
                  <textarea name={`q${n}`} rows={2} maxLength={1000} defaultValue={svTexts?.items[`q${n}`] ?? ""} className={INPUT} />
                </label>
              ))}
            </div>
          </AdminActionForm>
        </div>
      </section>

      <section className={CARD} aria-label="متن گویه‌های معلمان">
        <h2 className="text-sm font-extrabold text-slate-900">متن گویه‌های کانرز معلمان (CTRS-R:S — ۲۸ گویه)</h2>
        <p className="mt-1 text-[11px] leading-6 text-slate-500">
          متن هر گویه را از نسخه‌ای که حق انتشارش را دارید وارد کنید و ذخیره بزنید. متن‌ها فقط روی سرور (مسیر خصوصی) ذخیره می‌شوند.
          تا وقتی هر ۲۸ گویه کامل نباشد، ساخت جلسه معلم ممکن نیست.
        </p>
        <div className="mt-3">
          <AdminActionForm
            action={saveConnersTeacherItemsAction}
            submitLabel="ذخیره متن گویه‌های معلمان"
            pendingLabel="در حال ذخیره…"
            confirmText="متن گویه‌های معلمان روی سرور ذخیره می‌شود. ادامه می‌دهید؟"
            buttonClassName={BTN_GHOST}
          >
            <label className={LABEL}>
              دستورالعمل فرم (اختیاری)
              <textarea name="instructions" rows={3} maxLength={3000} defaultValue={teacherTexts?.instructions ?? ""} className={INPUT} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 28 }, (_, i) => i + 1).map((n) => (
                <label key={n} className={LABEL}>
                  متن گویهٔ {faNum(n)}
                  <textarea name={`q${n}`} rows={2} maxLength={1000} defaultValue={teacherTexts?.items[`q${n}`] ?? ""} className={INPUT} />
                </label>
              ))}
            </div>
          </AdminActionForm>
        </div>
      </section>

      <section className={CARD} aria-label="متن گویه‌های والدین">
        <h2 className="text-sm font-extrabold text-slate-900">متن گویه‌های کانرز والدین (CPRS-R:S — ۲۶ گویه)</h2>
        <p className="mt-1 text-[11px] leading-6 text-slate-500">
          متن هر گویه را از نسخه‌ای که حق انتشارش را دارید وارد کنید و ذخیره بزنید. متن‌ها فقط روی سرور (مسیر خصوصی) ذخیره می‌شوند.
          تا وقتی هر ۲۶ گویه کامل نباشد، ساخت جلسه والدین ممکن نیست.
        </p>
        <div className="mt-3">
          <AdminActionForm
            action={saveConnersParentItemsAction}
            submitLabel="ذخیره متن گویه‌های والدین"
            pendingLabel="در حال ذخیره…"
            confirmText="متن گویه‌های والدین روی سرور ذخیره می‌شود. ادامه می‌دهید؟"
            buttonClassName={BTN_GHOST}
          >
            <label className={LABEL}>
              دستورالعمل فرم (اختیاری)
              <textarea name="instructions" rows={3} maxLength={3000} defaultValue={parentTexts?.instructions ?? ""} className={INPUT} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 26 }, (_, i) => i + 1).map((n) => (
                <label key={n} className={LABEL}>
                  متن گویهٔ {faNum(n)}
                  <textarea name={`q${n}`} rows={2} maxLength={1000} defaultValue={parentTexts?.items[`q${n}`] ?? ""} className={INPUT} />
                </label>
              ))}
            </div>
          </AdminActionForm>
        </div>
      </section>

      <section className={CARD} aria-label="اسناد مرجع">
        <h2 className="text-sm font-extrabold text-slate-900">اسناد مرجع علمی (مخزن خصوصی)</h2>
        <p className="mt-1 text-[11px] leading-6 text-slate-500">
          راهنما، جداول هنجار و مستندات مجوز فقط در مخزن خصوصی سرور ذخیره می‌شوند و از طریق مسیر دارای مجوز قابل دریافت‌اند؛ هرگز در سایت عمومی منتشر نمی‌شوند.
        </p>
        <div className="mt-3">
          <AdminActionForm action={uploadConnersReferenceAction} submitLabel="بارگذاری سند مرجع" pendingLabel="در حال بارگذاری…" buttonClassName={BTN_GHOST}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={LABEL}>
                فرم مربوط *
                <select name="testSlug" required defaultValue="conners-parent" className={INPUT}>
                  {CONNERS_SLUGS.map((s) => (
                    <option key={s} value={s}>{getTest(s)?.title ?? s}</option>
                  ))}
                </select>
              </label>
              <label className={LABEL}>
                نوع سند
                <select name="kind" defaultValue="MANUAL" className={INPUT}>
                  <option value="MANUAL">راهنمای رسمی</option>
                  <option value="NORMS">جداول هنجار</option>
                  <option value="VALIDATION">مقاله/گزارش اعتبارسنجی</option>
                  <option value="LICENSE">مجوز انتشار</option>
                  <option value="OTHER">سایر</option>
                </select>
              </label>
              <label className={`${LABEL} sm:col-span-2`}>
                عنوان سند *
                <input name="title" required minLength={2} maxLength={160} className={INPUT} />
              </label>
              <label className={`${LABEL} sm:col-span-2`}>
                توضیح (اختیاری)
                <input name="notes" maxLength={1000} className={INPUT} />
              </label>
              <label className={`${LABEL} sm:col-span-2`}>
                فایل (PDF یا تصویر، حداکثر ۲۵ مگابایت) *
                <input name="file" type="file" required accept=".pdf,image/png,image/jpeg,image/webp" className={INPUT} />
              </label>
            </div>
          </AdminActionForm>
        </div>
        {references.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">هنوز سندی بارگذاری نشده است.</p>
        ) : (
          <ul className="mt-4 space-y-2 text-xs">
            {references.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 p-3">
                <div>
                  <p className="font-bold text-slate-800">
                    {r.title} <span className="font-normal text-slate-400">({getTest(r.testSlug)?.code ?? r.testSlug} · {r.kind} · {faDate(r.createdAt)})</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {r.upload?.name ?? "بدون فایل"} · وضعیت مجوز: {r.licenseStatus}
                    {r.upload && (
                      <>
                        {" · "}
                        <Link href={`/api/files/${r.upload.id}`} className="font-bold text-brand-700 hover:underline">
                          دریافت
                        </Link>
                      </>
                    )}
                  </p>
                </div>
                <AdminActionForm
                  action={deleteConnersReferenceAction}
                  hidden={{ id: r.id }}
                  submitLabel="حذف"
                  confirmText="این سند مرجع حذف شود؟"
                  buttonClassName="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                  className=""
                />
            </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
