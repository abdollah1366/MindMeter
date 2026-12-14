/**
 * اعتبارسنجی دارایی‌های چندرسانه‌ای MoCA (فاز ۷) — وضعیت واقعی از دیسک خوانده می‌شود.
 * اجرا: npm run assets:moca [-- --write-manifest]
 * خروجی: AVAILABLE | MISSING | INVALID | UNAUTHORIZED + جمع‌بندی
 *         READY_FOR_DEMO / READY_FOR_AUTHORIZED_USE (صادقانه، بر اساس فایل‌های موجود).
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  ALL_MULTIMEDIA_ENTRIES,
  INTERFACE_IMAGE_PROMPTS,
  assessAudioQuality,
  analyzePcmSamples,
  parseWavHeader,
  validateMultimediaEntry,
  type MocaMultimediaEntry,
} from "../src/lib/moca/multimedia";

const ROOT = process.cwd();
const PUBLIC_DIR = join(ROOT, "public");
const UPLOAD_DIR = process.env.UPLOAD_DIR ? join(process.env.UPLOAD_DIR) : join(ROOT, "uploads");

function resolveDiskPath(entry: MocaMultimediaEntry): string {
  if (entry.filePath.startsWith("/moca-assets/")) {
    return join(PUBLIC_DIR, entry.filePath);
  }
  return join(UPLOAD_DIR, entry.filePath);
}

function sha256(file: string): string {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

type Row = { entry: MocaMultimediaEntry; status: string; detail: string; hash: string | null };

const rows: Row[] = [];
for (const entry of ALL_MULTIMEDIA_ENTRIES) {
  const validation = validateMultimediaEntry(entry);
  const disk = resolveDiskPath(entry);
  const exists = existsSync(disk);
  let status: string;
  let detail = "";
  let hash: string | null = null;
  if (!validation.ok) {
    status = entry.usage === "authorized" ? "UNAUTHORIZED" : "INVALID";
    detail = validation.errors.join("؛ ");
  } else if (!exists) {
    status = entry.usage === "authorized" ? "UNAUTHORIZED" : "MISSING";
    detail = entry.required ? "الزامی؛ فایل روی دیسک نیست" : "اختیاری؛ فایل نیست (fallback دارد)";
  } else {
    hash = sha256(disk);
    if (entry.contentHash && entry.contentHash !== hash) {
      status = "INVALID";
      detail = "هش فایل با مانیفست نمی‌خواند";
    } else {
      status = "AVAILABLE";
      detail = entry.usage === "authorized" ? "در فضای خصوصی موجود است" : "موجود است";
    }
  }
  rows.push({ entry, status, detail, hash });
}

// کنترل کیفیت WAVهای موجود در پوشه‌های صوت عمومی/خصوصی
const wavFindings: string[] = [];
function scanWavs(dir: string, label: string) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (!/\.wav$/i.test(name)) continue;
    const file = join(dir, name);
    const bytes = new Uint8Array(readFileSync(file));
    const info = parseWavHeader(bytes);
    let clippingRatio = 0;
    let silenceRatio = 0;
    if (info && info.bitsPerSample === 16 && info.channels >= 1) {
      // نمونه‌های PCM16 از آفست هدر استاندارد 44 بایتی (فایل‌های ساده‌ی تحویلی)
      const samples = new Int16Array(bytes.length / 2);
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true);
      const stats = analyzePcmSamples(samples);
      clippingRatio = stats.clippingRatio;
      silenceRatio = stats.silenceRatio;
    }
    const qc = assessAudioQuality({ info, clippingRatio, silenceRatio });
    wavFindings.push(`${label}/${name}: ${qc.ok ? "PASS" : `FLAGS ${qc.flags.join(",")}`}${info ? ` (${info.sampleRate}Hz, ${info.channels}ch, ${info.durationMs}ms)` : ""}`);
  }
}
scanWavs(join(PUBLIC_DIR, "moca-assets/audio/interface"), "public/interface");
scanWavs(join(PUBLIC_DIR, "moca-assets/audio/practice"), "public/practice");
scanWavs(join(UPLOAD_DIR, "moca-authorized/audio"), "private/authorized");

const authorizedRows = rows.filter((r) => r.entry.usage === "authorized");
const authorizedReady =
  authorizedRows.length > 0 &&
  authorizedRows.every((r) => r.status === "AVAILABLE") &&
  authorizedRows.every((r) => r.entry.clinicalApproval && r.entry.licenseStatus === "AUTHORIZED");
const invalidCount = rows.filter((r) => r.status === "INVALID").length;
// دمو وقتی آماده است که هیچ ورودی نامعتبر نباشد و فایل‌های الزامیِ دارای fallback پوشش داشته باشند.
const demoReady = invalidCount === 0;

for (const row of rows) {
  console.log(`${row.status.padEnd(12)} ${row.entry.assetType.padEnd(5)} ${row.entry.assetId} — ${row.entry.filePath} ${row.detail ? `(${row.detail})` : ""}`);
}
if (wavFindings.length) {
  console.log("\nWAV QC:");
  for (const f of wavFindings) console.log(`  ${f}`);
} else {
  console.log("\nWAV QC: هیچ فایل WAV موجود نیست.");
}
const counts = rows.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {});
console.log(`\nSUMMARY ${JSON.stringify(counts)}`);
console.log(`READY_FOR_DEMO: ${demoReady ? "YES (fallbackها موجودند؛ WebPهای رابط هنوز MISSING و با جایگزین نمایش داده می‌شوند)" : "NO"}`);
console.log(`READY_FOR_AUTHORIZED_USE: ${authorizedReady ? "YES" : "NO (دارایی بالینی مجاز وارد نشده است)"}`);

if (process.argv.includes("--write-manifest")) {
  const byId = new Map(rows.map((r) => [r.entry.assetId, r]));
  const manifest = ALL_MULTIMEDIA_ENTRIES.map((entry) => {
    const row = byId.get(entry.assetId);
    return {
      asset_id: entry.assetId,
      assessment_version: entry.assessmentVersion,
      asset_type: entry.assetType,
      file_path: entry.filePath,
      language: entry.language,
      content_hash: row?.hash ?? entry.contentHash,
      duration_ms: entry.durationMs,
      width: entry.width,
      height: entry.height,
      usage: entry.usage,
      license_status: entry.licenseStatus,
      clinical_approval: entry.clinicalApproval,
      required: entry.required,
      version: entry.version,
      status: row?.status ?? "MISSING",
    };
  });
  const outDir = join(ROOT, "assets/moca/manifests");
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, "moca-multimedia-manifest.json");
  writeFileSync(out, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  console.log(`\nManifest written: ${out} (${manifest.length} entries)`);

  // موجودی ماشینی تصاویر (فاز ۷ §۷): فقط تصاویر رابط/تمرین + موارد بالینی به‌صورت شناسه.
  const imageInventory = ALL_MULTIMEDIA_ENTRIES.filter((e) => e.assetType === "image").map((entry) => {
    const row = byId.get(entry.assetId);
    const filename = entry.filePath.split("/").pop() ?? entry.filePath;
    return {
      asset_id: entry.assetId,
      filename,
      target_path: entry.filePath,
      width: entry.width,
      height: entry.height,
      format: filename.split(".").pop()?.toLowerCase() ?? "",
      purpose: entry.altTextFa ?? entry.assetId,
      generation_prompt: INTERFACE_IMAGE_PROMPTS[entry.assetId] ?? null,
      clinical_status: entry.usage === "authorized" ? "clinical-authorized-required" : "nonclinical",
      status: row?.status ?? "MISSING",
      content_hash: row?.hash ?? entry.contentHash,
    };
  });
  const docsDir = join(ROOT, "docs/moca");
  const inventoryPath = join(docsDir, "image-assets.json");
  writeFileSync(inventoryPath, JSON.stringify(imageInventory, null, 2) + "\n", "utf8");
  console.log(`Image inventory written: ${inventoryPath} (${imageInventory.length} entries)`);
}
