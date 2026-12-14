import "server-only";

/**
 * ارائه‌دهندگان ضبط‌به‌متن MoCA — فقط سرور (فاز ۳).
 *
 *  - LocalWhisperProvider: صحبت با نقطه‌ی پایانی سازگار با Whisper محلی
 *    (multipart: file + language=fa + response_format=verbose_json).
 *  - ExternalApiProvider: الگوی سازگار با APIهای رونویسی صوتی خارجی؛
 *    کلید فقط از پیکربندی سرور می‌آید و هرگز به مرورگر نمی‌رسد.
 *  - بدون پیکربندی، ارائه‌دهنده‌ی پیش‌فرض خطای صریح می‌دهد تا هیچ صدایی
 *    بی‌مجوز به بیرون ارسال نشود. صدای اصلی نزد ما در Upload می‌ماند.
 */

import {
  MOCHA_STT_LANGUAGE,
  type MocaSttProvider,
  type MocaSttRequest,
  type MocaTranscriptionResult,
  type MocaTranscriptionWord,
} from "./stt";
import { resolveMocaFeatureFlags } from "./feature-flags";

type WhisperResponse = {
  text?: string;
  language?: string;
  detectedLanguage?: string | null;
  duration?: number;
  words?: { word?: string; start?: number; end?: number; probability?: number }[];
  confidence?: number;
  vad?: MocaTranscriptionResult["vad"];
  qualityFlags?: string[];
  secondary?: MocaTranscriptionResult["secondary"];
};

function mapWords(raw: WhisperResponse): MocaTranscriptionWord[] {
  if (!Array.isArray(raw.words)) return [];
  const words: MocaTranscriptionWord[] = [];
  for (const word of raw.words) {
    if (typeof word.word !== "string") continue;
    words.push({
      text: word.word,
      startMs: Math.round((word.start ?? 0) * 1000),
      endMs: Math.round((word.end ?? 0) * 1000),
      confidence: typeof word.probability === "number" ? word.probability : null,
    });
  }
  return words;
}

function toResult(raw: WhisperResponse, provider: string, model: string | null, request: MocaSttRequest): MocaTranscriptionResult {
  const words = mapWords(raw);
  const confidences = words.map((word) => word.confidence).filter((value): value is number => value !== null);
  const meanWordConfidence = confidences.length
    ? confidences.reduce((sum, value) => sum + value, 0) / confidences.length
    : null;
  void request;
  return {
    text: typeof raw.text === "string" ? raw.text : "",
    words,
    confidence: typeof raw.confidence === "number" ? raw.confidence : meanWordConfidence,
    provider,
    model,
    durationMs: typeof raw.duration === "number" ? Math.round(raw.duration * 1000) : 0,
    language: MOCHA_STT_LANGUAGE,
    detectedLanguage: raw.detectedLanguage ?? raw.language ?? null,
    vad: raw.vad ?? null,
    secondary: raw.secondary ?? null,
    qualityFlags: Array.isArray(raw.qualityFlags) ? raw.qualityFlags.filter((f): f is string => typeof f === "string") : [],
  };
}

async function postTranscription(
  endpoint: string,
  apiKey: string | null,
  model: string | null,
  request: MocaSttRequest,
): Promise<WhisperResponse> {
  const form = new FormData();
  const blob = request.audio instanceof Blob ? request.audio : new Blob([request.audio], { type: request.mimeType });
  const ext = request.mimeType.includes("webm")
    ? "webm"
    : request.mimeType.includes("wav")
      ? "wav"
      : request.mimeType.includes("ogg")
        ? "ogg"
        : request.mimeType.includes("mpeg")
          ? "mp3"
          : request.mimeType.includes("mp4")
            ? "m4a"
            : "bin";
  form.append("file", blob, `recording.${ext}`);
  form.append("language", "fa");
  form.append("response_format", "verbose_json");
  if (model) form.append("model", model);
  const timeoutRaw = Number(process.env.MOCA_STT_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(timeoutRaw) && timeoutRaw >= 1000 ? timeoutRaw : 120_000;
  const serviceToken = process.env.MOCA_SERVICE_TOKEN?.trim();
  const headers: Record<string, string> = {};
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  if (serviceToken) headers["x-moca-service-token"] = serviceToken;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: Object.keys(headers).length ? headers : undefined,
    body: form,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`stt-http-${response.status}`);
  return (await response.json()) as WhisperResponse;
}

export class LocalWhisperProvider implements MocaSttProvider {
  readonly id = "local-whisper";
  constructor(private readonly endpoint: string | undefined) {}
  async transcribe(request: MocaSttRequest): Promise<MocaTranscriptionResult> {
    if (!this.endpoint) throw new Error("local-whisper-not-configured");
    const raw = await postTranscription(this.endpoint, null, null, request);
    return toResult(raw, this.id, null, request);
  }
}

export class ExternalApiProvider implements MocaSttProvider {
  readonly id = "external-stt";
  constructor(
    private readonly opts: { endpoint: string; apiKey: string; model?: string },
  ) {}
  async transcribe(request: MocaSttRequest): Promise<MocaTranscriptionResult> {
    const raw = await postTranscription(this.opts.endpoint, this.opts.apiKey, this.opts.model ?? null, request);
    return toResult(raw, this.id, this.opts.model ?? null, request);
  }
}

class NotConfiguredProvider implements MocaSttProvider {
  readonly id = "none";
  async transcribe(_request: MocaSttRequest): Promise<MocaTranscriptionResult> {
    void _request;
    throw new Error("stt-not-configured");
  }
}

/**
 * انتخاب ارائه‌دهنده از محیط سرور:
 *  MOCA_STT_PROVIDER=local-whisper  + MOCA_WHISPER_ENDPOINT
 *  MOCA_STT_PROVIDER=external       + MOCA_STT_ENDPOINT + MOCA_STT_API_KEY (+ MOCA_STT_MODEL)
 * پیش‌فرض: هیچ ارسال بیرونی انجام نمی‌شود.
 */
export function createMocaSttProviderFromEnv(): MocaSttProvider {
  const kind = process.env.MOCA_STT_PROVIDER?.trim().toLowerCase();
  if (kind === "local-whisper") {
    return new LocalWhisperProvider(process.env.MOCA_WHISPER_ENDPOINT?.trim() || undefined);
  }
  if (kind === "external") {
    if (!resolveMocaFeatureFlags().externalAiEnabled) return new NotConfiguredProvider();
    const endpoint = process.env.MOCA_STT_ENDPOINT?.trim();
    const apiKey = process.env.MOCA_STT_API_KEY?.trim();
    if (endpoint && apiKey) {
      return new ExternalApiProvider({ endpoint, apiKey, model: process.env.MOCA_STT_MODEL?.trim() || undefined });
    }
  }
  return new NotConfiguredProvider();
}
