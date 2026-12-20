import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { db } from "@/lib/db";
import { AUDIO_MAX_MB, sniffAudio } from "@/lib/applicant";

/** پوشه‌ی فایل‌ها؛ بیرون از public تا دسترسی فقط از مسیر /api/files و با بررسی مجوز باشد */
export const UPLOAD_DIR = process.env.UPLOAD_DIR ? path.resolve(process.env.UPLOAD_DIR) : path.join(process.cwd(), "uploads");

export const MAX_UPLOAD_MB = 5;

type Kind = "AVATAR" | "DOCUMENT" | "CHAT" | "APPLICANT_AUDIO" | "BLOG_IMAGE" | "TEAM_IMAGE" | "CAREER_DOCUMENT" | "CONNERS_REFERENCE";

/** نوع واقعی فایل از روی بایت‌های ابتدایی (به پسوند یا نوع اعلام‌شده‌ی مرورگر اعتماد نمی‌کنیم) */
export function sniff(buf: Buffer): "image/png" | "image/jpeg" | "image/webp" | "application/pdf" | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.subarray(1, 4).toString() === "PNG") return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  if (buf.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  return null;
}

/** فایل‌های صوتی متقاضی با `sniffAudio` در lib/applicant اعتبارسنجی می‌شوند. */

function cleanName(name: string) {
  return (name || "file").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 120);
}

/**
 * ذخیره‌ی فایل. تصویرها با sharp دوباره ساخته می‌شوند (حذف متادیتا مثل موقعیت مکانی و کوچک‌سازی).
 * عکس پروفایل مربعی ۳۲۰ پیکسلی webp می‌شود.
 */
export async function saveUpload(opts: { ownerId: string; kind: Kind; file: File; scopeId?: string; allowPdf: boolean; maxMb?: number }) {
  const { file, kind } = opts;
  const maxMb = opts.maxMb ?? MAX_UPLOAD_MB;
  if (!file || typeof file === "string" || file.size === 0) return { error: "فایلی انتخاب نشده است." } as const;
  if (file.size > maxMb * 1024 * 1024) return { error: `حجم فایل باید کمتر از ${maxMb} مگابایت باشد.` } as const;
  const input = Buffer.from(await file.arrayBuffer());
  const type = sniff(input);
  if (!type || (type === "application/pdf" && !opts.allowPdf)) {
    return { error: opts.allowPdf ? "فقط تصویر (JPG، PNG، WebP) یا PDF پذیرفته می‌شود." : "فقط تصویر JPG، PNG یا WebP پذیرفته می‌شود." } as const;
  }

  let out: Buffer = input;
  let mime: string = type;
  let ext = type === "application/pdf" ? "pdf" : "bin";
  try {
    if (type !== "application/pdf") {
      const img = sharp(input, { failOn: "error" }).rotate();
      if (kind === "AVATAR") {
        out = await img.resize(320, 320, { fit: "cover", position: "attention" }).webp({ quality: 82 }).toBuffer();
        mime = "image/webp";
        ext = "webp";
      } else if (kind === "BLOG_IMAGE") {
        out = await img.resize(2400, 2400, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 84 }).toBuffer();
        mime = "image/jpeg";
        ext = "jpg";
      } else if (kind === "TEAM_IMAGE") {
        out = await img.resize(800, 800, { fit: "cover", position: "attention" }).jpeg({ quality: 85 }).toBuffer();
        mime = "image/jpeg";
        ext = "jpg";
      } else {
        out = await img.resize(2000, 2000, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
        mime = "image/jpeg";
        ext = "jpg";
      }
    }
  } catch {
    return { error: "فایل تصویر خراب است یا خوانده نمی‌شود." } as const;
  }

  await mkdir(UPLOAD_DIR, { recursive: true });
  const storedAs = `${Date.now().toString(36)}-${randomBytes(12).toString("hex")}.${ext}`;
  await writeFile(path.join(UPLOAD_DIR, storedAs), out);
  const name = cleanName(file.name).replace(/\.[^.]+$/, "") + `.${ext}`;
  const upload = await db.upload.create({ data: { ownerId: opts.ownerId, kind, scopeId: opts.scopeId ?? null, name, mime, size: out.length, storedAs } });
  return { upload } as const;
}

export async function readUploadFile(storedAs: string) {
  if (!/^[a-z0-9]+-[a-f0-9]{24}\.(webp|jpg|pdf|webm|ogg|wav|m4a|mp3)$/.test(storedAs)) throw new Error("bad name");
  return readFile(path.join(UPLOAD_DIR, storedAs));
}

/**
 * ذخیره‌ی فایل صوتی معرفی متقاضی همکاری (سؤال ۳۱).
 * متقاضی لزوماً حساب کاربری ندارد، بنابراین ownerId خالی می‌ماند و دسترسی به
 * فایل فقط از مسیر /api/files و برای ادمین مجاز است.
 */
export async function saveApplicantAudio(opts: { file: File; maxMb?: number }) {
  const { file } = opts;
  const maxMb = opts.maxMb ?? AUDIO_MAX_MB;
  if (!file || typeof file === "string" || file.size === 0) return { error: "فایل صوتی انتخاب یا ضبط نشده است." } as const;
  if (file.size > maxMb * 1024 * 1024) return { error: `حجم فایل صوتی باید کمتر از ${maxMb} مگابایت باشد.` } as const;
  const input = Buffer.from(await file.arrayBuffer());
  const type = sniffAudio(input);
  if (!type) return { error: "فقط فایل صوتی WebM، MP4/M4A، OGG، WAV یا MP3 پذیرفته می‌شود." } as const;

  await mkdir(UPLOAD_DIR, { recursive: true });
  const storedAs = `${Date.now().toString(36)}-${randomBytes(12).toString("hex")}.${type.ext}`;
  await writeFile(path.join(UPLOAD_DIR, storedAs), input);
  const base = cleanName(file.name || "self-introduction").replace(/\.[^.]+$/, "");
  try {
    const upload = await db.upload.create({
      data: { ownerId: null, kind: "APPLICANT_AUDIO", name: `${base}.${type.ext}`, mime: type.mime, size: input.length, storedAs },
    });
    return { upload } as const;
  } catch (error) {
    await unlink(path.join(UPLOAD_DIR, storedAs)).catch(() => {});
    throw error;
  }
}

/**
 * ذخیره‌ی امن ضبط صوتی جلسه‌ی MoCA.
 * مالک فایل بیمار (صاحب داده) است؛ scopeId شناسه‌ی جلسه است تا /api/files
 * دسترسی متخصص تعیین‌شده و مدیر را از روی جلسه بررسی کند.
 */
export async function saveMocaAudio(opts: { ownerId: string; sessionId: string; file: File; maxMb?: number }) {
  const { file } = opts;
  const maxMb = opts.maxMb ?? 25;
  if (!file || typeof file === "string" || file.size === 0) return { error: "فایل صوتی انتخاب یا ضبط نشده است." } as const;
  if (file.size > maxMb * 1024 * 1024) return { error: `حجم فایل صوتی باید کمتر از ${maxMb} مگابایت باشد.` } as const;
  const input = Buffer.from(await file.arrayBuffer());
  const type = sniffAudio(input);
  if (!type) return { error: "فقط فایل صوتی WebM، MP4/M4A، OGG، WAV یا MP3 پذیرفته می‌شود." } as const;

  await mkdir(UPLOAD_DIR, { recursive: true });
  const storedAs = `${Date.now().toString(36)}-${randomBytes(12).toString("hex")}.${type.ext}`;
  await writeFile(path.join(UPLOAD_DIR, storedAs), input);
  try {
    const upload = await db.upload.create({
      data: {
        ownerId: opts.ownerId,
        kind: "MOCA_AUDIO",
        scopeId: opts.sessionId,
        name: `moca-recording.${type.ext}`,
        mime: type.mime,
        size: input.length,
        storedAs,
      },
    });
    return { upload } as const;
  } catch (error) {
    await unlink(path.join(UPLOAD_DIR, storedAs)).catch(() => {});
    throw error;
  }
}

export async function deleteUpload(id: string) {
  const u = await db.upload.delete({ where: { id } }).catch(() => null);
  if (u) await unlink(path.join(UPLOAD_DIR, u.storedAs)).catch(() => {});
}
