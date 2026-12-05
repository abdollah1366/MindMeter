/**
 * کمک‌تابع‌های انتخاب دستگاه در ویزیت آنلاین.
 *
 * منطق خالص (اعتبارسنجی شناسه‌ها، ساخت constraint و پیام خطا) از رابط کاربری
 * جدا شده تا در تست‌های Node بدون مرورگر قابل بررسی باشد.
 */

export type VisitDevicePrefs = {
  micId: string;
  camId: string;
  speakerId: string;
};

export const EMPTY_DEVICE_PREFS: VisitDevicePrefs = { micId: "", camId: "", speakerId: "" };
export const VISIT_DEVICE_STORAGE_KEY = "mm.visit.devices.v1";

const MAX_DEVICE_ID_LENGTH = 256;
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;

/** شناسه‌ی دستگاه فقط اگر رشته‌ای کوتاه و بدون کاراکتر کنترلی باشد پذیرفته می‌شود. */
export function sanitizeDeviceId(value: unknown): string {
  if (typeof value !== "string") return "";
  const id = value.trim();
  if (!id || id.length > MAX_DEVICE_ID_LENGTH || CONTROL_CHARS_RE.test(id)) return "";
  return id;
}

/** خواندن امن ترجیح‌های ذخیره‌شده؛ ورودی خراب به مقدار خالی تبدیل می‌شود. */
export function parseDevicePrefs(raw: unknown): VisitDevicePrefs {
  if (typeof raw === "string") {
    if (!raw.trim()) return { ...EMPTY_DEVICE_PREFS };
    try {
      return parseDevicePrefs(JSON.parse(raw) as unknown);
    } catch {
      return { ...EMPTY_DEVICE_PREFS };
    }
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ...EMPTY_DEVICE_PREFS };
  }
  const value = raw as Record<string, unknown>;
  return {
    micId: sanitizeDeviceId(value.micId),
    camId: sanitizeDeviceId(value.camId),
    speakerId: sanitizeDeviceId(value.speakerId),
  };
}

export function serializeDevicePrefs(prefs: VisitDevicePrefs): string {
  return JSON.stringify({
    micId: sanitizeDeviceId(prefs.micId),
    camId: sanitizeDeviceId(prefs.camId),
    speakerId: sanitizeDeviceId(prefs.speakerId),
  });
}

export function audioConstraints(prefs: VisitDevicePrefs): MediaTrackConstraints {
  const constraints: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };
  const micId = sanitizeDeviceId(prefs.micId);
  if (micId) constraints.deviceId = { exact: micId };
  return constraints;
}

export function videoConstraints(prefs: VisitDevicePrefs): MediaTrackConstraints {
  const constraints: MediaTrackConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
  };
  const camId = sanitizeDeviceId(prefs.camId);
  if (camId) constraints.deviceId = { exact: camId };
  return constraints;
}

/** constraint کامل برای پیش‌نمایش/ورود؛ دستگاه انتخاب‌شده با exact قفل می‌شود. */
export function buildMediaConstraints(prefs: VisitDevicePrefs): MediaStreamConstraints {
  return { audio: audioConstraints(prefs), video: videoConstraints(prefs) };
}

export function buildAudioOnlyConstraints(prefs: VisitDevicePrefs): MediaStreamConstraints {
  return { audio: audioConstraints(prefs), video: false };
}

/** نام خطای رسانه را بدون وابستگی به DOMException برمی‌گرداند. */
export function mediaErrorName(error: unknown): string {
  if (typeof error === "object" && error !== null && "name" in error) {
    const name = (error as { name?: unknown }).name;
    if (typeof name === "string") return name;
  }
  return "";
}

export function isMissingDeviceError(error: unknown): boolean {
  const name = mediaErrorName(error);
  return name === "OverconstrainedError" || name === "NotFoundError";
}

/** پیام فارسی و غیرفنی برای خطاهای رایج دسترسی به دوربین/میکروفون. */
export function mediaErrorMessage(error: unknown): string {
  switch (mediaErrorName(error)) {
    case "NotAllowedError":
    case "SecurityError":
      return "دسترسی به دوربین یا میکروفون داده نشد. دسترسی را در تنظیمات مرورگر فعال کنید و صفحه را دوباره باز کنید.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "دستگاه انتخاب‌شده در دسترس نیست. دستگاه دیگری را انتخاب کنید یا آن را دوباره وصل کنید.";
    case "NotReadableError":
    case "AbortError":
      return "دوربین یا میکروفون در اختیار برنامه‌ی دیگری است. برنامه‌های دیگر را ببندید و دوباره تلاش کنید.";
    default:
      return "دسترسی به دوربین و میکروفون ممکن نشد. می‌توانید از چت استفاده کنید یا صفحه را دوباره باز کنید.";
  }
}

export function deviceLabel(device: { label?: string }, index: number, fallback: string): string {
  const label = device.label?.trim();
  return label || `${fallback} ${(index + 1).toLocaleString("fa-IR")}`;
}
