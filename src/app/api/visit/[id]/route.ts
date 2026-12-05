import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { canJoin } from "@/lib/scheduling";
import { loadVisit } from "@/lib/visit";

/**
 * سیگنالینگ و چت ویزیت آنلاین (polling).
 * GET ?since=<ISO>&msgSince=<ISO>  →  سیگنال‌ها و پیام‌های چت از آن زمان به بعد (کلاینت با id تکراری‌ها را حذف می‌کند)
 * POST { type: "signal", kind, payload } | { type: "message", body }
 */
type Ctx = { params: Promise<{ id: string }> };

const KINDS = ["hello", "offer", "answer", "ice", "bye"];
const SIGNAL_MAX_LENGTH = 20_000;
const SIGNAL_TTL_MS = 10 * 60 * 1000;
let lastPruneAt = 0;

/** زمان نامعتبر نباید باعث خطای ۵۰۰ شود. */
function parseDate(raw: string | null, fallback: Date): Date {
  if (!raw) return fallback;
  const value = new Date(raw);
  return Number.isFinite(value.getTime()) ? value : fallback;
}

/** payload سیگنال باید یک شیء JSON باشد، نه متن دلخواه. */
function isValidSignalPayload(payload: unknown): payload is string {
  if (typeof payload !== "string" || !payload || payload.length >= SIGNAL_MAX_LENGTH) return false;
  try {
    const parsed: unknown = JSON.parse(payload);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

/** سیگنال‌های مذاکره‌ی قدیمی دیگر کاربردی ندارند؛ جدول بی‌مرز رشد نکند. */
async function pruneOldSignals(appointmentId: string) {
  const now = Date.now();
  if (now - lastPruneAt < 60_000) return;
  lastPruneAt = now;
  await db.visitSignal
    .deleteMany({
      where: {
        appointmentId,
        kind: { not: "bye" },
        createdAt: { lt: new Date(now - SIGNAL_TTL_MS) },
      },
    })
    .catch(() => {});
}

export async function GET(req: NextRequest, { params }: Ctx) {
  const visit = await loadVisit((await params).id);
  if (!visit) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const sp = req.nextUrl.searchParams;
  const now = new Date();
  const since = parseDate(sp.get("since"), now);
  const msgSince = parseDate(sp.get("msgSince"), new Date(0));
  const a = visit.appointment;
  await pruneOldSignals(a.id);

  const [signals, messages] = await Promise.all([
    db.visitSignal.findMany({
      where: { appointmentId: a.id, fromUserId: { not: visit.user.id }, createdAt: { gte: since } },
      orderBy: { createdAt: "asc" },
    }),
    db.visitMessage.findMany({ where: { appointmentId: a.id, createdAt: { gte: msgSince } }, orderBy: { createdAt: "asc" } }),
  ]);
  const lastSeen = await db.visitSignal.findFirst({
    where: { appointmentId: a.id, fromUserId: { not: visit.user.id }, kind: "hello" },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(
    {
      now: new Date().toISOString(),
      status: a.status,
      // طرف مقابل در ۲۰ ثانیه‌ی اخیر حضور داشته است
      otherOnline: Boolean(lastSeen && Date.now() - lastSeen.createdAt.getTime() < 20_000),
      signals: signals.map((s) => ({ id: s.id, kind: s.kind, payload: s.payload, at: s.createdAt })),
      messages: messages.map((m) => ({ id: m.id, mine: m.userId === visit.user.id, body: m.body, at: m.createdAt })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const visit = await loadVisit((await params).id);
  if (!visit) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const a = visit.appointment;
  if (!canJoin(a)) return NextResponse.json({ error: "closed" }, { status: 409 });

  const body = await req.json().catch(() => null);
  if (body?.type === "signal" && KINDS.includes(body.kind) && isValidSignalPayload(body.payload)) {
    await db.visitSignal.create({ data: { appointmentId: a.id, fromUserId: visit.user.id, kind: body.kind, payload: body.payload } });
    // اولین حضور متخصص، ویزیت را «در حال برگزاری» می‌کند
    if (visit.role === "clinician" && body.kind === "hello" && a.status === "CONFIRMED") {
      await db.appointment.update({ where: { id: a.id }, data: { status: "IN_PROGRESS", startedAt: new Date() } });
    }
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }
  if (body?.type === "message" && typeof body.body === "string" && body.body.trim() && body.body.length <= 2000 && !body.body.includes("[[file:")) {
    await db.visitMessage.create({ data: { appointmentId: a.id, userId: visit.user.id, body: body.body.trim() } });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ error: "bad request" }, { status: 400, headers: { "Cache-Control": "no-store" } });
}
