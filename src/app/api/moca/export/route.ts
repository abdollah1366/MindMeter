import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { resolveMocaFeatureFlags } from "@/lib/moca/feature-flags";
import {
  buildMocaBiomarkerRows,
  buildMocaBiomarkersCsv,
  buildMocaItemRows,
  buildMocaItemsCsv,
  buildMocaSummaryRows,
  buildMocaSummaryCsv,
  MOCA_BIOMARKER_HEADERS,
  MOCA_ITEM_HEADERS,
  MOCA_SUMMARY_HEADERS,
  type MocaResearchBiomarkerRow,
  type MocaResearchItemRow,
  type MocaResearchSessionRow,
} from "@/lib/moca/export";
import { buildMocaXlsx } from "@/lib/moca/xlsx.server";

const KINDS = ["summary", "items", "biomarkers"] as const;
const FORMATS = ["csv", "xlsx"] as const;

function parseObject(value: string | null | undefined): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * خروجی پژوهشی ناشناس MoCA (فاز ۵) — فقط مدیر، با ممیزی.
 * شناسه‌ها نمک‌دار هش می‌شوند؛ رونویسی/صوت هرگز صادر نمی‌شود؛
 * نشانگرهای آزمایشی در kind جدا از نمرات استاندارد می‌آیند.
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "unauthenticated" }, { status: 401 });
  if (user.role !== "ADMIN") return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });

  const flags = resolveMocaFeatureFlags();
  if (!flags.researchExportEnabled) {
    return NextResponse.json({ ok: false, error: "export-disabled" }, { status: 503 });
  }

  const kindRaw = req.nextUrl.searchParams.get("kind") ?? "summary";
  const formatRaw = req.nextUrl.searchParams.get("format") ?? "csv";
  const kind = (KINDS as readonly string[]).includes(kindRaw) ? (kindRaw as (typeof KINDS)[number]) : null;
  const format = (FORMATS as readonly string[]).includes(formatRaw) ? (formatRaw as (typeof FORMATS)[number]) : null;
  if (!kind || !format) return NextResponse.json({ ok: false, error: "invalid-kind-format" }, { status: 400 });

  const salt = process.env.MOCA_RESEARCH_SALT?.trim() || "mindmeter-moca-dev";
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `moca-research-${kind}-${stamp}.${format}`;

  let headers: string[];
  let rows: (string | number | boolean | null)[][];
  let csv: string | null = null;

  if (kind === "summary") {
    const sessions = await db.mocaSession.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        patientId: true,
        administrationMode: true,
        status: true,
        age: true,
        educationYears: true,
        startedAt: true,
        completedAt: true,
        rawTotalScore: true,
        educationAdjustment: true,
        adjustedTotalScore: true,
        interruptionFlagged: true,
        version: { select: { contentVersion: true } },
        domainScores: { select: { domain: true, score: true } },
      },
    });
    const mapped: MocaResearchSessionRow[] = sessions.map((session) => ({
      patientId: session.patientId,
      contentVersion: session.version.contentVersion,
      administrationMode: session.administrationMode,
      status: session.status,
      age: session.age,
      educationYears: session.educationYears,
      startedAt: session.startedAt ?? session.completedAt ?? new Date(0),
      completedAt: session.completedAt,
      rawTotalScore: session.rawTotalScore,
      educationAdjustment: session.educationAdjustment,
      adjustedTotalScore: session.adjustedTotalScore,
      interruptionFlagged: session.interruptionFlagged,
      domainScores: Object.fromEntries(session.domainScores.map((row) => [row.domain, row.score])) as MocaResearchSessionRow["domainScores"],
    }));
    headers = [...MOCA_SUMMARY_HEADERS];
    rows = buildMocaSummaryRows(mapped, salt);
    csv = format === "csv" ? buildMocaSummaryCsv(mapped, salt) : null;
  } else if (kind === "items") {
    const responses = await db.mocaResponse.findMany({
      orderBy: [{ sessionId: "asc" }, { itemKey: "asc" }],
      select: {
        itemKey: true,
        domain: true,
        score: true,
        missing: true,
        cueLevel: true,
        session: { select: { patientId: true } },
        item: { select: { maxScore: true } },
      },
    });
    const mapped: MocaResearchItemRow[] = responses.map((response) => ({
      patientId: response.session.patientId,
      itemKey: response.itemKey,
      domain: response.domain,
      maxScore: response.item?.maxScore ?? 0,
      score: response.score,
      missing: response.missing,
      cueLevel: response.cueLevel,
      qualityFlags: [],
    }));
    headers = [...MOCA_ITEM_HEADERS];
    rows = buildMocaItemRows(mapped, salt);
    csv = format === "csv" ? buildMocaItemsCsv(mapped, salt) : null;
  } else {
    const evaluations = await db.mocaAiEvaluation.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        rationaleJson: true,
        session: { select: { patientId: true } },
      },
    });
    const seen = new Set<string>();
    const mapped: MocaResearchBiomarkerRow[] = [];
    for (const evaluation of evaluations) {
      const rationale = parseObject(evaluation.rationaleJson);
      const result = (rationale.result && typeof rationale.result === "object" ? rationale.result : {}) as {
        itemId?: string;
        biomarkers?: Record<string, unknown>;
      };
      const itemKey = result.itemId ?? "unknown";
      const dedupeKey = `${evaluation.session.patientId}:${itemKey}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      for (const [biomarker, value] of Object.entries(result.biomarkers ?? {})) {
        if (value === null || value === undefined) continue;
        mapped.push({
          patientId: evaluation.session.patientId,
          itemKey,
          biomarker,
          value: value as number | string | boolean,
        });
      }
    }
    headers = [...MOCA_BIOMARKER_HEADERS];
    rows = buildMocaBiomarkerRows(mapped, salt);
    csv = format === "csv" ? buildMocaBiomarkersCsv(mapped, salt) : null;
  }

  await audit(user.id, "moca.export", { meta: { kind, format, rows: rows.length } });

  if (format === "xlsx") {
    const body = buildMocaXlsx(headers, rows);
    return new NextResponse(new Uint8Array(body), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  }
  return new NextResponse(csv ?? "", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
