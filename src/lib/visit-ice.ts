/**
 * پیکربندی ICE برای ویزیت آنلاین.
 *
 * این فایل عمداً وابسته به `server-only` نیست تا بتوان منطق اعتبارسنجی را
 * جدا از محیط Next.js تست کرد. هیچ رمز یا اعتبارنامه‌ای در خروجی گزارش نمی‌شود؛
 * فقط وجود یا نبود سرور TURN به رابط کاربری داده می‌شود.
 */

export type IceConfigSource = "env" | "turn-env" | "fallback";

export type IceConfig = {
  iceServers: RTCIceServer[];
  /** آیا حداقل یک سرور TURN تنظیم شده است؟ */
  hasTurn: boolean;
  source: IceConfigSource;
  /** هشدار پیکربندی برای لاگ سرور؛ هرگز حاوی رمز نیست. */
  warning: string | null;
};

const DEFAULT_STUN: RTCIceServer = {
  urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"],
};

const MAX_SERVERS = 10;
const MAX_URLS = 6;
const MAX_URL_LENGTH = 512;
const MAX_CREDENTIAL_LENGTH = 512;

const TURN_RE = /^turns?:/i;
const ICE_URL_RE = /^(?:stuns?|turns?):[^\s]+$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]) {
  const allowed = new Set(keys);
  return Object.keys(value).every((key) => allowed.has(key));
}

function isIceUrl(value: string) {
  return value.length <= MAX_URL_LENGTH && ICE_URL_RE.test(value);
}

function parseUrls(value: unknown): string[] | null {
  const list = typeof value === "string" ? [value] : Array.isArray(value) ? value : null;
  if (!list || list.length === 0 || list.length > MAX_URLS) return null;
  const urls: string[] = [];
  for (const item of list) {
    if (typeof item !== "string") return null;
    const url = item.trim();
    if (!isIceUrl(url)) return null;
    urls.push(url);
  }
  return urls;
}

function parseOptionalCredential(value: unknown): string | undefined | null {
  if (value === undefined) return undefined;
  if (typeof value !== "string") return null;
  if (value.length > MAX_CREDENTIAL_LENGTH) return null;
  return value;
}

/** یک شیء RTCIceServer را اعتبارسنجی و فقط با کلیدهای مجاز بازسازی می‌کند. */
export function parseIceServer(value: unknown): RTCIceServer | null {
  if (!isRecord(value)) return null;
  if (!hasOnlyKeys(value, ["urls", "username", "credential", "credentialType"])) return null;

  const urls = parseUrls(value.urls);
  if (!urls) return null;

  const username = parseOptionalCredential(value.username);
  const credential = parseOptionalCredential(value.credential);
  if (username === null || credential === null) return null;
  if ((username === undefined) !== (credential === undefined)) return null;

  if (value.credentialType !== undefined && value.credentialType !== "password") return null;

  const turn = urls.some((url) => TURN_RE.test(url));
  if (!turn && (username !== undefined || credential !== undefined)) return null;

  const server: RTCIceServer = { urls };
  if (turn && username !== undefined && credential !== undefined) {
    server.username = username;
    server.credential = credential;
  }
  return server;
}

/** خواندن `ICE_SERVERS` به‌صورت JSON؛ در صورت خرابی `null` برمی‌گرداند. */
export function parseIceServersJson(raw: string | undefined): RTCIceServer[] | null {
  if (!raw?.trim()) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > MAX_SERVERS) return null;

  const servers: RTCIceServer[] = [];
  for (const item of parsed) {
    const server = parseIceServer(item);
    if (!server) return null;
    servers.push(server);
  }
  return servers;
}

/** خواندن فهرست TURN از متغیر ساده‌ی `TURN_URLS` (با کاما یا فاصله). */
export function parseTurnUrls(raw: string | undefined): string[] | null {
  if (!raw?.trim()) return null;
  const urls = raw
    .split(/[\s,]+/)
    .map((url) => url.trim())
    .filter(Boolean);
  if (urls.length === 0 || urls.length > MAX_URLS) return null;
  if (!urls.every((url) => isIceUrl(url) && TURN_RE.test(url))) return null;
  return urls;
}

export function hasTurnServer(servers: RTCIceServer[]): boolean {
  return servers.some((server) => {
    const urls = typeof server.urls === "string" ? [server.urls] : server.urls;
    return urls.some((url) => TURN_RE.test(url));
  });
}

type IceEnv = {
  ICE_SERVERS?: string;
  TURN_URLS?: string;
  TURN_USERNAME?: string;
  TURN_CREDENTIAL?: string;
  [key: string]: string | undefined;
};

/**
 * ترتیب اولویت:
 * ۱) `ICE_SERVERS` کامل (JSON)
 * ۲) `TURN_URLS` + `TURN_USERNAME` + `TURN_CREDENTIAL` در کنار STUN پیش‌فرض
 * ۳) STUN عمومی
 *
 * پیکربندی خراب بی‌صدا نادیده گرفته نمی‌شود؛ به STUN برمی‌گردد و هشدار
 * (بدون رمز) برای لاگ سرور تولید می‌کند.
 */
export function resolveIceConfig(env: IceEnv): IceConfig {
  const fromJson = parseIceServersJson(env.ICE_SERVERS);
  if (fromJson) {
    return {
      iceServers: fromJson,
      hasTurn: hasTurnServer(fromJson),
      source: "env",
      warning: null,
    };
  }

  if (env.ICE_SERVERS?.trim()) {
    return {
      iceServers: [DEFAULT_STUN],
      hasTurn: false,
      source: "fallback",
      warning: "ICE_SERVERS نامعتبر است؛ فقط STUN پیش‌فرض استفاده می‌شود.",
    };
  }

  const turnUrls = parseTurnUrls(env.TURN_URLS);
  if (turnUrls) {
    const username = parseOptionalCredential(env.TURN_USERNAME);
    const credential = parseOptionalCredential(env.TURN_CREDENTIAL);
    if (username === null || credential === null || (username === undefined) !== (credential === undefined)) {
      return {
        iceServers: [DEFAULT_STUN],
        hasTurn: false,
        source: "fallback",
        warning: "TURN_USERNAME و TURN_CREDENTIAL باید با هم تنظیم شوند.",
      };
    }
    const turn: RTCIceServer = { urls: turnUrls };
    if (username !== undefined && credential !== undefined) {
      turn.username = username;
      turn.credential = credential;
    }
    return {
      iceServers: [DEFAULT_STUN, turn],
      hasTurn: true,
      source: "turn-env",
      warning: null,
    };
  }

  if (env.TURN_URLS?.trim()) {
    return {
      iceServers: [DEFAULT_STUN],
      hasTurn: false,
      source: "fallback",
      warning: "TURN_URLS نامعتبر است؛ فقط STUN پیش‌فرض استفاده می‌شود.",
    };
  }

  return {
    iceServers: [DEFAULT_STUN],
    hasTurn: false,
    source: "fallback",
    warning: null,
  };
}
