import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { readUploadFile } from "@/lib/uploads";
import { audit } from "@/lib/audit";
import { canAccessAdminModule } from "@/lib/auth/permissions";
import { canAccessMocaSession } from "@/lib/moca/access";
import { resolveMocaActor } from "@/lib/moca/access.server";

/**
 * دریافت فایل با بررسی مجوز:
 * - AVATAR، BLOG_IMAGE و TEAM_IMAGE: عمومی
 * - DOCUMENT: صاحب فایل و ادمین
 * - CHAT: دو طرف همان ویزیت
 * - APPLICANT_AUDIO: فقط ادمین (متقاضی همکاری به آن دسترسی ندارد)
 * - MOCA_AUDIO / MOCA_DRAWING: بیمار صاحب جلسه، متخصص تعیین‌شده یا ادمین (از روی جلسه)
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await db.upload.findUnique({ where: { id } });
  if (!u) return new NextResponse("Not found", { status: 404 });

  if (u.kind === "MOCA_AUDIO" || u.kind === "MOCA_DRAWING") {
    const user = await getCurrentUser();
    if (!user) return new NextResponse("Not found", { status: 404 });
    let ok = user.role === "ADMIN" || user.id === u.ownerId;
    if (!ok && u.scopeId) {
      const session = await db.mocaSession.findUnique({
        where: { id: u.scopeId },
        select: { patientId: true, specialistId: true },
      });
      ok = Boolean(session && canAccessMocaSession(await resolveMocaActor(user), session));
    }
    if (!ok) return new NextResponse("Not found", { status: 404 });
    if (user.id !== u.ownerId) {
      await audit(user.id, "moca.file.view", { targetType: "Upload", targetId: u.id, meta: { kind: u.kind } });
    }
  } else if (u.kind === "APPLICANT_AUDIO") {
    // فایل صوتی اختیاری درخواست‌های همکاری: فقط مدیر یا دارنده‌ی مجاز ماژول «فرصت‌های همکاری»
    const user = await getCurrentUser();
    if (!user) return new NextResponse("Not found", { status: 404 });
    if (user.role !== "ADMIN" && !canAccessAdminModule(user, "careers")) return new NextResponse("Not found", { status: 404 });
    await audit(user.id, "application.audio.view", { targetType: "Upload", targetId: u.id, meta: { module: "careers" } });
    if (user.role !== "ADMIN") {
      await db.careerAuditLog
        .create({
          data: {
            actorId: user.id,
            actorRole: user.role,
            action: "audio.view",
            entityType: "Upload",
            entityId: u.id,
            metaJson: JSON.stringify({ ownerId: u.ownerId }),
          },
        })
        .catch(() => {});
    }
  } else if (u.kind === "CONNERS_REFERENCE") {
    // سند مرجع علمی کانرز: فقط ادمین یا دارنده‌ی ماژول «ارزیابی کانرز»
    const user = await getCurrentUser();
    if (!user) return new NextResponse("Not found", { status: 404 });
    if (user.role !== "ADMIN" && !canAccessAdminModule(user, "conners")) return new NextResponse("Not found", { status: 404 });
    await audit(user.id, "conners.reference.view", { targetType: "Upload", targetId: u.id });
  } else if (u.kind === "CAREER_DOCUMENT") {
    // مدرک/نمونه‌کار متقاضی: فقط صاحب فایل یا مدیر دارای مجوز ماژول همکاری
    const user = await getCurrentUser();
    if (!user) return new NextResponse("Not found", { status: 404 });
    const owner = user.id === u.ownerId;
    const careersAdmin = canAccessAdminModule(user, "careers");
    if (!owner && !careersAdmin) return new NextResponse("Not found", { status: 404 });
    if (!owner) {
      await db.careerAuditLog
        .create({
          data: {
            actorId: user.id,
            actorRole: user.role,
            action: "document.view",
            entityType: "Upload",
            entityId: u.id,
            metaJson: JSON.stringify({ ownerId: u.ownerId }),
          },
        })
        .catch(() => {});
      await audit(user.id, "career.document.view", { targetType: "Upload", targetId: u.id });
    }
  } else if (u.kind !== "AVATAR" && u.kind !== "BLOG_IMAGE" && u.kind !== "TEAM_IMAGE") {
    const user = await getCurrentUser();
    let ok = Boolean(user && (user.id === u.ownerId || (u.kind === "DOCUMENT" && user.role === "ADMIN")));
    if (!ok && user && u.kind === "CHAT" && u.scopeId) {
      const a = await db.appointment.findUnique({ where: { id: u.scopeId }, include: { clinician: { select: { userId: true } } } });
      ok = Boolean(a && (a.patientId === user.id || a.clinician.userId === user.id));
    }
    if (!ok) return new NextResponse("Not found", { status: 404 });
    if (u.kind === "DOCUMENT" && user!.id !== u.ownerId) await audit(user!.id, "document.view", { targetType: "Upload", targetId: u.id, meta: { owner: u.ownerId } });
  }

  let body: Buffer;
  try {
    body = await readUploadFile(u.storedAs);
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
  const inline = u.mime.startsWith("image/") || u.mime.startsWith("audio/");
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": u.mime,
      "Content-Length": String(body.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="file.${u.storedAs.split(".").pop()}"; filename*=UTF-8''${encodeURIComponent(u.name)}`,
      "Cache-Control":
        u.kind === "AVATAR" || u.kind === "BLOG_IMAGE" || u.kind === "TEAM_IMAGE"
          ? "public, max-age=31536000, immutable"
          : "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": u.mime.startsWith("audio/") ? "default-src 'none'" : "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
