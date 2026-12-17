import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { requireAdminModule } from "@/lib/auth/guards";
import { ROLES } from "@/lib/auth/guards";
import { ADMIN_MODULES, SECRETARY_DEFAULT_MODULES, parseAdminPermissions } from "@/lib/auth/permissions";
import { displayName } from "@/lib/clinicians";
import { formatJalali } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/scoring";
import { toEnglishDigits } from "@/lib/validation";
import { adminResetUserPassword, createUserManually, setSecretaryPermissions, setUserRole } from "@/server/admin";

export const metadata: Metadata = { title: "کاربران" };

const inputCls = "rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500";

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; ok?: string; error?: string }> }) {
  const me = await requireAdminModule("users", "/admin/users");
  const { q = "", role = "", ok, error } = await searchParams;
  const term = toEnglishDigits(q.trim());
  const users = await db.user.findMany({
    where: {
      ...(role ? { role } : {}),
      ...(term
        ? { OR: [{ phone: { contains: term } }, { username: { contains: term } }, { firstName: { contains: term } }, { lastName: { contains: term } }, { nationalId: { contains: term } }] }
        : {}),
    },
    include: { _count: { select: { results: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const isFullAdmin = me?.role === "ADMIN" && !me?.adminPermissions;
  const moduleEntries = Object.entries(ADMIN_MODULES) as [keyof typeof ADMIN_MODULES, string][];

  return (
    <>
      <h1 className="text-2xl font-extrabold">کاربران</h1>
      {ok && <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{ok}</p>}
      {error && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

      <form className="mt-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="موبایل، نام کاربری، نام یا کد ملی" className={inputCls} />
        <select name="role" defaultValue={role} className={inputCls}>
          <option value="">همه‌ی نقش‌ها</option>
          {Object.entries(ROLES).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <button className="rounded-xl bg-brand-600 px-4 text-sm text-white">فیلتر</button>
      </form>

      <details className="mt-4 rounded-2xl border border-dashed border-brand-300 bg-brand-50/40 p-4">
        <summary className="cursor-pointer text-sm font-bold text-brand-700">+ ثبت‌نام دستی مراجع جدید</summary>
        <form action={createUserManually} className="mt-3 grid gap-3 sm:grid-cols-2">
          <input name="firstName" required placeholder="نام" className={inputCls} />
          <input name="lastName" required placeholder="نام خانوادگی" className={inputCls} />
          <input name="phone" required dir="ltr" placeholder="09xxxxxxxxx" className={inputCls} />
          <input name="username" dir="ltr" placeholder="نام کاربری (اختیاری؛ خودکار ساخته می‌شود)" className={inputCls} />
          <p className="text-xs leading-6 text-slate-500 sm:col-span-2">
            حساب با رمز موقت ساخته می‌شود؛ اگر موبایل معتبر باشد رمز و نام کاربری با پیامک برای مراجع ارسال می‌شود.
          </p>
          <button className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white sm:col-span-2">ساخت حساب مراجع</button>
        </form>
      </details>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-surface text-slate-500">
            <tr>
              <th className="p-3 text-start">نام</th>
              <th className="p-3 text-start">نام کاربری</th>
              <th className="p-3 text-start">موبایل</th>
              <th className="p-3 text-start">تست‌ها</th>
              <th className="p-3 text-start">عضویت</th>
              <th className="p-3 text-start">نقش و مجوزها</th>
              <th className="p-3 text-start">رمز عبور</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const perms = parseAdminPermissions(u.adminPermissions);
              return (
                <tr key={u.id} className="border-t border-slate-100 align-top">
                  <td className="p-3">{displayName({ ...u, phone: undefined })}</td>
                  <td className="p-3" dir="ltr">{u.username ?? "-"}</td>
                  <td className="p-3" dir="ltr">
                    {u.phone ? toPersianDigits(u.phone) : "-"}
                    {u.phoneVerifiedAt ? <span className="ms-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">تأییدشده</span> : u.phone ? <span className="ms-1 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">تأییدنشده</span> : null}
                  </td>
                  <td className="p-3">{toPersianDigits(u._count.results)}</td>
                  <td className="p-3 text-slate-500">{formatJalali(u.createdAt)}</td>
                  <td className="p-3">
                    {u.id === me?.id ? (
                      <span className="text-slate-500">{ROLES[u.role as keyof typeof ROLES]} (شما)</span>
                    ) : (
                      <form action={setUserRole} className="flex flex-wrap items-center gap-1">
                        <input type="hidden" name="userId" value={u.id} />
                        <select name="role" defaultValue={u.role} className="rounded-lg border border-slate-200 px-2 py-1 text-xs">
                          {Object.entries(ROLES).map(([k, v]) => (
                            <option key={k} value={k}>{v}</option>
                          ))}
                        </select>
                        <button className="rounded-lg bg-slate-100 px-2 py-1 text-xs hover:bg-brand-100">ثبت نقش</button>
                        {u.role === "SECRETARY" && (
                          <span className="w-full text-[11px] text-slate-500">
                            مجوزها: {perms ? perms.map((p) => ADMIN_MODULES[p]).join("، ") : "هیچ ماژولی"}
                          </span>
                        )}
                      </form>
                    )}
                    {u.role === "SECRETARY" && u.id !== me?.id && isFullAdmin && (
                      <form action={setSecretaryPermissions} className="mt-2 rounded-xl bg-slate-50 p-2">
                        <input type="hidden" name="userId" value={u.id} />
                        <p className="text-[11px] font-bold text-slate-600">مجوزهای پنل منشی:</p>
                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                          {moduleEntries.map(([key, label]) => (
                            <label key={key} className="flex items-center gap-1">
                              <input type="checkbox" name="modules" value={key} defaultChecked={perms ? perms.includes(key) : SECRETARY_DEFAULT_MODULES.includes(key)} className="accent-brand-600" />
                              {label}
                            </label>
                          ))}
                        </div>
                        <button className="mt-2 rounded-lg bg-brand-600 px-2 py-1 text-[11px] font-bold text-white">ثبت مجوزها</button>
                      </form>
                    )}
                  </td>
                  <td className="p-3">
                    {u.id === me?.id ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      <form action={adminResetUserPassword}>
                        <input type="hidden" name="userId" value={u.id} />
                        <button className="rounded-lg bg-amber-50 px-2 py-1 text-xs font-bold text-amber-800 hover:bg-amber-100" title="رمز موقت ساخته و با پیامک به موبایل کاربر ارسال می‌شود">
                          ریست و اعلام رمز
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {users.length === 0 && <p className="p-6 text-center text-sm text-slate-500">کاربری پیدا نشد.</p>}
      </div>
      <p className="mt-2 text-xs text-slate-400">رمزهای عبور به‌صورت هش ذخیره می‌شوند و قابل مشاهده نیستند؛ دکمه‌ی «ریست و اعلام رمز» رمز موقت جدید می‌سازد و با پیامک می‌فرستد.</p>
    </>
  );
}
