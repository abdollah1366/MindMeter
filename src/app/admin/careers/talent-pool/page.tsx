import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdminModule } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { TALENT_POOL_LIST_INCLUDE } from "@/lib/careers/admin-queries";
import { ADMIN_BTN, ADMIN_CARD, ADMIN_INPUT, ADMIN_LABEL, fa, faDateTime, parseStoredJson } from "@/lib/careers/admin-ui";
import { getTalentPoolRetentionDays } from "@/lib/careers/admin.server";
import AdminActionForm from "@/components/admin/careers/AdminActionForm";
import {
  expireTalentPoolsAction,
  inviteTalentToApplyAction,
  logTalentContactAction,
  removeTalentPoolAction,
  updateTalentPoolTagsAction,
} from "@/server/careers-admin-pool";

export const metadata: Metadata = { title: "بانک استعدادها | مدیریت همکاری" };
export const dynamic = "force-dynamic";

const CONTACT_CHANNEL_LABEL: Record<string, string> = {
  SMS: "پیامک",
  PHONE: "تماس تلفنی",
  EMAIL: "ایمیل",
  IN_PERSON: "جلسه‌ی حضوری",
  OTHER: "سایر",
};

type Props = { searchParams: Promise<{ q?: string; state?: string }> };

function poolStateLabel(p: { active: boolean; retentionExpiresAt: Date; removedAt: Date | null }, now: number): { label: string; cls: string } {
  if (!p.active) return { label: p.removedAt ? "خارج‌شده / غیرفعال" : "غیرفعال", cls: "bg-slate-100 text-slate-600" };
  if (p.retentionExpiresAt.getTime() <= now) return { label: "منقضی‌شده (نیازمند غیرفعال‌سازی)", cls: "bg-amber-50 text-amber-800" };
  return { label: "فعال", cls: "bg-emerald-50 text-emerald-700" };
}

export default async function AdminCareersTalentPoolPage({ searchParams }: Props) {
  await requireAdminModule("careers");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const stateRaw = (sp.state ?? "active").trim();
  const state = ["active", "expired", "inactive", "all"].includes(stateRaw) ? stateRaw : "active";
  const now = new Date();
  const nowMs = now.getTime();

  const where: Prisma.CareerTalentPoolWhereInput = {};
  if (state === "active") where.AND = [{ active: true }, { retentionExpiresAt: { gt: now } }];
  else if (state === "expired") where.AND = [{ active: true }, { retentionExpiresAt: { lte: now } }];
  else if (state === "inactive") where.active = false;
  if (q) {
    const qWhere: Prisma.CareerTalentPoolWhereInput = {
      OR: [
        { user: { phone: { contains: q } } },
        { user: { firstName: { contains: q } } },
        { user: { lastName: { contains: q } } },
        { user: { username: { contains: q } } },
        { skillsJson: { contains: q } },
        { tagsJson: { contains: q } },
      ],
    };
    where.AND = [...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []), qWhere];
  }

  const [pools, total, counts, acceptingPositions, defaultRetention] = await Promise.all([
    db.careerTalentPool.findMany({
      where,
      include: TALENT_POOL_LIST_INCLUDE,
      orderBy: [{ active: "desc" }, { retentionExpiresAt: "asc" }],
      take: 100,
    }),
    db.careerTalentPool.count({ where }),
    Promise.all([
      db.careerTalentPool.count({ where: { active: true, retentionExpiresAt: { gt: now } } }),
      db.careerTalentPool.count({ where: { active: true, retentionExpiresAt: { lte: now } } }),
      db.careerTalentPool.count({ where: { active: false } }),
    ]),
    db.careerPosition.findMany({
      where: { active: true, status: { in: ["RECRUITING", "LIMITED"] } },
      orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
      select: { id: true, title: true, slug: true },
    }),
    getTalentPoolRetentionDays(),
  ]);
  const [activeCount, expiredCount, inactiveCount] = counts;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">بانک استعدادها</h1>
          <p className="mt-1 max-w-4xl text-xs leading-6 text-slate-500">
            اعضای بانک استعدادها فقط با رضایت جداگانه و فعال متقاضی نگهداری می‌شوند. مدت نگهداری پیش‌فرض سازمان {fa(defaultRetention)} روز است (قابل تنظیم از داشبورد). برای هر رکورد می‌توانید برچسب مهارتی ثبت کنید، سابقه‌ی تماس نگه دارید، به موقعیت‌های پذیرای درخواست دعوت بفرستید یا رکورد را خارج کنید. رکوردهای منقضی‌شده با دکمه‌ی بالا غیرفعال می‌شوند.
          </p>
        </div>
        <AdminActionForm
          action={expireTalentPoolsAction}
          submitLabel={`غیرفعال‌سازی رکوردهای منقضی‌شده (${fa(expiredCount)})`}
          pendingLabel="در حال پردازش…"
          confirmText="رکوردهای فعالی که مدت نگهداری آن‌ها گذشته غیرفعال و رضایت بانک استعدادهایشان لغو می‌شود. ادامه می‌دهید؟"
          className="flex flex-wrap items-center gap-2"
          buttonClassName="rounded-xl border border-amber-300 bg-white px-4 py-2 text-xs font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-60"
        />
      </header>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="شمارش وضعیت بانک استعدادها">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">فعال</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">{fa(activeCount)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">منقضی‌شده و نیازمند غیرفعال‌سازی</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-700">{fa(expiredCount)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">خارج‌شده / غیرفعال</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-700">{fa(inactiveCount)}</p>
        </div>
      </section>

      <form method="get" action="/admin/careers/talent-pool" className={`${ADMIN_CARD} grid gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end`}>
        <div>
          <label htmlFor="tp-q" className={ADMIN_LABEL}>جست‌وجو (نام، موبایل، نام کاربری، مهارت یا برچسب)</label>
          <input id="tp-q" name="q" type="text" defaultValue={q} maxLength={100} className={ADMIN_INPUT} placeholder="مثلاً: پژوهش یا 0912…" />
        </div>
        <div>
          <label htmlFor="tp-state" className={ADMIN_LABEL}>وضعیت رکورد</label>
          <select id="tp-state" name="state" defaultValue={state} className={ADMIN_INPUT}>
            <option value="active">فعال و غیرمنقضی</option>
            <option value="expired">منقضی‌شده‌ی فعال</option>
            <option value="inactive">غیرفعال / خارج‌شده</option>
            <option value="all">همه</option>
          </select>
        </div>
        <div className="flex gap-2">
          <button type="submit" className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700">اعمال</button>
          <Link href="/admin/careers/talent-pool" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 hover:border-brand-300">حذف فیلتر</Link>
        </div>
      </form>

      {pools.length === 0 ? (
        <p className={`${ADMIN_CARD} text-sm text-slate-500`}>رکوردی مطابق فیلترها پیدا نشد.</p>
      ) : (
        <div className="space-y-4">
          {total > pools.length && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-6 text-amber-900">
              {fa(total)} رکورد یافت شد؛ {fa(pools.length)} رکورد اول نمایش داده می‌شود. برای دیدن رکوردهای بیشتر جست‌وجو یا فیلتر را محدودتر کنید.
            </p>
          )}
          {pools.map((pool) => {
            const st = poolStateLabel(pool, nowMs);
            const expired = pool.active && pool.retentionExpiresAt.getTime() <= nowMs;
            const daysLeft = Math.ceil((pool.retentionExpiresAt.getTime() - nowMs) / 86_400_000);
            const skills = parseStoredJson<string[]>(pool.skillsJson, []);
            const tags = parseStoredJson<string[]>(pool.tagsJson, []);
            const name = `${pool.user.firstName ?? ""} ${pool.user.lastName ?? ""}`.trim() || pool.user.username || "کاربر";
            const canAct = pool.active && !pool.removedAt && !expired;
            return (
              <article key={pool.id} className={ADMIN_CARD}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-extrabold text-slate-900">{name}</p>
                    <p className="mt-1 text-[11px] leading-6 text-slate-500">
                      <span dir="ltr">{pool.user.phone ?? "—"}</span> · موقعیت: {pool.application.position?.title ?? "—"} · کد پیگیری:{" "}
                      <span dir="ltr" className="font-mono">{pool.application.trackingCode ?? pool.application.reference}</span>
                      {pool.application.position?.slug && (
                        <>
                          {" · "}
                          <Link href={`/admin/careers/applications/${pool.application.id}`} className="font-bold text-brand-700 hover:underline">مشاهده‌ی درخواست</Link>
                        </>
                      )}
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                </div>

                <dl className="mt-3 grid gap-2 text-[11px] sm:grid-cols-3">
                  <div className="rounded-xl bg-surface p-2.5">
                    <dt className="text-slate-500">زمان ثبت رضایت</dt>
                    <dd className="mt-0.5 font-bold text-slate-700">{faDateTime(pool.consentAt)}</dd>
                  </div>
                  <div className="rounded-xl bg-surface p-2.5">
                    <dt className="text-slate-500">انقضای مدت نگهداری</dt>
                    <dd className="mt-0.5 font-bold text-slate-700">
                      {faDateTime(pool.retentionExpiresAt)}
                      {pool.active && <span className="ms-1 font-normal text-slate-500">({expired ? "گذشته" : `${fa(Math.max(0, daysLeft))} روز مانده`})</span>}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-surface p-2.5">
                    <dt className="text-slate-500">خروج / غیرفعال‌سازی</dt>
                    <dd className="mt-0.5 font-bold text-slate-700">{pool.removedAt ? faDateTime(pool.removedAt) : "—"}</dd>
                  </div>
                </dl>

                <div className="mt-2 text-[11px] leading-6 text-slate-600">
                  <span className="font-bold text-slate-700">مهارت‌ها: </span>
                  {skills.length ? skills.join("، ") : "ثبت نشده"}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                  <span className="font-bold text-slate-700">برچسب‌ها:</span>
                  {tags.length ? (
                    tags.map((t, i) => (
                      <span key={`${t}-${i}`} className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700">{t}</span>
                    ))
                  ) : (
                    <span className="text-slate-400">بدون برچسب</span>
                  )}
                </div>

                <div className="mt-3 grid gap-3 lg:grid-cols-2">
                  <details className="rounded-xl border border-slate-100 p-3" open={tags.length === 0}>
                    <summary className="cursor-pointer text-xs font-extrabold text-slate-700">برچسب‌های مهارتی / تخصصی</summary>
                    <div className="mt-2">
                      <AdminActionForm
                        action={updateTalentPoolTagsAction}
                        hidden={{ poolId: pool.id }}
                        submitLabel="ذخیره‌ی برچسب‌ها"
                        pendingLabel="در حال ذخیره…"
                        buttonClassName={ADMIN_BTN}
                      >
                        <div>
                          <label htmlFor={`tp-tags-${pool.id}`} className={ADMIN_LABEL}>برچسب‌ها با ویرگول جدا شوند (حداکثر ۲۰ برچسب، هر کدام تا ۴۰ نویسه)</label>
                          <input id={`tp-tags-${pool.id}`} name="tags" type="text" defaultValue={tags.join("، ")} className={ADMIN_INPUT} />
                        </div>
                      </AdminActionForm>
                    </div>
                  </details>

                  <details className="rounded-xl border border-slate-100 p-3">
                    <summary className="cursor-pointer text-xs font-extrabold text-slate-700">ثبت سابقه‌ی تماس</summary>
                    <div className="mt-2">
                      <AdminActionForm
                        action={logTalentContactAction}
                        hidden={{ poolId: pool.id }}
                        submitLabel="ثبت تماس"
                        pendingLabel="در حال ثبت…"
                        buttonClassName={ADMIN_BTN}
                      >
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div>
                            <label htmlFor={`tp-ch-${pool.id}`} className={ADMIN_LABEL}>کانال</label>
                            <select id={`tp-ch-${pool.id}`} name="channel" defaultValue="SMS" className={ADMIN_INPUT}>
                              {Object.entries(CONTACT_CHANNEL_LABEL).map(([k, label]) => (
                                <option key={k} value={k}>{label}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label htmlFor={`tp-subj-${pool.id}`} className={ADMIN_LABEL}>موضوع (۲ تا ۱۶۰ نویسه)</label>
                            <input id={`tp-subj-${pool.id}`} name="subject" type="text" minLength={2} maxLength={160} required className={ADMIN_INPUT} />
                          </div>
                          <div className="sm:col-span-2">
                            <label htmlFor={`tp-note-${pool.id}`} className={ADMIN_LABEL}>توضیح (اختیاری، تا ۱۰۰۰ نویسه)</label>
                            <textarea id={`tp-note-${pool.id}`} name="note" rows={2} maxLength={1000} className={ADMIN_INPUT} />
                          </div>
                        </div>
                      </AdminActionForm>
                    </div>
                  </details>

                  <details className="rounded-xl border border-slate-100 p-3">
                    <summary className="cursor-pointer text-xs font-extrabold text-slate-700">دعوت به درخواست در موقعیت</summary>
                    <div className="mt-2">
                      {!canAct ? (
                        <p className="rounded-xl bg-surface p-3 text-[11px] leading-6 text-slate-500">
                          فقط رکورد فعال، غیرمنقضی و دارای رضایت می‌تواند دعوت دریافت کند.
                        </p>
                      ) : acceptingPositions.length === 0 ? (
                        <p className="rounded-xl bg-surface p-3 text-[11px] leading-6 text-slate-500">هیچ موقعیت پذیرای درخواستی وجود ندارد.</p>
                      ) : (
                        <AdminActionForm
                          action={inviteTalentToApplyAction}
                          hidden={{ poolId: pool.id }}
                          submitLabel="ثبت دعوت‌نامه در صف"
                          pendingLabel="در حال ثبت…"
                          buttonClassName={ADMIN_BTN}
                        >
                          <div>
                            <label htmlFor={`tp-inv-${pool.id}`} className={ADMIN_LABEL}>موقعیت مقصد (فعال و در حال جذب / ظرفیت محدود)</label>
                            <select id={`tp-inv-${pool.id}`} name="positionId" defaultValue="" required className={ADMIN_INPUT}>
                              <option value="" disabled>انتخاب موقعیت…</option>
                              {acceptingPositions.map((p) => (
                                <option key={p.id} value={p.id}>{p.title}</option>
                              ))}
                            </select>
                            <p className="mt-1 text-[11px] leading-5 text-slate-500">
                              لینک صفحه‌ی موقعیت در پیام قرار می‌گیرد؛ برای هر رکورد، موقعیت و روز فقط یک دعوت ثبت می‌شود و سابقه‌ی تماس نیز درج می‌گردد.
                            </p>
                          </div>
                        </AdminActionForm>
                      )}
                    </div>
                  </details>

                  <details className="rounded-xl border border-rose-100 bg-rose-50/40 p-3">
                    <summary className="cursor-pointer text-xs font-extrabold text-rose-800">خروج رکورد از بانک استعدادها</summary>
                    <div className="mt-2">
                      <AdminActionForm
                        action={removeTalentPoolAction}
                        hidden={{ poolId: pool.id }}
                        submitLabel="خروج و لغو رضایت بانک استعدادها"
                        pendingLabel="در حال ثبت…"
                        confirmText="رکورد غیرفعال و رضایت‌های فعال بانک استعدادهای این کاربر لغو می‌شود. ادامه می‌دهید؟"
                        buttonClassName="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                      >
                        <div>
                          <label htmlFor={`tp-rem-${pool.id}`} className={ADMIN_LABEL}>توضیح خروج (اختیاری، تا ۵۰۰ نویسه)</label>
                          <input id={`tp-rem-${pool.id}`} name="note" type="text" maxLength={500} className={ADMIN_INPUT} />
                        </div>
                      </AdminActionForm>
                    </div>
                  </details>
                </div>

                {pool.contacts.length > 0 && (
                  <details className="mt-3 rounded-xl border border-slate-100 p-3">
                    <summary className="cursor-pointer text-xs font-extrabold text-slate-700">سابقه‌ی ارتباط ({fa(pool.contacts.length)} مورد اخیر)</summary>
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full text-[11px]">
                        <thead className="text-slate-500">
                          <tr>
                            <th className="p-1.5 text-start">زمان</th>
                            <th className="p-1.5 text-start">مدیر</th>
                            <th className="p-1.5 text-start">کانال</th>
                            <th className="p-1.5 text-start">موضوع / توضیح</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pool.contacts.map((ct) => (
                            <tr key={ct.id} className="border-t border-slate-100 align-top">
                              <td className="whitespace-nowrap p-1.5 text-slate-500">{faDateTime(ct.createdAt)}</td>
                              <td className="p-1.5 text-slate-600">{ct.adminName}</td>
                              <td className="whitespace-nowrap p-1.5 text-slate-600">{CONTACT_CHANNEL_LABEL[ct.channel] ?? ct.channel}</td>
                              <td className="p-1.5 leading-5 text-slate-600">
                                <span className="font-bold text-slate-700">{ct.subject}</span>
                                {ct.note && <span className="block text-slate-500">{ct.note}</span>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
