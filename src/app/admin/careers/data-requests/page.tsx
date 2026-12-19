import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminModule } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { DATA_REQUEST_STATUS_LABEL } from "@/lib/careers/admin";
import { ADMIN_BTN, ADMIN_CARD, ADMIN_INPUT, ADMIN_LABEL, fa, faDateTime } from "@/lib/careers/admin-ui";
import AdminActionForm from "@/components/admin/careers/AdminActionForm";
import { handleDataRequestAction } from "@/server/careers-admin-pool";

export const metadata: Metadata = { title: "درخواست‌های اصلاح/حذف داده | مدیریت همکاری" };
export const dynamic = "force-dynamic";

const TYPE_LABEL: Record<string, string> = {
  CORRECTION: "اصلاح داده",
  DELETION: "حذف داده",
};

const STATUS_OPTIONS = ["PENDING", "IN_REVIEW", "DONE", "REJECTED"] as const;

const STATUS_TONE: Record<string, string> = {
  PENDING: "bg-sky-50 text-sky-700",
  IN_REVIEW: "bg-amber-50 text-amber-800",
  DONE: "bg-emerald-50 text-emerald-700",
  REJECTED: "bg-slate-100 text-slate-600",
};

type Props = { searchParams: Promise<{ status?: string }> };

export default async function AdminCareersDataRequestsPage({ searchParams }: Props) {
  await requireAdminModule("careers");
  const sp = await searchParams;
  const statusRaw = (sp.status ?? "").trim().toUpperCase();
  const status = (STATUS_OPTIONS as readonly string[]).includes(statusRaw) ? statusRaw : "";
  const where: Prisma.CareerDataRequestWhereInput = status ? { status } : {};

  const [requests, total, grouped] = await Promise.all([
    db.careerDataRequest.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 150,
      include: {
        user: { select: { id: true, phone: true, firstName: true, lastName: true, username: true } },
        application: {
          select: {
            id: true,
            fullName: true,
            trackingCode: true,
            reference: true,
            source: true,
            position: { select: { title: true } },
          },
        },
      },
    }),
    db.careerDataRequest.count({ where }),
    db.careerDataRequest.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const countBy = new Map(grouped.map((g) => [g.status, g._count._all]));
  const allCount = grouped.reduce((sum, g) => sum + g._count._all, 0);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-extrabold text-slate-900">درخواست‌های اصلاح / حذف داده</h1>
        <p className="mt-1 max-w-4xl text-xs leading-6 text-slate-500">
          متقاضیان از پرتال همکاری می‌توانند اصلاح یا حذف داده‌های خود را درخواست کنند. رسیدگی به هر درخواست با ثبت توضیح و زمان انجام می‌شود.
          برای درخواست‌های «حذف داده»، انتخاب وضعیت «انجام‌شده» داده‌های قابل‌شناسایی متقاضی (پروفایل، پاسخ‌ها، پیوست‌ها، پیش‌نویس‌ها و بانک استعدادها) را
          به‌صورت واقعی پاک‌سازی/ناشناس‌سازی می‌کند؛ این اقدام قابل بازگشت نیست و نیازمند تأیید صریح است. برای «اصلاح داده» نتیجه‌ی رسیدگی ثبت و به متقاضی اطلاع داده می‌شود.
        </p>
      </header>

      <section className="grid gap-2 sm:grid-cols-3 xl:grid-cols-5" aria-label="شمارش درخواست‌های داده بر اساس وضعیت">
        <Link
          href="/admin/careers/data-requests"
          className={`rounded-2xl border p-3 text-xs ${
            !status ? "border-brand-300 bg-brand-50/60" : "border-slate-200 bg-white hover:border-brand-200"
          }`}
        >
          <p className="text-slate-500">همه</p>
          <p className="mt-1 text-xl font-extrabold text-slate-800">{fa(allCount)}</p>
        </Link>
        {STATUS_OPTIONS.map((s) => (
          <Link
            key={s}
            href={`/admin/careers/data-requests?status=${s}`}
            className={`rounded-2xl border p-3 text-xs ${
              status === s ? "border-brand-300 bg-brand-50/60" : "border-slate-200 bg-white hover:border-brand-200"
            }`}
          >
            <p className="text-slate-500">{DATA_REQUEST_STATUS_LABEL[s] ?? s}</p>
            <p className="mt-1 text-xl font-extrabold text-slate-800">{fa(countBy.get(s) ?? 0)}</p>
          </Link>
        ))}
      </section>

      {requests.length === 0 ? (
        <section className={`${ADMIN_CARD} text-sm text-slate-500`} aria-label="فهرست درخواست‌های داده">
          درخواستی مطابق فیلتر پیدا نشد.
        </section>
      ) : (
        <div className="space-y-4">
          {total > requests.length && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-6 text-amber-900">
              {fa(total)} درخواست یافت شد؛ {fa(requests.length)} درخواست نخست نمایش داده می‌شود. برای دیدن بقیه از فیلتر وضعیت استفاده کنید.
            </p>
          )}
          {requests.map((req) => {
            const final = req.status === "DONE" || req.status === "REJECTED";
            const userName = `${req.user.firstName ?? ""} ${req.user.lastName ?? ""}`.trim() || req.user.username || "کاربر";
            return (
              <article key={req.id} className={ADMIN_CARD} aria-label={`درخواست ${TYPE_LABEL[req.type] ?? req.type}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-extrabold text-slate-900">
                      {TYPE_LABEL[req.type] ?? req.type}
                      <span className="ms-2 text-[11px] font-normal text-slate-400">ثبت: {faDateTime(req.createdAt)}</span>
                      {req.updatedAt.getTime() - req.createdAt.getTime() > 60_000 && (
                        <span className="ms-2 text-[11px] font-normal text-slate-400">آخرین به‌روزرسانی: {faDateTime(req.updatedAt)}</span>
                      )}
                    </p>
                    <p className="mt-1 text-[11px] leading-6 text-slate-600">
                      کاربر: <span className="font-bold text-slate-800">{userName}</span> ·{" "}
                      <span dir="ltr">{req.user.phone ?? "—"}</span> · شناسه‌ی کاربر:{" "}
                      <span dir="ltr" className="font-mono text-[10px]">{req.user.id}</span>
                    </p>
                    <p className="mt-0.5 text-[11px] leading-6 text-slate-600">
                      {req.application ? (
                        <>
                          درخواست مرتبط:{" "}
                          {req.application.source === "LEGACY" ? (
                            <Link href={`/admin/applications/${req.application.id}`} className="font-bold text-brand-700 hover:underline">
                              {req.application.fullName}
                            </Link>
                          ) : (
                            <Link href={`/admin/careers/applications/${req.application.id}`} className="font-bold text-brand-700 hover:underline">
                              {req.application.fullName}
                            </Link>
                          )}
                          {" — "}
                          {req.application.position?.title ?? "—"} ·{" "}
                          <span dir="ltr" className="font-mono text-[10px]">{req.application.trackingCode ?? req.application.reference}</span>
                          {req.application.source === "LEGACY" && <span className="ms-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">رکورد فرم قدیمی</span>}
                        </>
                      ) : (
                        <span className="text-slate-400">بدون درخواست همکاری مشخص (سطح حساب کاربری)</span>
                      )}
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-[10px] font-bold ${STATUS_TONE[req.status] ?? "bg-slate-100 text-slate-600"}`}>
                    {DATA_REQUEST_STATUS_LABEL[req.status] ?? req.status}
                  </span>
                </div>

                <div className="mt-3 grid gap-2 text-xs md:grid-cols-2">
                  <div className="rounded-xl bg-surface p-3">
                    <p className="font-bold text-slate-700">شرح درخواست متقاضی</p>
                    <p className="mt-1 whitespace-pre-wrap break-words leading-6 text-slate-600">{req.details || "—"}</p>
                  </div>
                  <div className="rounded-xl bg-surface p-3">
                    <p className="font-bold text-slate-700">نتیجه / توضیح رسیدگی</p>
                    <p className="mt-1 whitespace-pre-wrap break-words leading-6 text-slate-600">{req.resolutionNote || "هنوز ثبت نشده است."}</p>
                    {req.handledById && (
                      <p className="mt-1 text-[10px] text-slate-400">
                        رسیدگی‌کننده: <span dir="ltr" className="font-mono">{req.handledById}</span>
                      </p>
                    )}
                  </div>
                </div>

                {!final && (
                  <details className="mt-3 rounded-xl border border-slate-100 p-3" open={req.type === "DELETION"}>
                    <summary className="cursor-pointer text-xs font-extrabold text-slate-700">رسیدگی به این درخواست</summary>
                    <div className="mt-3">
                      <AdminActionForm
                        action={handleDataRequestAction}
                        hidden={{ requestId: req.id }}
                        submitLabel="ثبت اقدام و اطلاع‌رسانی"
                        pendingLabel="در حال ثبت…"
                        confirmText={
                          req.type === "DELETION"
                            ? "اگر وضعیت «انجام‌شده» را انتخاب کرده باشید، داده‌های قابل‌شناسایی متقاضی واقعاً حذف/ناشناس‌سازی می‌شود و قابل بازگشت نیست. ادامه می‌دهید؟"
                            : "نتیجه‌ی رسیدگی ثبت و به متقاضی اطلاع داده می‌شود. ادامه می‌دهید؟"
                        }
                        buttonClassName={ADMIN_BTN}
                      >
                        <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
                          <div>
                            <label htmlFor={`dr-status-${req.id}`} className={ADMIN_LABEL}>اقدام / وضعیت جدید</label>
                            <select id={`dr-status-${req.id}`} name="status" defaultValue="IN_REVIEW" required className={ADMIN_INPUT}>
                              <option value="IN_REVIEW">{DATA_REQUEST_STATUS_LABEL.IN_REVIEW} (در حال بررسی)</option>
                              <option value="DONE">
                                {DATA_REQUEST_STATUS_LABEL.DONE}
                                {req.type === "DELETION" ? " — اجرای واقعی حذف/ناشناس‌سازی داده" : " — اصلاح انجام شد"}
                              </option>
                              <option value="REJECTED">{DATA_REQUEST_STATUS_LABEL.REJECTED}</option>
                            </select>
                          </div>
                          <div>
                            <label htmlFor={`dr-note-${req.id}`} className={ADMIN_LABEL}>توضیح اقدام / نتیجه (۵ تا ۲۰۰۰ نویسه)</label>
                            <textarea
                              id={`dr-note-${req.id}`}
                              name="resolutionNote"
                              rows={3}
                              minLength={5}
                              maxLength={2000}
                              required
                              placeholder="مثلاً: شماره تماس و نام در پروفایل اصلاح شد و به متقاضی اطلاع داده شد."
                              className={ADMIN_INPUT}
                            />
                          </div>
                        </div>
                        {req.type === "DELETION" && (
                          <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-[11px] font-bold leading-6 text-rose-800">
                            هشدار حذف داده: با انتخاب «انجام‌شده»، پروفایل همکاری، پاسخ‌های فرم، تحلیل‌ها، پیوست‌ها و فایل صوتی، پیش‌نویس‌ها و عضویت در بانک استعدادهای این کاربر پاک‌سازی/ناشناس‌سازی می‌شوند.
                            رکورد درخواست‌های همکاری برای الزامات حسابرسی به‌صورت ناشناس باقی می‌ماند؛ درخواست‌های داده‌ی در جریان دیگر کاربر نیز بررسی می‌شوند. این اقدام قابل بازگشت نیست.
                          </p>
                        )}
                        <p className="text-[11px] leading-6 text-slate-500">
                          با ثبت نتیجه، یک پیام اطلاع‌رسانی یکتا در صف اعلان‌ها قرار می‌گیرد؛ ارسال واقعی پیامک تابع فعال بودن مجوز ارسال سازمان است.
                        </p>
                      </AdminActionForm>
                    </div>
                  </details>
                )}
                {final && (
                  <p className="mt-3 rounded-xl bg-surface p-3 text-[11px] leading-6 text-slate-500">
                    این درخواست نهایی شده است؛ تغییر بیشتری روی آن اعمال نمی‌شود و سوابق رسیدگی در گزارش‌های حسابرسی باقی می‌ماند.
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      <p className="rounded-2xl border border-slate-200 bg-surface p-4 text-[11px] leading-6 text-slate-500" role="note">
        دسترسی به این صفحه فقط برای دارندگان ماژول «فرصت‌های همکاری» ممکن است و اقدامات رسیدگی (شامل حذف داده) در گزارش‌های حسابرسی با شناسه‌ی مدیر و زمان ثبت می‌شود.
      </p>
    </div>
  );
}
