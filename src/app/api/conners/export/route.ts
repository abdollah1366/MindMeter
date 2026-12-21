import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { toCsv, type ExportColumn, type ExportRow } from "@/lib/careers/export";
import { clinicianCanAccessConnersSubject, getApprovedClinicianProfile } from "@/lib/conners/conners.server";
import { connersTimepointLabel } from "@/lib/conners/types";
import type { ConnersScaleScore } from "@/lib/conners/scoring";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function parseScores(json: string): ConnersScaleScore[] {
  try {
    const v = JSON.parse(json) as unknown;
    return Array.isArray(v) ? (v as ConnersScaleScore[]) : [];
  } catch {
    return [];
  }
}

/** خروجی CSV نتایج کانرز یک آزمودنی برای متخصص سازنده/دارای رضایت یا مدیر */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return jsonError("برای دریافت خروجی باید وارد شوید.", 401);
  const subjectId = (req.nextUrl.searchParams.get("subjectId") ?? "").trim().slice(0, 60);
  if (!subjectId) return jsonError("شناسه آزمودنی لازم است.", 400);

  const subject = await db.connersSubject.findUnique({ where: { id: subjectId } });
  if (!subject) return jsonError("آزمودنی یافت نشد.", 404);

  let allowed = user.role === "ADMIN" || subject.patientUserId === user.id;
  if (!allowed) {
    const profile = await getApprovedClinicianProfile(user.id);
    if (profile?.status === "APPROVED") {
      allowed = await clinicianCanAccessConnersSubject(profile.id, user.id, subject);
    }
  }
  if (!allowed) return jsonError("دسترسی غیرمجاز است.", 403);

  const results = await db.connersResult.findMany({
    where: { subjectId },
    orderBy: { completedAt: "asc" },
    include: { session: { select: { respondentType: true, timepoint: true, timepointLabel: true, administrationMode: true, interventionStartDate: true, medicationNote: true } } },
  });

  const scaleKeys: { key: string; title: string }[] = [];
  for (const r of results) {
    for (const s of parseScores(r.scoresJson)) {
      if (!scaleKeys.some((x) => x.key === s.key)) scaleKeys.push({ key: s.key, title: s.title });
    }
  }
  const itemIds: string[] = [];
  for (const r of results) {
    try {
      const parsed = JSON.parse(r.answersJson) as Record<string, unknown>;
      for (const k of Object.keys(parsed)) if (!itemIds.includes(k)) itemIds.push(k);
    } catch {}
  }
  itemIds.sort((a, b) => Number(a.replace("q", "")) - Number(b.replace("q", "")));
  const itemColumns: ExportColumn[] = itemIds.map((qid) => ({ key: qid, header: `پاسخ گویه ${qid.replace("q", "")}`, width: 10 }));
  const columns: ExportColumn[] = [
    { key: "resultId", header: "شناسه نتیجه", width: 22 },
    { key: "completedAt", header: "تاریخ تکمیل", width: 20 },
    { key: "testSlug", header: "فرم", width: 18 },
    { key: "respondentType", header: "پاسخ‌دهنده", width: 14 },
    { key: "timepoint", header: "نقطه زمانی", width: 18 },
    { key: "licenseStatus", header: "وضعیت مجوز", width: 14 },
    { key: "interventionStartDate", header: "تاریخ شروع مداخله", width: 18 },
    { key: "medicationNote", header: "دارو/مداخله ثبت‌شده", width: 24 },
    ...itemColumns,
    ...scaleKeys.flatMap((s) => [
      { key: `${s.key}__raw`, header: `${s.title} (خام)`, width: 16 },
      { key: `${s.key}__t`, header: `${s.title} (T)`, width: 12 },
    ]),
  ];
  const rows: ExportRow[] = results.map((r) => {
    const scores = new Map(parseScores(r.scoresJson).map((s) => [s.key, s]));
    let parsedAnswers: Record<string, unknown> = {};
    try {
      const v = JSON.parse(r.answersJson) as unknown;
      if (v && typeof v === "object" && !Array.isArray(v)) parsedAnswers = v as Record<string, unknown>;
    } catch {}
    const row: ExportRow = {
      resultId: r.id,
      completedAt: r.completedAt.toISOString(),
      testSlug: r.testSlug,
      respondentType: r.session.respondentType,
      timepoint: connersTimepointLabel(r.session.timepoint, r.session.timepointLabel),
      licenseStatus: r.licenseStatus,
      interventionStartDate: r.session.interventionStartDate?.toISOString() ?? "",
      medicationNote: r.session.medicationNote ?? "",
    };
    for (const s of scaleKeys) {
      const score = scores.get(s.key);
      row[`${s.key}__raw`] = score?.raw ?? "";
      row[`${s.key}__t`] = score?.tScore ?? "";
    }
    for (const qid of itemIds) {
      row[qid] = typeof parsedAnswers[qid] === "number" ? parsedAnswers[qid] : "";
    }
    return row;
  });

  await audit(user.id, "conners.export", { targetType: "ConnersSubject", targetId: subjectId, meta: { count: rows.length } });
  const csv = toCsv(columns, rows);
  const buf = Buffer.from(csv, "utf8");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 13);
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="conners-results-${stamp}.csv"`,
      "Content-Length": String(buf.length),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
