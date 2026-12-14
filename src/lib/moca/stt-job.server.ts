import "server-only";

/**
 * کار ناهمگن رونویسی MoCA (فاز ۳ دیجیتال) — روی سرور، ایدمپوتنت.
 *
 * جریان: پاسخ + ضبط صوتی آن → هش صوت → اگر همین (responseId, hash) قبلاً
 * COMPLETED شده باشد همان نتیجه برمی‌گردد؛ وگرنه پردازش با ارائه‌دهنده‌ی
 * پیکربندی‌شده (محلی/خارجی) اجرا و وضعیت روی MocaResponse ذخیره می‌شود.
 * شکست پردازش فقط processingStatus=FAILED می‌گذارد و هرگز score/missing
 * پاسخ را تغییر نمی‌دهد.
 */

import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { readUploadFile } from "@/lib/uploads";
import {
  isTransientSttError,
  normalizeTranscription,
  sttRetryDelayMs,
  transcriptionJobKey,
  type MocaSttProvider,
  type MocaTranscriptionResult,
} from "./stt";
import { createMocaSttProviderFromEnv } from "./stt.server";
import { detectTranscriptionFlags, transcriptsDisagree } from "./transcription-quality";

const running = new Set<string>();

/* گیت هم‌روندی (فاز ۸): سقف جاب‌های هم‌زمان روی یک پروسس؛ بقیه در صف حافظه منتظر می‌مانند. */
function maxConcurrentJobs(): number {
  const raw = Number(process.env.MOCA_STT_MAX_CONCURRENT);
  return Number.isInteger(raw) && raw >= 1 && raw <= 20 ? raw : 2;
}
let activeJobs = 0;
const jobWaiters: Array<() => void> = [];
async function acquireJobSlot(): Promise<void> {
  if (activeJobs < maxConcurrentJobs()) {
    activeJobs++;
    return;
  }
  await new Promise<void>((resolve) => jobWaiters.push(resolve));
  activeJobs++;
}
function releaseJobSlot(): void {
  activeJobs = Math.max(0, activeJobs - 1);
  const next = jobWaiters.shift();
  if (next) next();
}

async function transcribeWithRetry(
  provider: MocaSttProvider,
  request: Parameters<MocaSttProvider["transcribe"]>[0],
): Promise<MocaTranscriptionResult> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await provider.transcribe(request);
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : "transcription-failed";
      if (attempt >= 3 || !isTransientSttError(message)) throw error;
      await new Promise((resolve) => setTimeout(resolve, sttRetryDelayMs(attempt)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("transcription-failed");
}

export type TranscriptionJobOutcome = {
  status: "COMPLETED" | "FAILED" | "SKIPPED_ALREADY_DONE" | "NOT_FOUND";
  provider: string | null;
  model: string | null;
  confidence: number | null;
  error?: string;
};

function parseObject(value: string | null | undefined): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function runTranscriptionJob(
  responseId: string,
  opts: { force?: boolean } = {},
): Promise<TranscriptionJobOutcome> {
  const response = await db.mocaResponse.findUnique({
    where: { id: responseId },
    include: {
      session: { select: { id: true } },
    },
  });
  if (!response) return { status: "NOT_FOUND", provider: null, model: null, confidence: null };

  const recording = await db.mocaAudioRecording.findFirst({
    where: { OR: [{ responseId }, { sessionId: response.sessionId, itemKey: response.itemKey }] },
    orderBy: { createdAt: "desc" },
    include: { upload: { select: { storedAs: true, mime: true } } },
  });
  if (!recording?.upload) {
    return { status: "FAILED", provider: null, model: null, confidence: null, error: "recording-not-found" };
  }

  let buffer: Buffer;
  let jobKey: string;
  const existing = parseObject(response.transcriptionJson);
  try {
    buffer = await readUploadFile(recording.upload.storedAs);
    const audioHash = createHash("sha256").update(buffer).digest("hex");
    jobKey = transcriptionJobKey(responseId, audioHash);
  } catch (error) {
    // فایل خوانده نشد: وضعیت FAILED ثبت شود، نه گیرکردن خاموش (حسابرسی فاز ۶).
    const message = error instanceof Error ? error.message : "audio-read-failed";
    try {
      await db.mocaResponse.update({
        where: { id: responseId },
        data: {
          processingStatus: "FAILED",
          transcriptionJson: JSON.stringify({ status: "FAILED", error: `audio-read-failed: ${message}` }),
        },
      });
    } catch {
      // حتی ثبت وضعیت هم ناموفق بود؛ نتیجه‌ی FAILED به فراخوان برگردانده می‌شود.
    }
    return { status: "FAILED", provider: null, model: null, confidence: null, error: `audio-read-failed: ${message}` };
  }
  if (!opts.force && response.processingStatus === "COMPLETED" && existing.jobKey === jobKey) {
    return {
      status: "SKIPPED_ALREADY_DONE",
      provider: response.sttProvider,
      model: response.sttModel,
      confidence: typeof existing.confidence === "number" ? existing.confidence : null,
    };
  }
  if (running.has(jobKey)) {
    return { status: "SKIPPED_ALREADY_DONE", provider: response.sttProvider, model: response.sttModel, confidence: null };
  }

  running.add(jobKey);
  await db.mocaResponse.update({
    where: { id: responseId },
    data: { processingStatus: "PROCESSING", transcriptionJson: JSON.stringify({ ...existing, jobKey, status: "PROCESSING" }) },
  });

  const provider = createMocaSttProviderFromEnv();
  await acquireJobSlot();
  try {
    const result = await transcribeWithRetry(provider, {
      audio: new Blob([new Uint8Array(buffer)], { type: recording.mime ?? responseItemMime(recording) }),
      mimeType: recording.mime ?? "audio/webm",
      language: "fa-IR",
    });
    const normalized = normalizeTranscription(result);
    const qualityFlags = [
      ...(result.qualityFlags ?? []),
      ...detectTranscriptionFlags({
        text: result.text,
        durationMs: result.durationMs,
        wordConfidences: result.words.map((w) => w.confidence),
        detectedLanguage: result.detectedLanguage,
        vadSpeechMs: result.vad?.speechMs ?? null,
      }),
    ];
    if (result.secondary && !result.secondary.error && result.secondary.text !== null && transcriptsDisagree(result.text, result.secondary.text)) {
      qualityFlags.push("models-disagree");
    }
    const raw = parseObject(response.rawResponseJson);
    await db.mocaResponse.update({
      where: { id: responseId },
      data: {
        processingStatus: "COMPLETED",
        sttProvider: provider.id,
        sttModel: result.model,
        transcriptionJson: JSON.stringify({
          jobKey,
          status: "COMPLETED",
          provider: provider.id,
          model: result.model,
          confidence: result.confidence,
          durationMs: result.durationMs,
          words: result.words,
          normalizedWords: normalized.normalizedWords,
          detectedLanguage: result.detectedLanguage ?? null,
          vad: result.vad ?? null,
          secondary: result.secondary ?? null,
          qualityFlags: [...new Set(qualityFlags)],
        }),
        rawResponseJson: JSON.stringify({
          ...raw,
          transcriptOriginal: result.text,
          transcriptNormalized: normalized.normalizedText,
        }),
      },
    });
    return { status: "COMPLETED", provider: provider.id, model: result.model, confidence: result.confidence };
  } catch (error) {
    const message = error instanceof Error ? error.message : "transcription-failed";
    await db.mocaResponse.update({
      where: { id: responseId },
      data: {
        processingStatus: "FAILED",
        sttProvider: provider.id,
        transcriptionJson: JSON.stringify({ jobKey, status: "FAILED", provider: provider.id, error: message }),
      },
    });
    return { status: "FAILED", provider: provider.id, model: null, confidence: null, error: message };
  } finally {
    releaseJobSlot();
    running.delete(jobKey);
  }
}

function responseItemMime(recording: { mime: string | null }): string {
  return recording.mime ?? "audio/webm";
}

/** صف درون‌پروسه‌ای سبک (تک‌نمونه‌ی PM2)؛ خطای کار به صدا زده در پس‌زمینه قورت داده می‌شود و در وضعیت پاسخ می‌ماند. */
export function enqueueTranscriptionJob(responseId: string): void {
  void runTranscriptionJob(responseId).catch(() => undefined);
}

/**
 * بازیابی پس از ری‌استارت (فاز ۸): جاب‌های PROCESSING قدیمی‌تر از ۱۰ دقیقه
 * (پروسس قبلی مرده) به PENDING برمی‌گردند و دوباره صف می‌شوند؛ پاسخ بیمار حفظ می‌شود.
 * سقف ۲۰ مورد در هر فراخوانی تا ازدحام ناگهانی رخ ندهد.
 */
export async function recoverStaleTranscriptionJobs(): Promise<number> {
  const cutoff = new Date(Date.now() - 10 * 60_000);
  const stale = await db.mocaResponse.findMany({
    where: { processingStatus: "PROCESSING", createdAt: { lt: cutoff } },
    select: { id: true },
    take: 20,
  });
  for (const row of stale) {
    await db.mocaResponse.update({ where: { id: row.id }, data: { processingStatus: "PENDING" } }).catch(() => undefined);
    enqueueTranscriptionJob(row.id);
  }
  return stale.length;
}
