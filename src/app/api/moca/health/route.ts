import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { resolveMocaFeatureFlags } from "@/lib/moca/feature-flags";

/**
 * سلامت ماژول MoCA برای پایش بتا (فاز ۶) — بدون اطلاعات حساس.
 * وضعیت پایگاه داده، روشن/خاموش بودن پرچم‌ها و پیکربندی‌شدن STT را گزارش می‌کند؛
 * هیچ کلید/نشانی‌ای را فاش نمی‌کند و برای احراز هویت لازم ندارد.
 */
export async function GET() {
  const flags = resolveMocaFeatureFlags();
  let database: "ok" | "down" = "down";
  try {
    await db.$queryRaw`SELECT 1`;
    database = "ok";
  } catch {
    database = "down";
  }
  // ارائه‌دهنده‌ی مؤثر دقیقاً مثل createMocaSttProviderFromEnv (stt.server.ts):
  // صرفِ وجود endpoint بدون انتخاب provider به‌معنای پیکربندی‌شده نیست (حسابرسی فاز ۶).
  const sttProvider = process.env.MOCA_STT_PROVIDER?.trim().toLowerCase() || "";
  const localEndpoint = sttProvider === "local-whisper" ? process.env.MOCA_WHISPER_ENDPOINT?.trim() || "" : "";
  const externalConfigured =
    sttProvider === "external" &&
    flags.externalAiEnabled &&
    Boolean(process.env.MOCA_STT_ENDPOINT?.trim()) &&
    Boolean(process.env.MOCA_STT_API_KEY?.trim());
  let sttService: "reachable" | "unreachable" | "not-configured" | "external-unprobed" = "not-configured";
  if (localEndpoint) {
    try {
      const base = new URL(localEndpoint).origin;
      const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(800), cache: "no-store" });
      sttService = res.ok ? "reachable" : "unreachable";
    } catch {
      sttService = "unreachable";
    }
  } else if (externalConfigured) {
    sttService = "external-unprobed";
  }

  // صف پردازش و فضای ضبط (فاز ۸) — فقط شمارنده‌ها، بدون شناسه/متن بیمار.
  let queue = { pending: 0, processing: 0, failed: 0, flagged: 0 };
  let audioStorageMb = 0;
  if (database === "ok") {
    try {
      const [pending, processing, failed, storageAgg] = await Promise.all([
        db.mocaResponse.count({ where: { processingStatus: "PENDING" } }),
        db.mocaResponse.count({ where: { processingStatus: "PROCESSING" } }),
        db.mocaResponse.count({ where: { processingStatus: "FAILED" } }),
        db.upload.aggregate({ where: { kind: "MOCA_AUDIO" }, _sum: { size: true } }),
      ]);
      const flagged = await db.mocaResponse.count({
        where: { transcriptionJson: { contains: "qualityFlags" } },
      });
      queue = { pending, processing, failed, flagged };
      audioStorageMb = storageAgg._sum.size ? Math.round((storageAgg._sum.size / 1024 / 1024) * 10) / 10 : 0;
    } catch {
      // شمارنده‌ها تزئینی‌اند؛ خرابی‌شان سلامت ماژول را degraded نمی‌کند.
    }
  }

  let cvService: "reachable" | "unreachable" | "not-configured" = "not-configured";
  const cvEndpoint = process.env.MOCA_CV_ENDPOINT?.trim();
  if (cvEndpoint) {
    try {
      const res = await fetch(`${cvEndpoint.replace(/\/$/, "")}/ready`, {
        signal: AbortSignal.timeout(800),
        cache: "no-store",
      });
      cvService = res.ok ? "reachable" : "unreachable";
    } catch {
      cvService = "unreachable";
    }
  }
  const payload = {
    module: "moca",
    status: database === "ok" ? "ok" : "degraded",
    database,
    flags: {
      demoEnabled: flags.demoEnabled,
      researchEnabled: flags.researchEnabled,
      aiScoringEnabled: flags.aiScoringEnabled,
      researchExportEnabled: flags.researchExportEnabled,
      pdfReportEnabled: flags.pdfReportEnabled,
      remoteEnabled: flags.remoteEnabled,
      externalAiEnabled: flags.externalAiEnabled,
      clinicalModeEnabled: flags.clinicalModeEnabled,
    },
    sttConfigured: Boolean(localEndpoint) || externalConfigured,
    sttService,
    cvService,
    queue,
    audioStorageMb,
    timestamp: new Date().toISOString(),
  };
  return NextResponse.json(payload, {
    status: database === "ok" ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
