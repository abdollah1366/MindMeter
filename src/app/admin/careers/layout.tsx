import type { ReactNode } from "react";
import { requireAdminModule } from "@/lib/auth/guards";
import CareersAdminNav from "@/components/admin/careers/CareersAdminNav";

/** چیدمان مشترک مدیریت فرصت‌های همکاری؛ دسترسی فقط برای دارندگان ماژول careers (ادمین یا منشی مجاز). */
export default async function CareersAdminLayout({ children }: { children: ReactNode }) {
  await requireAdminModule("careers");

  return (
    <div className="space-y-4">
      <CareersAdminNav />
      {children}
    </div>
  );
}
