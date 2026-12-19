import { NextResponse, type NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth/session";
import { canAccessAdminModule } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { careerAudit } from "@/lib/careers/server";
import { faDateTime, parseStoredJson } from "@/lib/careers/admin-ui";
import {
  APPLICATION_SOURCE_LABEL,
} from "@/lib/careers/admin";
import {
  APPLICATION_STATUS_LABEL,
  LEGACY_STATUS_MAP,
  isCareerApplicationStatus,
  normalizeApplicationStatus,
  publicStatusFor,
} from "@/lib/careers/status";
import { CAREER_EXPORT_COLUMNS, toCsv, toXlsx, type ExportRow } from "@/lib/careers/export";
import { DEFAULT_SCORE_BANDS } from "@/lib/careers/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BAND_LABELS = new Map<string, string>(DEFAULT_SCORE_BANDS.map((b) => [b.key, b.label]));
const CONSENT_LABEL: Record<string, string> = {
  APPLICATION_PROCESSING: "پردازش درخواست",
  AI_ANALYSIS: "تحلیل هوشمند",
  AUDIO_STT: "تبدیل صوت به متن",
  TALENT_POOL: "بانک استعدادها",
};
const ASSESSMENT_STATUS_LABEL: Record<string, string> = {
  COMPLETE: "کامل",
  PARTIAL: "ناقص",
  NOT_SCORED: "ارزیابی‌نشده",
};
const MAX_EXPORT_ROWS = 5000;

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function toEnglishDigits(value: string): string {
  return value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

type ExportFilters = { q: string; status: string; positionId: string; source: string; band: string };

function parseFilters(sp: URLSearchParams): ExportFilters {
  const q = (sp.get("q") ?? "").trim().slice(0, 100);
  const statusRaw = (sp.get("status") ?? "").trim().slice(0, 40);
  const status = isCareerApplicationStatus(statusRaw) || Object.hasOwn(LEGACY_STATUS_MAP, statusRaw) ? statusRaw : "";
  const positionId = (sp.get("positionId") ?? "").trim().slice(0, 60);
  const sourceRaw = (sp.get("source") ?? "").trim().toUpperCase();
  const source = sourceRaw === "CAREERS" || sourceRaw === "LEGACY" ? sourceRaw : "";
  const bandRaw = (sp.get("band") ?? "").trim().slice(0, 40);
  const band = /^[A-Za-z0-9_]+$/.test(bandRaw) ? bandRaw : "";
  return { q, status, positionId, source, band };
}

function buildWhere(f: ExportFilters): Prisma.JobApplicationWhereInput {
  const where: Prisma.JobApplicationWhereInput = {};
  if (f.source) where.source = f.source;
  if (f.positionId) where.positionId = f.positionId;
  if (f.q) {
    const upper = toEnglishDigits(f.q).toUpperCase();
    where.OR = [
      { fullName: { contains: f.q } },
      { phone: { contains: f.q } },
      { trackingCode: { contains: upper } },
      { reference: { contains: upper } },
    ];
  }
  if (f.status) {
    if (isCareerApplicationStatus(f.status)) {
      const legacyEquivalents = Object.entries(LEGACY_STATUS_MAP)
        .filter(([, mapped]) => mapped === f.status)
        .map(([rawKey]) => rawKey);
      where.status = { in: [f.status, ...legacyEquivalents] };
    } else {
      where.status = f.status;
    }
  }
  if (f.band) where.careerAssessments = { some: { isCurrent: true, bandKey: f.band } };
  return where;
}

/**
 * خروجی مجاز CSV/XLSX درخواست‌های همکاری.
 * فقط دارندگان ماژول «فرصت‌های همکاری» (ادمین یا منشی مجاز) دسترسی دارند؛ هر خروجی در حسابرسی ثبت می‌شود.
 * فیلترها دقیقاً همان فیلترهای صفحه‌ی مدیریت درخواست‌ها هستند.
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return jsonError("برای دریافت خروجی باید وارد شوید.", 401);
  if (!canAccessAdminModule(user, "careers")) return jsonError("دسترسی غیرمجاز است.", 403);

  const sp = req.nextUrl.searchParams;
  const formatRaw = (sp.get("format") ?? "csv").trim().toLowerCase();
  const format = formatRaw === "xlsx" ? "xlsx" : "csv";
  const filters = parseFilters(sp);
  const where = buildWhere(filters);

  const apps = await db.jobApplication.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: MAX_EXPORT_ROWS,
    select: {
      id: true,
      fullName: true,
      phone: true,
      trackingCode: true,
      reference: true,
      source: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      position: { select: { title: true } },
      formVersion: { select: { version: true, form: { select: { title: true } } } },
      careerAssessments: {
        where: { isCurrent: true },
        take: 1,
        select: { status: true, totalScore: true, bandKey: true, completedWeightPct: true, componentsJson: true },
      },
      careerAIAnalyses: { select: { status: true } },
      careerConsents: { select: { type: true, granted: true, revokedAt: true }, orderBy: { grantedAt: "desc" } },
      careerTalentPool: { select: { active: true, retentionExpiresAt: true, removedAt: true } },
    },
  });

  const now = Date.now();
  const rows: ExportRow[] = apps.map((a) => {
    const cur = a.careerAssessments[0];
    const meta = parseStoredJson<{ bandLabel?: string | null }>(cur?.componentsJson, {});
    const bandLabel = cur?.bandKey ? meta.bandLabel ?? BAND_LABELS.get(cur.bandKey) ?? cur.bandKey : "";
    const scored = Boolean(cur && cur.status !== "NOT_SCORED");
    const internalStatus = normalizeApplicationStatus(a.status);
    const legacyRaw = a.source === "LEGACY" && a.status !== internalStatus ? ` (خام: ${a.status})` : "";
    const pool = a.careerTalentPool;
    const poolLabel = !pool
      ? ""
      : pool.active && pool.retentionExpiresAt.getTime() <= now
        ? "منقضی‌شده"
        : pool.active
          ? "فعال"
          : pool.removedAt
            ? "خارج‌شده"
            : "غیرفعال";
    const consentTypes = Array.from(
      new Set(
        a.careerConsents
          .filter((c) => c.granted && !c.revokedAt)
          .map((c) => CONSENT_LABEL[c.type] ?? c.type),
      ),
    );
    const aiFailed = a.careerAIAnalyses.filter((x) => x.status === "FAILED").length;
    return {
      trackingCode: a.trackingCode ?? "",
      reference: a.reference,
      source: APPLICATION_SOURCE_LABEL[a.source] ?? a.source,
      position: a.position?.title ?? "",
      formVersion: a.formVersion ? `${a.formVersion.form.title} — نسخه‌ی ${a.formVersion.version}` : "",
      fullName: a.fullName,
      phone: a.phone,
      status: `${APPLICATION_STATUS_LABEL[internalStatus]}${legacyRaw}`,
      publicStatus: publicStatusFor(a.status).label,
      submittedAt: faDateTime(a.createdAt),
      updatedAt: faDateTime(a.updatedAt),
      totalScore: scored && cur && cur.totalScore !== null ? Number(cur.totalScore.toFixed(2)) : "",
      bandLabel,
      assessmentStatus: cur ? ASSESSMENT_STATUS_LABEL[cur.status] ?? cur.status : "بدون ارزیابی",
      completedWeightPct: scored && cur ? Number(cur.completedWeightPct.toFixed(1)) : "",
      aiFailed,
      consents: consentTypes.join("، "),
      talentPool: poolLabel,
    };
  });

  // حسابرسی: فقط شناسه‌ها/شمارش/نوع فیلترها ثبت می‌شود، نه مقدار جست‌وجو (ممکن است شماره تماس باشد)
  const auditMeta = {
    format,
    count: rows.length,
    truncated: rows.length === MAX_EXPORT_ROWS,
    filters: {
      hasQuery: Boolean(filters.q),
      status: filters.status || null,
      positionId: filters.positionId || null,
      source: filters.source || null,
      band: filters.band || null,
    },
  };
  await careerAudit({
    actorId: user.id,
    actorRole: user.role,
    action: format === "xlsx" ? "export.xlsx" : "export.csv",
    entityType: "CareerExport",
    meta: auditMeta,
  });
  await audit(user.id, "career.export", { targetType: "CareerExport", meta: auditMeta });

  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 13);
  if (format === "xlsx") {
    const buf = toXlsx(CAREER_EXPORT_COLUMNS, rows, "Applications");
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="careers-export-${stamp}.xlsx"`,
        "Content-Length": String(buf.length),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  const csv = toCsv(CAREER_EXPORT_COLUMNS, rows);
  const csvBuf = Buffer.from(csv, "utf8");
  return new NextResponse(new Uint8Array(csvBuf), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="careers-export-${stamp}.csv"`,
      "Content-Length": String(csvBuf.length),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
