import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { SITE_NAME, absoluteUrl } from "@/lib/site";
import { SUPPORT_EMAIL } from "@/lib/contact";

/**
 * ارسال ایمیل تراکنشی از طریق SMTP.
 * تنظیمات ارسال اختیاریاند: تا زمانی که SMTP_HOST ست نشود، ارسال انجام نمیشود
 * و در حالت توسعه متن ایمیل در ترمینال چاپ میشود (الگوی src/lib/sms.ts).
 *
 * نکته: این ماژول فقط «ارسال» میکند. «دریافت» ایمیل در info@mindmetr.ir نیازمند
 * میزبان ایمیل و رکورد MX دامنه است و از طریق کد پروژه انجام نمیشود.
 */

export type MailInput = {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
};

type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  auth?: { user: string; pass: string };
};

let transporter: Transporter | null = null;

function smtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT?.trim() || "587");
  if (!host || !Number.isInteger(port) || port <= 0) return null;

  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASSWORD;
  return {
    host,
    port,
    secure: process.env.SMTP_SECURE === "true" || port === 465,
    auth: user && pass ? { user, pass } : undefined,
  };
}

export function mailEnabled() {
  return smtpConfig() !== null;
}

function getTransporter() {
  if (transporter) return transporter;
  const config = smtpConfig();
  if (!config) return null;

  transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.auth,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  return transporter;
}

const HTML_ESCAPE: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPE[char] ?? char);
}

function textToHtml(text: string) {
  return escapeHtml(text).replace(/\r?\n/g, "<br />");
}

function mailHtml(text: string) {
  return [
    '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:14px;line-height:1.8;color:#1e293b">',
    textToHtml(text),
    '<hr style="border:0;border-top:1px solid #e2e8f0;margin:24px 0" />',
    `<p style="font-size:12px;color:#64748b">${escapeHtml(SITE_NAME)} — <a href="${absoluteUrl("/support")}" style="color:#4f46e5">مرکز پشتیبانی</a></p>`,
    "</div>",
  ].join("");
}

/** ارسال ایمیل؛ خطای سرویسدهنده کار اصلی (مثلاً ثبت تیکت) را متوقف نمیکند. */
export async function sendMail({ to, subject, text, replyTo }: MailInput): Promise<boolean> {
  const transport = getTransporter();
  const from = process.env.MAIL_FROM?.trim() || `"${SITE_NAME}" <${SUPPORT_EMAIL}>`;

  if (!transport) {
    if (process.env.NODE_ENV !== "production") {
      console.log(`\n📧 [DEV] ایمیلی ارسال نشد (SMTP تنظیم نشده است)\nگیرنده: ${to}\nموضوع: ${subject}\n${text}\n`);
    } else {
      console.warn(`[mail] SMTP is not configured; skipped email with subject "${subject}"`);
    }
    return false;
  }

  try {
    await transport.sendMail({ from, to, subject, text, html: mailHtml(text), replyTo });
    return true;
  } catch (error) {
    console.error("[mail] send failed:", error instanceof Error ? error.message : error);
    return false;
  }
}

/** اعلان به صندوق رسمی سایت (پیشفرض: info@mindmetr.ir). */
export async function notifyAdminByMail(subject: string, text: string, replyTo?: string) {
  const to = process.env.MAIL_ADMIN?.trim() || SUPPORT_EMAIL;
  return sendMail({
    to,
    subject: `[${SITE_NAME}] ${subject}`,
    text,
    replyTo,
  });
}
