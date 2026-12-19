import Link from "next/link";
import type { AppDetail } from "@/lib/careers/admin-queries";
import {
  APPLICATION_STATUS_KEYS,
  APPLICATION_STATUS_LABEL,
  isCareerApplicationStatus,
  isTerminalApplicationStatus,
  normalizeApplicationStatus,
  publicStatusFor,
} from "@/lib/careers/status";
import { DATA_REQUEST_STATUS_LABEL } from "@/lib/careers/admin";
import { ADMIN_BTN, ADMIN_BTN_GHOST, ADMIN_CARD, ADMIN_INPUT, ADMIN_LABEL, fa, faDateTime, parseStoredJson } from "@/lib/careers/admin-ui";
import AdminActionForm from "@/components/admin/careers/AdminActionForm";
import { addAdminNoteAction, transitionApplicationStatusAction } from "@/server/careers-admin";
import {
  handleDataRequestAction,
  inviteTalentToApplyAction,
  logTalentContactAction,
  removeTalentPoolAction,
  updateTalentPoolTagsAction,
} from "@/server/careers-admin-pool";

const CONTACT_CHANNEL_LABEL: Record<string, string> = {
  SMS: "پیامک",
  PHONE: "تماس تلفنی",
  EMAIL: "ایمیل",
  IN_PERSON: "جلسه‌ی حضوری",
  OTHER: "سایر",
};

const DATA_REQUEST_TYPE_LABEL: Record<string, string> = {
  CORRECTION: "اصلاح داده",
  DELETION: "حذف داده",
};

type Props = {
  app: AppDetail;
  acceptingPositions: { id: string; title: string; slug: string }[];
};

/**
 * بخش‌های مدیریتی درخواست: تغییر وضعیت و تاریخچه، یادداشت داخلی، بانک استعدادها و درخواست‌های داده.
 */
export default function CareerDetailProcess({ app, acceptingPositions }: Props) {
  const currentStatus = normalizeApplicationStatus(app.status);
  const now = new Date();
  const pool = app.careerTalentPool;
  const poolExpired = Boolean(pool && pool.retentionExpiresAt.getTime() <= now.getTime());
  const poolSkills = parseStoredJson<string[]>(pool?.skillsJson, []);
  const poolTags = parseStoredJson<string[]>(pool?.tagsJson, []);
  const activeTalentConsent = app.careerConsents.some((c) => c.type === "TALENT_POOL" && c.granted && !c.revokedAt);
  const nextStatuses = APPLICATION_STATUS_KEYS.filter((k) => k !== "DRAFT" && k !== currentStatus);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-2">
        {/* ───────────────────────────── تغییر وضعیت ───────────────────────────── */}
        <section className={ADMIN_CARD} aria-label="تغییر وضعیت درخواست">
          <h2 className="text-base font-extrabold text-slate-900">تغییر وضعیت و تاریخچه‌ی کامل</h2>
          <p className="mt-1 text-[11px] leading-6 text-slate-500">
            وضعیت فعلی داخلی: <span className="font-bold text-slate-700">{APPLICATION_STATUS_LABEL[currentStatus]}</span>
            {currentStatus !== app.status && ` (مقدار خام قدیمی: ${app.status})`}
            {" · "}نمایش به متقاضی: {publicStatusFor(app.status).label}
          </p>
          <p className="mt-1 text-[11px] leading-6 text-slate-500">
            هر تغییر وضعیت با زمان، مدیر و توضیح در تاریخچه ثبت می‌شود و برای وضعیت‌های قابل اطلاع، پیامک در صف اعلان‌ها قرار می‌گیرد. هیچ تغییری بر اساس امتیاز به‌صورت خودکار انجام نمی‌شود.
          </p>
          <div className="mt-3">
            <AdminActionForm
              action={transitionApplicationStatusAction}
              hidden={{ applicationId: app.id }}
              submitLabel="ثبت تغییر وضعیت"
              pendingLabel="در حال ثبت…"
              buttonClassName={ADMIN_BTN}
            >
              <div>
                <label htmlFor="transition-to" className={ADMIN_LABEL}>وضعیت جدید</label>
                <select id="transition-to" name="toStatus" defaultValue="" required className={ADMIN_INPUT}>
                  <option value="" disabled>انتخاب وضعیت جدید…</option>
                  {nextStatuses.map((k) => (
                    <option key={k} value={k}>
                      {APPLICATION_STATUS_LABEL[k]}
                      {k === "TALENT_BANK" && !activeTalentConsent ? " — نیازمند رضایت فعال بانک استعدادها" : ""}
                      {isTerminalApplicationStatus(k) && k !== "TALENT_BANK" ? " — وضعیت پایانی" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="transition-note" className={ADMIN_LABEL}>توضیح مستند تغییر (۵ تا ۲۰۰۰ نویسه؛ برای «رد» حداقل ۱۰ نویسه)</label>
                <textarea
                  id="transition-note"
                  name="note"
                  rows={3}
                  minLength={5}
                  maxLength={2000}
                  required
                  placeholder="مبتنی بر شواهد چندگانه و بررسی انسانی؛ امتیاز خودکار به‌تنهایی مبنای رد نیست."
                  className={ADMIN_INPUT}
                />
              </div>
              <p className="text-[11px] leading-6 text-slate-500">
                انتقال به «بانک استعدادها» فقط با رضایت فعال و جداگانه‌ی متقاضی ممکن است و توضیح آن برای متقاضی ارسال نمی‌شود؛ سایر توضیحات در پرتال متقاضی قابل مشاهده است.
              </p>
            </AdminActionForm>
          </div>

          <div className="mt-4">
            <h3 className="text-sm font-extrabold text-slate-800">تاریخچه‌ی وضعیت</h3>
            {app.careerStatusHistory.length === 0 ? (
              <p className="mt-2 text-xs text-slate-400">تاریخچه‌ای ثبت نشده است.</p>
            ) : (
              <ol className="mt-2 space-y-2 text-[11px]">
                {app.careerStatusHistory.map((h) => (
                  <li key={h.id} className="rounded-xl border border-slate-100 bg-surface/60 p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-700">
                        {h.fromStatus && isCareerApplicationStatus(h.fromStatus) ? `${APPLICATION_STATUS_LABEL[h.fromStatus]} ← ` : ""}
                        {isCareerApplicationStatus(h.toStatus) ? APPLICATION_STATUS_LABEL[h.toStatus] : h.toStatus}
                      </span>
                      <span className="flex flex-wrap gap-1">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${h.visibleToApplicant ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>
                          {h.visibleToApplicant ? "قابل مشاهده برای متقاضی" : "یادداشت داخلی"}
                        </span>
                      </span>
                    </div>
                    <p className="mt-1 leading-5 text-slate-600">{h.note || "بدون توضیح"}</p>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {faDateTime(h.createdAt)} · {h.changedByName || "سامانه"}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>

        {/* ───────────────────────────── یادداشت داخلی ───────────────────────────── */}
        <div className="space-y-5">
          <section className={ADMIN_CARD} aria-label="یادداشت‌های داخلی مدیر">
            <h2 className="text-base font-extrabold text-slate-900">یادداشت‌های داخلی مدیر</h2>
            <p className="mt-1 text-[11px] leading-6 text-slate-500">این یادداشت‌ها محرمانه‌اند و هرگز به متقاضی نمایش داده نمی‌شوند.</p>
            <div className="mt-3">
              <AdminActionForm
                action={addAdminNoteAction}
                hidden={{ applicationId: app.id }}
                submitLabel="ثبت یادداشت داخلی"
                pendingLabel="در حال ثبت…"
                buttonClassName={ADMIN_BTN}
              >
                <div>
                  <label htmlFor="admin-note" className={ADMIN_LABEL}>متن یادداشت (۳ تا 2000 نویسه)</label>
                  <textarea id="admin-note" name="note" rows={3} minLength={3} maxLength={2000} required className={ADMIN_INPUT} />
                </div>
              </AdminActionForm>
            </div>
            {app.careerAdminNotes.length > 0 && (
              <ul className="mt-4 space-y-2 text-xs">
                {app.careerAdminNotes.map((n) => (
                  <li key={n.id} className="rounded-xl border border-slate-100 bg-surface/60 p-3">
                    <p className="whitespace-pre-wrap break-words leading-6 text-slate-700">{n.note}</p>
                    <p className="mt-1 text-[10px] text-slate-400">{n.authorName} · {faDateTime(n.createdAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* ───────────────────────────── بانک استعدادها ───────────────────────────── */}
          <section className={ADMIN_CARD} aria-label="وضعیت بانک استعدادها">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">بانک استعدادها</h2>
                <p className="mt-1 text-[11px] leading-6 text-slate-500">
                  عضویت در بانک استعدادها نیازمند رضایت جداگانه و فعال است؛ درخواست‌های فرم قدیمی بدون رضایت دیجیتال قابل انتقال به بانک نیستند.
                </p>
              </div>
              <Link href="/admin/careers/talent-pool" className="text-xs font-bold text-brand-700 hover:underline">
                مدیریت بانک استعدادها
              </Link>
            </div>

            {!pool ? (
              <p className="mt-3 rounded-xl bg-surface p-3 text-[11px] leading-6 text-slate-500">
                این متقاضی در بانک استعدادها نیست.
                {activeTalentConsent
                  ? " رضایت فعال بانک استعدادها ثبت شده است؛ با تغییر وضعیت به «بانک استعدادها» رکورد بانک ساخته یا تازه‌سازی می‌شود."
                  : " رضایت فعال بانک استعدادها برای این متقاضی ثبت نشده است."}
              </p>
            ) : (
              <>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className={`rounded-full px-2.5 py-0.5 font-bold ${pool.active && !poolExpired ? "bg-emerald-50 text-emerald-700" : pool.active && poolExpired ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
                    {pool.active && !poolExpired ? "فعال در بانک استعدادها" : pool.active && poolExpired ? "منقضی‌شده (نیازمند غیرفعال‌سازی)" : "غیرفعال"}
                  </span>
                  {pool.removedAt && <span className="text-slate-500">خروج/غیرفعال‌سازی: {faDateTime(pool.removedAt)}</span>}
                </div>
                <dl className="mt-3 grid gap-2 text-[11px] sm:grid-cols-2">
                  <div className="rounded-xl bg-surface p-2.5">
                    <dt className="text-slate-500">زمان ثبت رضایت</dt>
                    <dd className="mt-0.5 font-bold text-slate-700">{faDateTime(pool.consentAt)}</dd>
                  </div>
                  <div className="rounded-xl bg-surface p-2.5">
                    <dt className="text-slate-500">انقضای مدت نگهداری</dt>
                    <dd className="mt-0.5 font-bold text-slate-700">{faDateTime(pool.retentionExpiresAt)}</dd>
                  </div>
                </dl>
                <div className="mt-2 text-[11px] leading-6 text-slate-600">
                  <span className="font-bold text-slate-700">مهارت‌ها: </span>
                  {poolSkills.length ? poolSkills.join("، ") : "ثبت نشده"}
                </div>
                <div className="mt-1 text-[11px] leading-6 text-slate-600">
                  <span className="font-bold text-slate-700">برچسب‌ها: </span>
                  {poolTags.length ? poolTags.join("، ") : "بدون برچسب"}
                </div>

                <div className="mt-3 space-y-3">
                  <details className="rounded-xl border border-slate-100 p-3" open={poolTags.length === 0}>
                    <summary className="cursor-pointer text-xs font-extrabold text-slate-700">ویرایش برچسب‌های مهارتی/تخصصی</summary>
                    <div className="mt-2">
                      <AdminActionForm
                        action={updateTalentPoolTagsAction}
                        hidden={{ poolId: pool.id }}
                        submitLabel="ذخیره‌ی برچسب‌ها"
                        pendingLabel="در حال ذخیره…"
                        buttonClassName={ADMIN_BTN}
                      >
                        <div>
                          <label htmlFor="pool-tags" className={ADMIN_LABEL}>برچسب‌ها با ویرگول جدا شوند (حداکثر ۲۰ برچسب)</label>
                          <input id="pool-tags" name="tags" type="text" defaultValue={poolTags.join("، ")} className={ADMIN_INPUT} />
                        </div>
                      </AdminActionForm>
                    </div>
                  </details>

                  <details className="rounded-xl border border-slate-100 p-3">
                    <summary className="cursor-pointer text-xs font-extrabold text-slate-700">ثبت سابقه‌ی تماس / ارتباط</summary>
                    <div className="mt-2">
                      <AdminActionForm
                        action={logTalentContactAction}
                        hidden={{ poolId: pool.id }}
                        submitLabel="ثبت سابقه‌ی تماس"
                        pendingLabel="در حال ثبت…"
                        buttonClassName={ADMIN_BTN}
                      >
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div>
                            <label htmlFor="contact-channel" className={ADMIN_LABEL}>کانال ارتباط</label>
                            <select id="contact-channel" name="channel" defaultValue="SMS" className={ADMIN_INPUT}>
                              {Object.entries(CONTACT_CHANNEL_LABEL).map(([k, label]) => (
                                <option key={k} value={k}>{label}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label htmlFor="contact-subject" className={ADMIN_LABEL}>موضوع (۲ تا ۱۶۰ نویسه)</label>
                            <input id="contact-subject" name="subject" type="text" minLength={2} maxLength={160} required className={ADMIN_INPUT} />
                          </div>
                          <div className="sm:col-span-2">
                            <label htmlFor="contact-note" className={ADMIN_LABEL}>توضیح (اختیاری، تا ۱۰۰۰ نویسه)</label>
                            <textarea id="contact-note" name="note" rows={2} maxLength={1000} className={ADMIN_INPUT} />
                          </div>
                        </div>
                      </AdminActionForm>
                    </div>
                  </details>

                  <details className="rounded-xl border border-slate-100 p-3">
                    <summary className="cursor-pointer text-xs font-extrabold text-slate-700">دعوت به درخواست در موقعیت پذیرای درخواست</summary>
                    <div className="mt-2">
                      {!pool.active || pool.removedAt || poolExpired ? (
                        <p className="rounded-xl bg-surface p-3 text-[11px] leading-6 text-slate-500">فقط برای رکورد فعال و غیرمنقضی بانک استعدادها امکان دعوت وجود دارد.</p>
                      ) : acceptingPositions.length === 0 ? (
                        <p className="rounded-xl bg-surface p-3 text-[11px] leading-6 text-slate-500">هیچ موقعیت پذیرای درخواستی (در حال جذب یا ظرفیت محدود و فعال) وجود ندارد.</p>
                      ) : (
                        <AdminActionForm
                          action={inviteTalentToApplyAction}
                          hidden={{ poolId: pool.id }}
                          submitLabel="ثبت دعوت‌نامه در صف ارسال"
                          pendingLabel="در حال ثبت…"
                          buttonClassName={ADMIN_BTN}
                        >
                          <div>
                            <label htmlFor="invite-position" className={ADMIN_LABEL}>موقعیت مقصد</label>
                            <select id="invite-position" name="positionId" defaultValue="" required className={ADMIN_INPUT}>
                              <option value="" disabled>انتخاب موقعیت…</option>
                              {acceptingPositions.map((p) => (
                                <option key={p.id} value={p.id}>{p.title}</option>
                              ))}
                            </select>
                            <p className="mt-1 text-[11px] leading-5 text-slate-500">برای هر رکورد، هر موقعیت و هر روز فقط یک دعوت ثبت می‌شود (کلید یکتا).</p>
                          </div>
                        </AdminActionForm>
                      )}
                    </div>
                  </details>

                  <details className="rounded-xl border border-rose-100 bg-rose-50/40 p-3">
                    <summary className="cursor-pointer text-xs font-extrabold text-rose-800">خروج دستی از بانک استعدادها</summary>
                    <div className="mt-2">
                      <AdminActionForm
                        action={removeTalentPoolAction}
                        hidden={{ poolId: pool.id }}
                        submitLabel="خروج از بانک استعدادها و لغو رضایت"
                        pendingLabel="در حال ثبت…"
                        confirmText="رکورد غیرفعال و رضایت بانک استعدادها لغو می‌شود. ادامه می‌دهید؟"
                        buttonClassName="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                      >
                        <div>
                          <label htmlFor="pool-remove-note" className={ADMIN_LABEL}>توضیح خروج (اختیاری، تا ۵۰۰ نویسه)</label>
                          <input id="pool-remove-note" name="note" type="text" maxLength={500} className={ADMIN_INPUT} />
                          <p className="mt-1 text-[11px] leading-5 text-slate-500">با خروج، رضایت‌های فعال بانک استعدادها لغو و سابقه‌ی خروج ثبت می‌شود.</p>
                        </div>
                      </AdminActionForm>
                    </div>
                  </details>
                </div>

                {pool.contacts.length > 0 && (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-[11px]">
                      <thead className="text-slate-500">
                        <tr>
                          <th className="p-1.5 text-start">زمان</th>
                          <th className="p-1.5 text-start">مدیر</th>
                          <th className="p-1.5 text-start">کانال</th>
                          <th className="p-1.5 text-start">موضوع</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pool.contacts.slice(0, 8).map((ct) => (
                          <tr key={ct.id} className="border-t border-slate-100 align-top">
                            <td className="whitespace-nowrap p-1.5 text-slate-500">{faDateTime(ct.createdAt)}</td>
                            <td className="p-1.5 text-slate-600">{ct.adminName}</td>
                            <td className="whitespace-nowrap p-1.5 text-slate-600">{CONTACT_CHANNEL_LABEL[ct.channel] ?? ct.channel}</td>
                            <td className="p-1.5 leading-5 text-slate-600">
                              <span className="font-bold">{ct.subject}</span>
                              {ct.note && <p className="text-slate-500">{ct.note}</p>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      {/* ───────────────────────────── درخواست‌های داده ───────────────────────────── */}
      <section className={ADMIN_CARD} aria-label="درخواست‌های اصلاح یا حذف داده">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">درخواست‌های اصلاح / حذف داده‌ی مرتبط با این درخواست</h2>
            <p className="mt-1 text-[11px] leading-6 text-slate-500">
              درخواست‌های متقاضی درباره‌ی اصلاح یا حذف داده‌ها. «حذف داده» پس از تأیید مدیر به‌صورت واقعی اجرا و داده‌های متقاضی ناشناس‌سازی/پاک‌سازی می‌شود؛ این اقدام قابل بازگشت نیست.
            </p>
          </div>
          <Link href="/admin/careers/data-requests" className="text-xs font-bold text-brand-700 hover:underline">
            همه‌ی درخواست‌های داده
          </Link>
        </div>
        {app.careerDataRequests.length === 0 ? (
          <p className="mt-3 rounded-xl bg-surface p-3 text-xs text-slate-500">درخواست داده‌ای برای این درخواست ثبت نشده است.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {app.careerDataRequests.map((req) => {
              const final = req.status === "DONE" || req.status === "REJECTED";
              return (
                <article key={req.id} className="rounded-2xl border border-slate-100 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-extrabold text-slate-800">
                      {DATA_REQUEST_TYPE_LABEL[req.type] ?? req.type}
                      <span className="ms-2 text-[10px] font-bold text-slate-400">{faDateTime(req.createdAt)}</span>
                    </p>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${req.status === "DONE" ? "bg-emerald-50 text-emerald-700" : req.status === "REJECTED" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-800"}`}>
                      {DATA_REQUEST_STATUS_LABEL[req.status] ?? req.status}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words leading-6 text-slate-600">
                    <span className="font-bold text-slate-700">شرح درخواست: </span>
                    {req.details}
                  </p>
                  {req.resolutionNote && (
                    <p className="mt-1 whitespace-pre-wrap break-words leading-6 text-slate-600">
                      <span className="font-bold text-slate-700">نتیجه / توضیح مدیر: </span>
                      {req.resolutionNote}
                    </p>
                  )}
                  {!final && (
                    <details className="mt-2 rounded-xl border border-slate-100 p-3">
                      <summary className="cursor-pointer font-extrabold text-slate-700">رسیدگی به این درخواست</summary>
                      <div className="mt-2">
                        <AdminActionForm
                          action={handleDataRequestAction}
                          hidden={{ requestId: req.id }}
                          submitLabel="ثبت اقدام"
                          pendingLabel="در حال ثبت…"
                          confirmText={
                            req.type === "DELETION"
                              ? "در صورت انتخاب «انجام‌شده»، داده‌های متقاضی واقعاً حذف/ناشناس‌سازی می‌شود و قابل بازگشت نیست. مطمئن هستید؟"
                              : "نتیجه‌ی رسیدگی به درخواست داده ثبت و به متقاضی اطلاع داده می‌شود. ادامه می‌دهید؟"
                          }
                          buttonClassName={ADMIN_BTN}
                        >
                          <div className="grid gap-2 sm:grid-cols-[200px_1fr]">
                            <div>
                              <label htmlFor={`dr-status-${req.id}`} className={ADMIN_LABEL}>اقدام / وضعیت</label>
                              <select id={`dr-status-${req.id}`} name="status" defaultValue="IN_REVIEW" required className={ADMIN_INPUT}>
                                <option value="IN_REVIEW">{DATA_REQUEST_STATUS_LABEL.IN_REVIEW}</option>
                                <option value="DONE">
                                  {DATA_REQUEST_STATUS_LABEL.DONE}
                                  {req.type === "DELETION" ? " — اجرای واقعی حذف داده" : ""}
                                </option>
                                <option value="REJECTED">{DATA_REQUEST_STATUS_LABEL.REJECTED}</option>
                              </select>
                            </div>
                            <div>
                              <label htmlFor={`dr-note-${req.id}`} className={ADMIN_LABEL}>توضیح اقدام (۵ تا ۲۰۰۰ نویسه)</label>
                              <textarea id={`dr-note-${req.id}`} name="resolutionNote" rows={2} minLength={5} maxLength={2000} required className={ADMIN_INPUT} />
                            </div>
                          </div>
                          {req.type === "DELETION" && (
                            <p className="text-[11px] font-bold leading-6 text-rose-700">
                              هشدار: انتخاب «انجام‌شده» برای درخواست حذف داده، پرونده‌ها، پاسخ‌ها، پیوست‌ها، پیش‌نویس‌ها و بانک استعدادهای متقاضی را پاک‌سازی/ناشناس‌سازی می‌کند و قابل بازگشت نیست.
                            </p>
                          )}
                        </AdminActionForm>
                      </div>
                    </details>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-surface p-4 text-[11px] leading-6 text-slate-500" aria-label="یادداشت امنیتی و حریم خصوصی">
        <h2 className="text-xs font-extrabold text-slate-700">یادداشت محرمانگی و حسابرسی</h2>
        <p className="mt-1">
          تمام امتیازها، تحلیل‌های هوشمند، یادداشت‌های مدیر، نتایج مصاحبه و دوره‌ی آزمایشی داخلی و محرمانه‌اند و در پرتال متقاضی یا APIهای عمومی نمایش داده نمی‌شوند. دسترسی به این صفحه، تغییر وضعیت‌ها، امتیازهای دستی، خروجی‌ها و مشاهده‌ی فایل‌های خصوصی در گزارش‌های حسابرسی ثبت می‌شود. دسترسی فقط برای دارندگان ماژول «فرصت‌های همکاری» (ادمین یا منشی مجاز) امکان‌پذیر است.
        </p>
      </section>
    </div>
  );
}
