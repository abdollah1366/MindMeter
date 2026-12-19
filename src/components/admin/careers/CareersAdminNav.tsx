"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CAREERS_ADMIN_NAV } from "@/lib/careers/admin";

/** نوار ناوبری زیرماژول‌های پنل مدیریت همکاری */
export default function CareersAdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="بخش‌های مدیریت فرصت‌های همکاری" className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-2">
      {CAREERS_ADMIN_NAV.map((item) => {
        const active = item.href === "/admin/careers" ? pathname === "/admin/careers" : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
              active ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-brand-50 hover:text-brand-800"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
