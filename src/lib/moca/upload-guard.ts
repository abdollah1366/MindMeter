/**
 * محافظ آپلود (فاز ۱۳) — خواندن جریانی بدنه با سقف سخت بایت.
 *
 * برخلاف اتکای صرف به هدر Content-Length، بایت‌های واقعی شمرده و به‌محض
 * عبور از سقف جریان قطع می‌شود؛ حافظه‌ی سرور به MAX_BODY محدود می‌ماند.
 */

export class BodyTooLargeError extends Error {
  readonly code = "too-large" as const;
  constructor(readonly limit: number) {
    super(`body exceeds ${limit} bytes`);
  }
}

export async function readBodyWithLimit(
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number,
): Promise<Buffer> {
  if (!body) throw new BodyTooLargeError(maxBytes);
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new BodyTooLargeError(maxBytes);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, total);
}
