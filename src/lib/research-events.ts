/**
 * اعتبارسنجی و پاک‌سازی رویدادهایی که کلاینت به صورت دسته‌ای ارسال می‌کند.
 * این فایل خالص است تا قواعدش در تست‌ها بررسی شود.
 */

export type ResearchClientEvent = {
  clientEventId: string;
  kind: "TRIAL" | "SELECTION";
  practice: boolean;
  blockIndex: number;
  sequence: number;
  stimulus: string;
  isTarget: boolean | null;
  position: number | null;
  round: number | null;
  response: string;
  outcome: string;
  onsetMs: number;
  rtMs: number | null;
  flags: string[];
  extra: Record<string, unknown>;
};

const EVENT_ID = /^[A-Za-z0-9._:-]{1,90}$/;
const FLAG = /^[a-z0-9-]{1,40}$/;
const UNSAFE_KEYS = new Set(["__proto__", "prototype", "constructor"]);
const MAX_EVENTS = 250;

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function integer(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function sanitizeExtra(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>).slice(0, 40)) {
    if (!/^[A-Za-z0-9_]{1,50}$/.test(key) || UNSAFE_KEYS.has(key)) continue;
    if (typeof item === "string") out[key] = item.slice(0, 200);
    else if (typeof item === "number" && Number.isFinite(item)) out[key] = item;
    else if (typeof item === "boolean" || item === null) out[key] = item;
  }
  return out;
}

export function sanitizeClientEvent(input: unknown): ResearchClientEvent | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const clientEventId = text(raw.clientEventId, 90);
  if (!EVENT_ID.test(clientEventId)) return null;
  const kind = raw.kind === "SELECTION" ? "SELECTION" : raw.kind === "TRIAL" ? "TRIAL" : null;
  if (!kind) return null;
  const blockIndex = integer(raw.blockIndex);
  const sequence = integer(raw.sequence);
  if (blockIndex == null || blockIndex < -1 || blockIndex > 10_000) return null;
  if (sequence == null || sequence < 0 || sequence > 1_000_000) return null;
  const onsetMs = finite(raw.onsetMs);
  if (onsetMs == null || onsetMs < 0 || onsetMs > 1e9) return null;
  const rtMs = finite(raw.rtMs);
  if (rtMs != null && (rtMs < 0 || rtMs > 1e9)) return null;
  const flags = Array.isArray(raw.flags)
    ? [...new Set(raw.flags.filter((flag): flag is string => typeof flag === "string" && FLAG.test(flag)))].slice(0, 20)
    : [];
  const isTarget = typeof raw.isTarget === "boolean" ? raw.isTarget : null;
  const position = integer(raw.position);
  const round = integer(raw.round);
  return {
    clientEventId,
    kind,
    practice: raw.practice === true,
    blockIndex,
    sequence,
    stimulus: text(raw.stimulus, 60),
    isTarget,
    position: position != null && position >= 0 && position <= 1000 ? position : null,
    round: round != null && round >= 0 && round <= 1_000_000 ? round : null,
    response: text(raw.response, 60),
    outcome: text(raw.outcome, 60),
    onsetMs,
    rtMs,
    flags,
    extra: sanitizeExtra(raw.extra),
  };
}

export function sanitizeEventBatch(input: unknown): ResearchClientEvent[] | null {
  if (!Array.isArray(input) || input.length > MAX_EVENTS) return null;
  const events: ResearchClientEvent[] = [];
  for (const item of input) {
    const event = sanitizeClientEvent(item);
    if (!event) return null;
    events.push(event);
  }
  return events;
}

export function researchEventDbData(event: ResearchClientEvent) {
  return {
    clientEventId: event.clientEventId,
    kind: event.kind,
    practice: event.practice,
    blockIndex: event.blockIndex,
    sequence: event.sequence,
    stimulus: event.stimulus,
    isTarget: event.isTarget,
    position: event.position,
    round: event.round,
    response: event.response,
    outcome: event.outcome,
    onsetMs: event.onsetMs,
    rtMs: event.rtMs,
    flags: JSON.stringify(event.flags),
    extra: JSON.stringify(event.extra),
  };
}
