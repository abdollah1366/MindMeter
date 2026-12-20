import "server-only";
import { createHash } from "node:crypto";
import { tehranParts } from "./tehran-time";

export const TRACKED_KINDS = ["view", "test_start", "test_complete"] as const;

const BOT = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|headless|lighthouse|preview|python|curl|wget|axios|node-fetch|go-http|google-extended|semrush|majestic|meta-externalagent|whatsapp|ia_archiver|masscan|zgrab|selenium|puppeteer|playwright|phantomjs/i;

export function isBot(ua: string) {
  return !ua || BOT.test(ua);
}

export function deviceOf(ua: string) {
  if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) return "tablet";
  if (/mobi|iphone|android/i.test(ua)) return "mobile";
  return "desktop";
}

/** کلید روز به وقت تهران؛ چرخش هش بازدیدکننده با روز تهران هم‌راستا است تا در نمودار روزانه یک نفر دوبار شمرده نشود */
export function tehranDayKey(d: Date): string {
  const p = tehranParts(d);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.y}-${pad(p.m + 1)}-${pad(p.day)}`;
}

/** هش روزانه: از IP و مرورگر فقط یک شناسه‌ی یک‌روزه ساخته می‌شود و خود IP ذخیره نمی‌شود */
export function visitorHash(ip: string, ua: string, day = tehranDayKey(new Date())) {
  const salt = process.env.AUTH_SECRET ?? "dev-only-insecure-secret-change-me";
  return createHash("sha256").update(`${salt}|${day}|${ip}|${ua}`).digest("base64url").slice(0, 22);
}

/**
 * IP واقعی کلاینت پشت nginx.
 * اولویت با X-Real-IP است (nginx آن را از $remote_addr می‌نویسد و قابل جعل نیست)؛
 * در نبود آن، آخرین ورودی X-Forwarded-For انتخاب می‌شود چون ورودی‌های سمت چپ
 * را کلاینت می‌تواند جعل کند و nginx فقط به انتهای زنجیره IP واقعی را اضافه می‌کند.
 */
export function trustedClientIp(headers: { get(name: string): string | null }): string {
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const entries = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return entries.length ? entries[entries.length - 1] : "local";
}

export function referrerHost(ref: string | null | undefined, ownHost: string) {
  if (!ref) return null;
  try {
    const h = new URL(ref).hostname.replace(/^www\./, "").toLowerCase();
    if (!h || h === ownHost.replace(/^www\./, "").split(":")[0]) return null;
    return h.slice(0, 100);
  } catch {
    return null;
  }
}

/** مسیرهایی که شمرده نمی‌شوند */
export function isPrivatePath(path: string) {
  return /^\/(admin|api|_next|panel|visit|pay|reports|care)(\/|$)/.test(path);
}

/** نام خوانا برای منبع ورود */
export function sourceLabel(host: string | null) {
  if (!host) return "مستقیم";
  if (/google\./.test(host)) return "گوگل";
  if (/bing\./.test(host)) return "بینگ";
  if (/(^|\.)t\.me$|telegram/.test(host)) return "تلگرام";
  if (/instagram/.test(host)) return "اینستاگرام";
  if (/(^|\.)(x|twitter|t)\.co(m)?$/.test(host)) return "ایکس (توییتر)";
  if (/linkedin/.test(host)) return "لینکدین";
  if (/yandex/.test(host)) return "یاندکس";
  if (/duckduckgo/.test(host)) return "داک‌داک‌گو";
  return host;
}
