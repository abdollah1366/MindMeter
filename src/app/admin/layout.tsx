import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { canAccessAdminModule, type AdminModuleKey } from "@/lib/auth/permissions";

const nav: { href: string; label: string; module: AdminModuleKey }[] = [
  { href: "/admin", label: "داشبورد", module: "dashboard" },
  { href: "/admin/analytics", label: "آمار بازدید", module: "analytics" },
  { href: "/admin/users", label: "کاربران", module: "users" },
  { href: "/admin/applications", label: "درخواست‌های همکاری (قدیمی)", module: "applications" },
  { href: "/admin/careers", label: "فرصت‌های همکاری", module: "careers" },
  { href: "/admin/clinicians", label: "متخصصان", module: "clinicians" },
  { href: "/admin/subscriptions", label: "اشتراک متخصصان", module: "subscriptions" },
  { href: "/admin/appointments", label: "نوبت‌ها و پرداخت‌ها", module: "appointments" },
  { href: "/admin/referrals", label: "ارجاع‌ها", module: "referrals" },
  { href: "/admin/tickets", label: "تیکتهای پشتیبانی", module: "tickets" },
  { href: "/admin/payouts", label: "تسویه با متخصصان", module: "payouts" },
  { href: "/admin/blog", label: "وبلاگ", module: "blog" },
  { href: "/admin/team", label: "تیم و همراهان", module: "team" },
  { href: "/admin/tests", label: "تست‌ها", module: "tests" },
  { href: "/admin/norms", label: "هنجارها", module: "norms" },
  { href: "/admin/courses", label: "آکادمی", module: "courses" },
  { href: "/admin/coupons", label: "کدهای تخفیف", module: "coupons" },
  { href: "/research/panel", label: "پژوهش", module: "dashboard" },
  { href: "/admin/audit", label: "سوابق دسترسی", module: "audit" },
];

export const metadata = { robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "ADMIN" && user.role !== "SECRETARY") redirect("/login?next=/admin");
  const visible = nav.filter((n) => canAccessAdminModule(user, n.module));
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
      <aside className="h-fit min-w-0 rounded-2xl border border-slate-200 bg-white p-3 lg:sticky lg:top-24">
        <p className="px-3 pt-1 pb-2 text-xs font-bold text-calm-600">پنل مدیریت{user.role === "SECRETARY" ? " (منشی)" : ""}</p>
        {/* در موبایل همه‌ی گزینه‌ها در چند ردیف دیده می‌شوند؛ اسکرول افقی و بریدگی منو نداریم. */}
        <nav className="flex min-w-0 flex-wrap gap-1 lg:flex-col lg:flex-nowrap">
          {visible.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="max-w-full whitespace-normal rounded-xl px-3 py-2 text-sm leading-6 hover:bg-brand-50 hover:text-brand-700 lg:whitespace-nowrap"
            >
              {n.label}
            </Link>
          ))}
          {visible.length === 0 && <p className="px-3 py-2 text-xs text-slate-400">ماژولی برای شما فعال نیست.</p>}
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
