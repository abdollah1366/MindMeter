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
    timestamp: new Date().toISOString(),
  };
  return NextResponse.json(payload, {
    status: database === "ok" ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
