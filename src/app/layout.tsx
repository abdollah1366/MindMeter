import type { Metadata, Viewport } from "next";
import "@fontsource-variable/vazirmatn";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Analytics from "@/components/Analytics";
import Pwa from "@/components/Pwa";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import { db } from "@/lib/db";
import { toPersianDigits } from "@/lib/scoring";
import { getCurrentUser } from "@/lib/auth/session";
import { canJoin } from "@/lib/scheduling";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "مایندمتر | تست‌های روانشناسی آنلاین",
    template: "%s | مایندمتر",
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: { type: "website", locale: "fa_IR", siteName: SITE_NAME, title: "مایندمتر | تست‌های روانشناسی آنلاین", description: SITE_DESCRIPTION },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
  appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#0F766E", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser().catch(() => null);
  // نام نمایشی: نام و نام خانوادگی، سپس نام کاربری یا موبایل؛ هرگز برچسب ثابت «پرونده‌ی من» نباشد.
  const userLabel = user
    ? [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
      user.username ||
      (user.phone ? toPersianDigits(user.phone) : null) ||
      "حساب من"
    : null;
  const unread = user ? await db.notification.count({ where: { userId: user.id, readAt: null } }).catch(() => 0) : 0;
  // متخصص تأییدشده حتی اگر فیلد نقش کاربر قدیمی باشد، لینک پنل متخصص را در هدر می‌بیند
  const clinicianProfile =
    user && user.role !== "ADMIN"
      ? await db.clinicianProfile.findUnique({ where: { userId: user.id }, select: { id: true, status: true, kind: true } })
      : null;
  const isApprovedClinician = clinicianProfile?.status === "APPROVED";
  const extraLinks = [
    ...(user
      ? [
          { href: "/my-courses", label: "دوره‌های من" },
          { href: "/appointments", label: "نوبت‌های من" },
          { href: "/tickets", label: "تیکتهای من" },
          { href: "/notifications", label: unread ? `اعلان‌ها (${toPersianDigits(unread)})` : "اعلان‌ها" },
        ]
      : []),
    ...(user && isApprovedClinician
      ? [
          { href: "/panel", label: "پنل متخصص" },
          { href: "/panel/subscription", label: "اشتراک من" },
        ]
      : []),
    ...(user?.role === "ADMIN" ? [{ href: "/admin", label: "مدیریت" }] : []),
  ];

  // دکمه‌های پرکاربرد هر نقش؛ در نوار «دسترسی سریع» زیر هدر نمایش داده می‌شوند.
  let quickLinks: { href: string; label: string; icon?: string }[] = [];
  if (user?.role === "ADMIN") {
    quickLinks = [
      { href: "/admin", label: "داشبورد", icon: "📊" },
      { href: "/admin/applications", label: "متقاضیان همکاری", icon: "📝" },
      { href: "/admin/clinicians", label: "متخصصان", icon: "🩺" },
      { href: "/admin/subscriptions", label: "اشتراک‌ها", icon: "💳" },
      { href: "/admin/tickets", label: "تیکت‌ها", icon: "🎫" },
    ];
  } else if (user && isApprovedClinician) {
    const profile = clinicianProfile;
    const next = profile
      ? await db.appointment.findFirst({
          where: { clinicianId: profile.id, status: { in: ["CONFIRMED", "IN_PROGRESS"] } },
          orderBy: { startsAt: "asc" },
          select: { id: true, startsAt: true, endsAt: true, status: true },
        })
      : null;
    const joinable = next && canJoin(next) ? next : null;
    quickLinks = [
      joinable
        ? { href: `/visit/${joinable.id}`, label: "شروع ویزیت", icon: "🎥" }
        : { href: "/panel/appointments", label: "نوبت‌های من", icon: "📅" },
      { href: "/panel", label: "مراجعان", icon: "🗂" },
      { href: "/panel/schedule", label: "برنامه‌ی کاری", icon: "🕒" },
      { href: "/panel/subscription", label: "اشتراک من", icon: "💳" },
      { href: "/panel/wallet", label: "کیف پول", icon: "💰" },
    ];
  } else if (user) {
    quickLinks = [
      { href: "/tests", label: "تست جدید", icon: "🧪" },
      { href: "/my-results", label: "نتایج من", icon: "📁" },
      { href: "/appointments", label: "نوبت‌های من", icon: "📅" },
      { href: "/referral/new", label: "درخواست مشاوره", icon: "💬" },
      { href: "/profile", label: "اطلاعات من", icon: "👤" },
    ];
  }
  // بازی روزانه برای همه‌ی کاربران واردشده
  if (user) quickLinks = [...quickLinks, { href: "/game", label: "بازی روزانه", icon: "🎮" }];
  // دسترسی‌های پژوهش فقط برای شرکت‌کنندگان یا اعضای مطالعه نمایش داده می‌شود.
  if (user) {
    const [participation, membership, mocaSession] = await Promise.all([
      db.researchParticipant.findFirst({ where: { userId: user.id }, select: { id: true } }),
      db.researchMember.findFirst({ where: { userId: user.id }, select: { id: true } }),
      db.mocaSession.findFirst({
        where: { OR: [{ patientId: user.id }, { specialistId: user.id }] },
        select: { id: true },
      }),
    ]);
    if (participation) quickLinks = [...quickLinks, { href: "/research", label: "ارزیابی پژوهش", icon: "🧠" }];
    if (membership || user.role === "ADMIN") {
      quickLinks = [...quickLinks, { href: "/research/panel", label: "پنل پژوهش", icon: "🔬" }];
    }
    if (mocaSession) quickLinks = [...quickLinks, { href: "/moca/history", label: "سوابق موکا", icon: "📋" }];
  }
  return (
    <html lang="fa" dir="rtl">
      <body className="flex min-h-screen flex-col font-sans">
        <Header
          userLabel={userLabel}
          extraLinks={extraLinks}
          quickLinks={quickLinks}
          role={isApprovedClinician ? clinicianProfile!.kind : (user?.role ?? null)}
        />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 print:p-0">{children}</main>
        <Footer />
        <Analytics />
        <Pwa />
      </body>
    </html>
  );
}
