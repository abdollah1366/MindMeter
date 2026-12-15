import { NextResponse, type NextRequest } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { canAccessMocaSession } from "@/lib/moca/access";
import { resolveMocaActor } from "@/lib/moca/access.server";
import { ALL_MULTIMEDIA_ENTRIES, STIMULUS_TOKEN_TO_ASSET } from "@/lib/moca/multimedia";
import { UPLOAD_DIR } from "@/lib/uploads";

const MIME: Record<string, string> = { webp: "image/webp", svg: "image/svg+xml" };

/**
 * تحویل امن محرک آزمایشی (فاز ۱۰): توکن مات (s1..s3/cube1) → فایل خصوصی.
 * دسترسی: جلسه‌ی مشخص با canAccess، یا پیش‌نمایش ADMIN‏ (?admin=1).
 * نام حیوان/پاسخ در URL یا هدر نمی‌آید؛ پاسخ‌ها هرگز از این مسیر فاش نمی‌شوند.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const assetId = STIMULUS_TOKEN_TO_ASSET[token];
  const entry = assetId ? ALL_MULTIMEDIA_ENTRIES.find((e) => e.assetId === assetId) : undefined;
  if (!entry) return new NextResponse("Not found", { status: 404 });

  const user = await getCurrentUser();
  if (!user) return new NextResponse("Not found", { status: 404 });

  const sessionId = req.nextUrl.searchParams.get("sessionId")?.trim() || "";
  const adminPreview = req.nextUrl.searchParams.get("admin") === "1";
  if (sessionId) {
    const session = await db.mocaSession.findUnique({
      where: { id: sessionId },
      select: { patientId: true, specialistId: true },
    });
    if (!session || !canAccessMocaSession(await resolveMocaActor(user), session)) {
      return new NextResponse("Not found", { status: 404 });
    }
  } else if (!(adminPreview && user.role === "ADMIN")) {
    return new NextResponse("Not found", { status: 404 });
  }

  const ext = entry.filePath.split(".").pop()?.toLowerCase() ?? "";
  const mime = MIME[ext];
  if (!mime) return new NextResponse("Not found", { status: 404 });
  let bytes: Buffer;
  try {
    bytes = await readFile(join(UPLOAD_DIR, entry.filePath));
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
  await audit(user.id, "moca.stimulus.view", { targetType: "MocaMultimediaAsset", targetId: token, meta: { sessionId: sessionId || null } });
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": mime,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
