/**
 * منطق مشترک وبلاگ (بدون وابستگی به سرور یا React).
 * این فایل هم در ادیتور (کلاینت) و هم در نمایش عمومی و اکشن‌های سرور استفاده می‌شود؛
 * بنابراین هیچ import مربوط به دیتابیس یا `server-only` نباید اینجا بیاید.
 */

export const BLOG_BLOCK_TYPES = [
  "paragraph",
  "heading",
  "list",
  "image",
  "video",
  "quote",
  "callout",
  "cta",
  "divider",
] as const;

export type BlogBlockType = (typeof BLOG_BLOCK_TYPES)[number];

export const BLOCK_LABELS: Record<BlogBlockType, string> = {
  paragraph: "پاراگراف",
  heading: "تیتر",
  list: "فهرست",
  image: "تصویر",
  video: "ویدیوی آپارات",
  quote: "نقل‌قول",
  callout: "کادر نکته/هشدار",
  cta: "دکمه‌ی فراخوان",
  divider: "جداکننده",
};

export type ImageWidth = "normal" | "wide";
export type ListStyle = "bullet" | "ordered";
export type CalloutTone = "info" | "tip" | "warning" | "danger";

export type BlogBlock =
  | { type: "paragraph"; text: string }
  | { type: "heading"; text: string; level: 2 | 3 }
  | { type: "list"; items: string[]; style: ListStyle }
  | {
      type: "image";
      src: string;
      alt: string;
      caption: string;
      link: string;
      width: ImageWidth;
    }
  | {
      type: "video";
      url: string;
      caption: string;
      link: string;
      linkLabel: string;
    }
  | { type: "quote"; text: string; source: string }
  | { type: "callout"; tone: CalloutTone; title: string; text: string }
  | { type: "cta"; title: string; text: string; label: string; href: string }
  | { type: "divider" };

export const MAX_BLOCKS = 200;
const MAX_TEXT = 8000;
const MAX_CAPTION = 600;
const MAX_ALT = 300;
const MAX_LABEL = 80;

const CALL_OUT_TONES: CalloutTone[] = ["info", "tip", "warning", "danger"];

/** ساخت یک بخش خالی برای ادیتور */
export function emptyBlock(type: BlogBlockType): BlogBlock {
  switch (type) {
    case "paragraph":
      return { type: "paragraph", text: "" };
    case "heading":
      return { type: "heading", text: "", level: 2 };
    case "list":
      return { type: "list", items: [""], style: "bullet" };
    case "image":
      return { type: "image", src: "", alt: "", caption: "", link: "", width: "normal" };
    case "video":
      return { type: "video", url: "", caption: "", link: "", linkLabel: "" };
    case "quote":
      return { type: "quote", text: "", source: "" };
    case "callout":
      return { type: "callout", tone: "tip", title: "", text: "" };
    case "cta":
      return { type: "cta", title: "", text: "", label: "", href: "" };
    case "divider":
      return { type: "divider" };
  }
}

function cleanText(value: unknown, max = MAX_TEXT): string {
  return typeof value === "string" ? value.replace(/\r\n/g, "\n").trim().slice(0, max) : "";
}

/** آدرس امن: فقط http/https یا مسیر داخلی سایت (که با یک اسلش شروع شود). */
export function safeUrl(raw: unknown, opts: { relative?: boolean; absoluteOnly?: boolean } = {}): string | null {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return null;
  if (value.startsWith("//")) return null;
  if (value.startsWith("/")) {
    if (opts.absoluteOnly || opts.relative === false) return null;
    if (/[\s<>"']/.test(value)) return null;
    return value;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname || !url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function safeImageSrc(raw: unknown): string | null {
  return safeUrl(raw, { relative: true });
}

/** استخراج شناسه‌ی ویدیوی آپارات از لینک صفحه، لینک embed یا خود شناسه. */
export function parseAparat(raw: unknown): { hash: string; watchUrl: string; embedUrl: string } | null {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return null;

  const build = (hash: string) => ({
    hash,
    watchUrl: `https://www.aparat.com/v/${hash}`,
    embedUrl: `https://www.aparat.com/video/video/embed/videohash/${hash}/vt/frame`,
  });

  if (/^[A-Za-z0-9]{3,30}$/.test(value)) return build(value);

  let url: URL;
  try {
    url = new URL(value.startsWith("//") ? `https:${value}` : value);
  } catch {
    return null;
  }
  if (!/(^|\.)aparat\.com$/i.test(url.hostname)) return null;

  const parts = url.pathname.split("/").filter(Boolean);
  let hash: string | undefined;
  const vIndex = parts.indexOf("v");
  if (vIndex >= 0) hash = parts[vIndex + 1];
  if (!hash) {
    const hIndex = parts.indexOf("videohash");
    if (hIndex >= 0) hash = parts[hIndex + 1];
  }
  if (!hash || !/^[A-Za-z0-9]{3,30}$/.test(hash)) return null;
  return build(hash);
}

/** نامک (slug) از عنوان؛ حروف فارسی و لاتین و عدد نگه داشته می‌شود. */
export function slugify(input: string): string {
  return String(input ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^\p{L}\p{N}-]+/gu, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function isValidSlug(value: string): boolean {
  return /^[\p{L}\p{N}-]{3,120}$/u.test(value);
}

export const MAX_CATEGORY_NAME = 60;
export const MAX_CATEGORY_DESCRIPTION = 300;
export const MAX_CATEGORIES = 100;

/** نام گروه را مرتب و محدود می‌کند. */
export function normalizeCategoryName(raw: unknown): string {
  return typeof raw === "string"
    ? raw.replace(/\s+/g, " ").trim().slice(0, MAX_CATEGORY_NAME)
    : "";
}

/**
 * نام و نامک گروه را از ورودی فرم می‌سازد و اعتبارسنجی می‌کند.
 * اگر نامک خالی باشد از نام گروه ساخته می‌شود.
 */
export function categoryFields(
  rawName: unknown,
  rawSlug: unknown,
): { name: string; slug: string } | { error: string } {
  const name = normalizeCategoryName(rawName);
  if (name.length < 2) return { error: "نام گروه باید حداقل ۲ نویسه باشد." };
  const slugInput = typeof rawSlug === "string" && rawSlug.trim() ? rawSlug : name;
  const slug = slugify(slugInput);
  if (!isValidSlug(slug)) {
    return { error: "نامک گروه معتبر نیست؛ فقط حروف، عدد و خط تیره (حداقل ۳ نویسه)." };
  }
  return { name, slug };
}

/** برچسب‌ها را از ورودی متنی (با کاما یا خط جدید) جدا و پاک‌سازی می‌کند. */
export function parseTags(raw: unknown): string[] {
  const value = typeof raw === "string" ? raw : "";
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of value.split(/[,\u060C\n]/)) {
    const tag = part.trim().replace(/\s+/g, " ").slice(0, 30);
    if (!tag) continue;
    const key = tag.toLocaleLowerCase("fa");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= 8) break;
  }
  return out;
}

export function tagsToString(raw: unknown): string {
  return parseTags(raw).join(", ");
}

export function readingMinutesFromText(text: string): number {
  const words = String(text ?? "").trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

export function wordCountFromText(text: string): number {
  return String(text ?? "").trim().split(/\s+/).filter(Boolean).length;
}

/** آیا بخش آن‌قدر خالی است که بتوان بی‌صدا حذفش کرد؟ */
function isBlankBlock(raw: unknown): boolean {
  if (!raw || typeof raw !== "object") return true;
  const b = raw as Record<string, unknown>;
  switch (b.type) {
    case "paragraph":
    case "heading":
    case "quote":
      return !cleanText(b.text);
    case "list":
      return !Array.isArray(b.items) || !b.items.some((item) => cleanText(item));
    case "image":
      return ![b.src, b.alt, b.caption, b.link].some((value) => cleanText(value));
    case "video":
      return ![b.url, b.caption, b.link].some((value) => cleanText(value));
    case "callout":
      return !cleanText(b.text) && !cleanText(b.title);
    case "cta":
      return ![b.title, b.text, b.label, b.href].some((value) => cleanText(value));
    default:
      return false;
  }
}

function sanitizeBlock(input: unknown): { block: BlogBlock } | { error: string } {
  if (!input || typeof input !== "object") return { error: "ساختار بخش معتبر نیست." };
  const b = input as Record<string, unknown>;

  switch (b.type) {
    case "paragraph": {
      const text = cleanText(b.text);
      return text ? { block: { type: "paragraph", text } } : { error: "متن پاراگراف خالی است." };
    }
    case "heading": {
      const text = cleanText(b.text);
      if (!text) return { error: "متن تیتر خالی است." };
      return { block: { type: "heading", text, level: b.level === 3 ? 3 : 2 } };
    }
    case "list": {
      const items = Array.isArray(b.items)
        ? b.items.map((item) => cleanText(item)).filter(Boolean).slice(0, 50)
        : [];
      if (items.length === 0) return { error: "فهرست خالی است." };
      return { block: { type: "list", items, style: b.style === "ordered" ? "ordered" : "bullet" } };
    }
    case "image": {
      const src = safeImageSrc(b.src);
      if (!src) return { error: "آدرس تصویر معتبر نیست؛ لینک http/https یا فایل آپلودشده بگذارید." };
      return {
        block: {
          type: "image",
          src,
          alt: cleanText(b.alt, MAX_ALT),
          caption: cleanText(b.caption, MAX_CAPTION),
          link: safeUrl(b.link, { relative: true }) ?? "",
          width: b.width === "wide" ? "wide" : "normal",
        },
      };
    }
    case "video": {
      const aparat = parseAparat(b.url);
      if (!aparat) return { error: "لینک ویدیوی آپارات معتبر نیست؛ نمونه: https://www.aparat.com/v/abc123" };
      return {
        block: {
          type: "video",
          url: aparat.watchUrl,
          caption: cleanText(b.caption, MAX_CAPTION),
          link: safeUrl(b.link, { relative: true }) ?? "",
          linkLabel: cleanText(b.linkLabel, MAX_LABEL),
        },
      };
    }
    case "quote": {
      const text = cleanText(b.text);
      if (!text) return { error: "متن نقل‌قول خالی است." };
      return { block: { type: "quote", text, source: cleanText(b.source, MAX_ALT) } };
    }
    case "callout": {
      const text = cleanText(b.text);
      if (!text) return { error: "متن کادر خالی است." };
      const tone = CALL_OUT_TONES.includes(b.tone as CalloutTone) ? (b.tone as CalloutTone) : "tip";
      return { block: { type: "callout", tone, title: cleanText(b.title, MAX_LABEL), text } };
    }
    case "cta": {
      const title = cleanText(b.title, MAX_LABEL);
      const label = cleanText(b.label, MAX_LABEL);
      const href = safeUrl(b.href, { relative: true });
      if (!title) return { error: "عنوان دکمه‌ی فراخوان خالی است." };
      if (!label) return { error: "متن دکمه خالی است." };
      if (!href) return { error: "آدرس دکمه معتبر نیست." };
      return { block: { type: "cta", title, text: cleanText(b.text, MAX_CAPTION), label, href } };
    }
    case "divider":
      return { block: { type: "divider" } };
    default:
      return { error: "نوع بخش ناشناخته است." };
  }
}

/**
 * پاک‌سازی و اعتبارسنجی محتوای ارسالی از ادیتور.
 * بخش‌های کاملاً خالی بی‌صدا حذف می‌شوند تا «افزودن اتفاقی» مانع ذخیره نشود.
 */
export function sanitizeBlocks(input: unknown): { blocks: BlogBlock[] } | { error: string } {
  if (!Array.isArray(input)) return { error: "ساختار محتوای مقاله معتبر نیست." };
  const pruned = input.filter((block) => !isBlankBlock(block));
  if (pruned.length > MAX_BLOCKS) return { error: `حداکثر ${MAX_BLOCKS} بخش برای هر مقاله مجاز است.` };

  const blocks: BlogBlock[] = [];
  for (let i = 0; i < pruned.length; i++) {
    const res = sanitizeBlock(pruned[i]);
    if ("error" in res) {
      const raw = pruned[i] as Record<string, unknown>;
      const label = BLOCK_LABELS[raw.type as BlogBlockType] ?? "بخش";
      return { error: `بخش ${i + 1} (${label}): ${res.error}` };
    }
    blocks.push(res.block);
  }
  if (blocks.length === 0) return { error: "حداقل یک بخش محتوا اضافه کنید." };
  return { blocks };
}

/** خواندن امن JSON ذخیره‌شده برای نمایش/ادیتور. */
export function readBlocks(raw: string | null | undefined): BlogBlock[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter(
      (block) => block && typeof block === "object" && typeof (block as { type?: unknown }).type === "string",
    ) as BlogBlock[];
  } catch {
    return [];
  }
}

/** تبدیل مقاله‌های قدیمی (متن ساده) به ساختار بلوکی بدون از دست رفتن محتوا. */
export function blocksFromLegacyBody(body: string): BlogBlock[] {
  const chunks = String(body ?? "")
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  return chunks.map((chunk): BlogBlock => {
    if (chunk.startsWith("### ")) return { type: "heading", level: 3, text: chunk.slice(4).trim() };
    if (chunk.startsWith("## ")) return { type: "heading", level: 2, text: chunk.slice(3).trim() };

    const lines = chunk.split("\n").map((line) => line.trim()).filter(Boolean);
    if (lines.length > 0 && lines.every((line) => line.startsWith("- "))) {
      return {
        type: "list",
        style: "bullet",
        items: lines.map((line) => line.slice(2).trim()).filter(Boolean),
      };
    }
    if (lines.length > 0 && lines.every((line) => /^\d+[.)]\s+/.test(line))) {
      return {
        type: "list",
        style: "ordered",
        items: lines.map((line) => line.replace(/^\d+[.)]\s+/, "").trim()).filter(Boolean),
      };
    }
    return { type: "paragraph", text: chunk };
  });
}

/** متن ساده‌ی مقاله برای ذخیره‌ی جایگزین، شمارش کلمات و خواندن. */
export function blocksToPlainText(blocks: BlogBlock[]): string {
  const parts: string[] = [];
  for (const block of blocks) {
    switch (block.type) {
      case "paragraph":
      case "heading":
      case "quote":
        parts.push(block.text);
        break;
      case "list":
        parts.push(block.items.join("\n"));
        break;
      case "image":
        if (block.alt || block.caption) parts.push([block.alt, block.caption].filter(Boolean).join(" — "));
        break;
      case "video":
        if (block.caption) parts.push(block.caption);
        break;
      case "callout":
        parts.push([block.title, block.text].filter(Boolean).join(": "));
        break;
      case "cta":
        parts.push([block.title, block.text].filter(Boolean).join(": "), block.label);
        break;
      case "divider":
        break;
    }
  }
  return parts.join("\n\n").trim();
}

export function readingMinutes(blocks: BlogBlock[]): number {
  return readingMinutesFromText(blocksToPlainText(blocks));
}

export type HeadingItem = { id: string; text: string; level: 2 | 3 };

/** فهرست تیترها برای ساخت فهرست مطالب. */
export function extractHeadings(blocks: BlogBlock[]): HeadingItem[] {
  return blocks.flatMap((block, index) =>
    block.type === "heading" ? [{ id: `block-${index}`, text: block.text, level: block.level }] : [],
  );
}

export type InlineToken =
  | { type: "text"; value: string }
  | { type: "strong"; value: string }
  | { type: "em"; value: string }
  | { type: "code"; value: string }
  | { type: "link"; value: string; href: string };

const INLINE_PATTERN =
  /(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*|\[[^\]\n]+\]\((?:[^()\s]|\([^()\s]*\))*\))/g;

/**
 * نشانه‌گذاری ساده‌ی درون‌متنی: **بولد**، *ایتالیک*، `کد` و [متن](آدرس).
 * خروجی توکن است تا در React بدون `dangerouslySetInnerHTML` رندر شود.
 */
export function tokenizeInline(input: string): InlineToken[] {
  const text = String(input ?? "");
  const tokens: InlineToken[] = [];
  let last = 0;

  for (const match of text.matchAll(INLINE_PATTERN)) {
    const index = match.index ?? 0;
    if (index > last) tokens.push({ type: "text", value: text.slice(last, index) });
    const raw = match[0];

    if (raw.startsWith("**")) {
      tokens.push({ type: "strong", value: raw.slice(2, -2) });
    } else if (raw.startsWith("`")) {
      tokens.push({ type: "code", value: raw.slice(1, -1) });
    } else if (raw.startsWith("*")) {
      tokens.push({ type: "em", value: raw.slice(1, -1) });
    } else {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(raw);
      const href = link ? safeUrl(link[2], { relative: true }) : null;
      if (link && href) tokens.push({ type: "link", value: link[1], href });
      else tokens.push({ type: "text", value: raw });
    }
    last = index + raw.length;
  }

  if (last < text.length) tokens.push({ type: "text", value: text.slice(last) });
  return tokens;
}
