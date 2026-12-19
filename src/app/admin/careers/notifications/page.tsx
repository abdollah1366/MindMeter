import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminModule } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import {
  NOTIFICATION_STATUS_LABEL,
  NOTIFICATION_TEMPLATE_LABEL,
} from "@/lib/careers/admin";
import { ADMIN_CARD, ADMIN_INPUT, ADMIN_LABEL, fa, faDateTime, parseStoredJson } from "@/lib/careers/admin-ui";
import AdminActionForm from "@/components/admin/careers/AdminActionForm";
import { dispatchCareerNotificationsAction } from "@/server/careers-admin";

export const metadata: Metadata = { title: "صف اعلان‌های همکاری | مدیریت" };
export const dynamic = "force-dynamic";

const STATUSES = ["QUEUED", "SENDING", "SENT", "FAILED", "SKIPPED"] as const;
const STATUS_TONE: Record<string, string> = {
  QUEUED: "bg-sky-50 text-sky-700",
  SENDING: "bg-amber-50 text-amber-800",
  SENT: "bg-emerald-50 text-emerald-700",
  FAILED: "bg-rose-50 text-rose-700",
  SKIPPED: "bg-slate-100 text-slate-600",
};

type PayloadSummary = {
  name?: string;
  positionTitle?: string;
  trackingCode?: string;
  statusLabel?: string;
  note?: string;
};

type Props = { searchParams: Promise<{ status?: string }> };

export default async function AdminCareersNotificationsPage({ searchParams }: Props) {
  await requireAdminModule("careers");
  const sp = await searchParams;
  const statusRaw = (sp.status ?? "").trim().toUpperCase();
  const status = (STATUSES as readonly string[]).includes(statusRaw) ? statusRaw : "";
  const where = status ? { status } : {};
  const smsEnabled = process.env.CAREERS_SMS_SEND === "true";

  const [rows, total, grouped] = await Promise.all([
    db.careerNotification.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      take: 100,
      include: {
        application: {
          select: {
            id: true,
            fullName: true,
            trackingCode: true,
            reference: true,
            position: { select: { title: true } },
          },
        },
      },
    }),
    db.careerNotification.count({ where }),
    db.careerNotification.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const countBy = new Map(grouped.map((g) => [g.status, g._count._all]));
  const allCount = grouped.reduce((sum, g) => sum + g._count._all, 0);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-extrabold text-slate-900">صف اعلان‌های همکاری</h1>
        <p className="mt-1 max-w-4xl text-xs leading-6 text-slate-500">
          پیامک‌های سامانه‌ی همکاری (تأیید ثبت درخواست، کد پیگیری، درخواست مدارک، دعوت مصاحبه و یادآوری، نتیجه، دوره‌ی آزمایشی، تغییر وضعیت و اعلان مدیر) به‌صورت صف‌شده، یکتا (با کلید جلوگیری از تکرار) و دارای وضعیت ارسال ثبت می‌شوند.
        </p>
      </header>

      <section
        className={`rounded-2xl border p-4 ${
          smsEnabled ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-surface"
        }`}
        aria-label="ارسال صف اعلان‌ها"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">پردازش صف ارسال</h2>
            <p className="mt-1 max-w-3xl text-[11px] leading-6 text-slate-600">
              {smsEnabled ? (
                <>
                  <span className="font-extrabold text-amber-900">ارسال واقعی پیامک در این محیط فعال است (CAREERS_SMS_SEND=true).</span>{" "}
                  با تأیید زیر، حداکثر ۲۰ اعلان سررسیده از صف به سرویس پیامک ارسال می‌شود. پیش از اجرا از صحت متن‌ها، شماره‌ها و اعتبار سرویس مطمئن شوید.
                </>
              ) : (
                <>
                  ارسال واقعی پیامک در این محیط <span className="font-extrabold">غیرفعال</span> است (CAREERS_SMS_SEND=false)؛
                  اعلان‌های صف‌شده بدون ارسال واقعی و بدون تغییر وضعیت باقی می‌مانند و هیچ پیامکی برای متقاضیان ارسال نمی‌شود.
                  فعال‌سازی ارسال واقعی نیازمند تأیید صریح مالک و تنظیم متغیر محیطی است.
                </>
              )}
            </p>
          </div>
          <div className="text-end text-[11px] text-slate-500">
            <p>کل اعلان‌ها: <span className="font-extrabold text-slate-800">{fa(allCount)}</span></p>
            <p className="mt-0.5">در صف: <span className="font-extrabold text-sky-700">{fa(countBy.get("QUEUED") ?? 0)}</span></p>
          </div>
        </div>

        <div className="mt-3">
          <AdminActionForm
            action={dispatchCareerNotificationsAction}
            submitLabel="پردازش حداکثر ۲۰ اعلان سررسیده‌ی صف"
            pendingLabel="در حال پردازش…"
            confirmText={
              smsEnabled
                ? "ارسال واقعی پیامک فعال است. با تأیید، اعلان‌های سررسیده‌ی صف به سرویس پیامک ارسال می‌شوند. ادامه می‌دهید؟"
                : "ارسال واقعی پیامک غیرفعال است؛ پردازش صف اثری بر وضعیت اعلان‌ها ندارد. ادامه می‌دهید؟"
            }
            buttonClassName={`rounded-xl px-5 py-2 text-sm font-bold text-white disabled:opacity-60 ${
              smsEnabled ? "bg-amber-600 hover:bg-amber-700" : "bg-brand-600 hover:bg-brand-700"
            }`}
          >
            <label htmlFor="dispatch-confirm" className="flex items-start gap-2 rounded-xl border border-white/60 bg-white/70 p-3 text-[11px] font-bold leading-6 text-slate-700">
              <input id="dispatch-confirm" name="confirm" type="checkbox" value="yes" required className="mt-1" />
              <span>
                تأیید می‌کنم پردازش صف اعلان‌ها را با آگاهی از وضعیت ارسال واقعی ({smsEnabled ? "فعال" : "غیرفعال"}) انجام دهم؛ این اقدام در گزارش حسابرسی ثبت می‌شود.
              </span>
            </label>
          </AdminActionForm>
        </div>
      </section>

      <section className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6" aria-label="شمارش اعلان‌ها بر اساس وضعیت">
        <Link
          href="/admin/careers/notifications"
          className={`rounded-2xl border p-3 text-xs ${
            !status ? "border-brand-300 bg-brand-50/60" : "border-slate-200 bg-white hover:border-brand-200"
          }`}
        >
          <p className="text-slate-500">همه</p>
          <p className="mt-1 text-xl font-extrabold text-slate-800">{fa(allCount)}</p>
        </Link>
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/admin/careers/notifications?status=${s}`}
            className={`rounded-2xl border p-3 text-xs ${
              status === s ? "border-brand-300 bg-brand-50/60" : "border-slate-200 bg-white hover:border-brand-200"
            }`}
          >
            <p className="text-slate-500">{NOTIFICATION_STATUS_LABEL[s]}</p>
            <p className="mt-1 text-xl font-extrabold text-slate-800">{fa(countBy.get(s) ?? 0)}</p>
          </Link>
        ))}
      </section>

      <section className={ADMIN_CARD} aria-label="فهرست اعلان‌ها">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-900">
            {status ? `اعلان‌های «${NOTIFICATION_STATUS_LABEL[status]}»` : "آخرین اعلان‌ها"} ({fa(total)})
          </h2>
          {status && (
            <Link href="/admin/careers/notifications" className="text-xs font-bold text-brand-700 hover:underline">
              نمایش همه‌ی وضعیت‌ها
            </Link>
          )}
        </div>
        {total > rows.length && (
          <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-6 text-amber-900">
            {fa(total)} اعلان یافت شد؛ {fa(rows.length)} اعلان اخیر نمایش داده می‌شود. برای دیدن بقیه از فیلتر وضعیت استفاده کنید.
          </p>
        )}
        {rows.length === 0 ? (
          <p className="mt-3 rounded-xl bg-surface p-4 text-sm text-slate-500">اعلانی مطابق فیلتر پیدا نشد.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[1080px] text-xs">
              <thead className="text-slate-500">
                <tr>
                  <th className="p-2 text-start">قالب / نوع</th>
                  <th className="p-2 text-start">گیرنده</th>
                  <th className="p-2 text-start">درخواست مرتبط</th>
                  <th className="p-2 text-start">وضعیت</th>
                  <th className="p-2 text-start">کلید یکتا (dedupe)</th>
                  <th className="p-2 text-start">زمان برنامه / ثبت</th>
                  <th className="p-2 text-start">ارسال / تلاش</th>
                  <th className="p-2 text-start">خلاصه‌ی محتوا / خطا</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((n) => {
                  const payload = parseStoredJson<PayloadSummary>(n.payloadJson, {});
                  const summaryParts = [
                    payload.positionTitle ? `موقعیت: ${payload.positionTitle}` : "",
                    payload.statusLabel ? `وضعیت: ${payload.statusLabel}` : "",
                    payload.trackingCode ? `کد پیگیری: ${payload.trackingCode}` : "",
                    payload.name ? `نام: ${payload.name}` : "",
                  ].filter(Boolean);
                  return (
                    <tr key={n.id} className="border-t border-slate-100 align-top">
                      <td className="p-2">
                        <p className="font-bold leading-6 text-slate-800">{NOTIFICATION_TEMPLATE_LABEL[n.templateKey] ?? n.templateKey}</p>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          <span dir="ltr" className="font-mono">{n.templateKey}</span> · کانال: {n.channel === "IN_APP" ? "اعلان داخلی" : n.channel}
                        </p>
                      </td>
                      <td className="p-2 leading-6 text-slate-600">
                        <span dir="ltr">{n.recipientPhone ?? "—"}</span>
                        {n.userId && <span className="block text-[10px] text-slate-400">کاربر: <span dir="ltr" className="font-mono">{n.userId.slice(0, 10)}</span></span>}
                      </td>
                      <td className="p-2 leading-6 text-slate-600">
                        {n.application ? (
                          <>
                            <Link href={`/admin/careers/applications/${n.application.id}`} className="font-bold text-brand-700 hover:underline">
                              {n.application.fullName}
                            </Link>
                            <span className="block text-[10px] text-slate-400">
                              {n.application.position?.title ?? "—"} · <span dir="ltr" className="font-mono">{n.application.trackingCode ?? n.application.reference}</span>
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="p-2">
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${STATUS_TONE[n.status] ?? "bg-slate-100 text-slate-600"}`}>
                          {NOTIFICATION_STATUS_LABEL[n.status] ?? n.status}
                        </span>
                      </td>
                      <td dir="ltr" className="max-w-[220px] break-all p-2 text-start font-mono text-[10px] leading-5 text-slate-500">{n.dedupeKey}</td>
                      <td className="whitespace-nowrap p-2 leading-6 text-slate-500">
                        <span className="block">برنامه: {faDateTime(n.scheduledAt)}</span>
                        <span className="block text-[10px] text-slate-400">ثبت: {faDateTime(n.createdAt)}</span>
                      </td>
                      <td className="whitespace-nowrap p-2 leading-6 text-slate-500">
                        <span className="block">{n.sentAt ? faDateTime(n.sentAt) : "—"}</span>
                        <span className="block text-[10px] text-slate-400">تلاش: {fa(n.attempts)}</span>
                      </td>
                      <td className="max-w-[300px] p-2 leading-6 text-slate-600">
                        {summaryParts.length > 0 && <p className="text-[11px] text-slate-600">{summaryParts.join(" · ")}</p>}
                        {payload.note && <p className="mt-0.5 whitespace-pre-wrap break-words text-[11px] text-slate-500">{payload.note}</p>}
                        {n.lastError && (
                          <p role="alert" className="mt-1 rounded-lg bg-rose-50 px-2 py-1 text-[10px] leading-5 text-rose-700">{n.lastError}</p>
                        )}
                        {summaryParts.length === 0 && !payload.note && !n.lastError && <span className="text-slate-400">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="rounded-2xl border border-slate-200 bg-surface p-4 text-[11px] leading-6 text-slate-500" role="note">
        پیام‌ها فقط برای گیرنده‌ی مربوط (متقاضی یا شماره‌ی مدیر) و از قالب‌های از پیش تعیین‌شده ساخته می‌شوند؛ هیچ امتیاز داخلی، تحلیل هوشمند یا یادداشت محرمانه‌ای در متن پیام‌ها قرار نمی‌گیرد. تکرار ارسال با کلید یکتا (dedupeKey) در سطح پایگاه داده جلوگیری می‌شود.
      </p>
    </div>
  );
}
