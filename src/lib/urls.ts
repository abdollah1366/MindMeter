/**
 * اعتبارسنجی آدرس‌ها؛ مشترک بین وبلاگ، تیم و بقیه‌ی بخش‌ها.
 * فقط http/https یا مسیر داخلی سایت (که با یک اسلش شروع شود) پذیرفته می‌شود.
 */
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
