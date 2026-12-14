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
import { normalizeTranscription, transcriptionJobKey } from "./stt";
import { createMocaSttProviderFromEnv } from "./stt.server";

const running = new Set<string>();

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
  try {
    const result = await provider.transcribe({
      audio: new Blob([new Uint8Array(buffer)], { type: recording.mime ?? responseItemMime(recording) }),
      mimeType: recording.mime ?? "audio/webm",
      language: "fa-IR",
    });
    const normalized = normalizeTranscription(result);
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
