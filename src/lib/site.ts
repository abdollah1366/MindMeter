/** آدرس اصلی سایت برای sitemap، داده‌ی ساختاریافته و لینک‌های کامل */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.mindmetr.ir").replace(/\/$/, "");
export const SITE_NAME = "مایندمتر";
export const SITE_DESCRIPTION = "مایندمتر؛ تست‌های روانشناسی استاندارد و رایگان به زبان فارسی، گزارش قابل چاپ، ویزیت آنلاین با روانشناس و آکادمی آموزش روانشناسی.";

/** اطلاعات تماس رسمی سایت (نمایش در فوتر و صفحه پشتیبانی) */
export const SITE_CONTACT = {
  phoneDisplay: "۰۹۰۰ ۹۱۹ ۹۷۶۲",
  phoneTel: "tel:+989009199762",
  address: "تبریز، گلشهر، بوستان، کوچهٔ مینا",
  whatsappUrl: "https://wa.me/989009199762",
  telegramUrl: "https://t.me/+989009199762",
} as const;

export function absoluteUrl(path: string) {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
