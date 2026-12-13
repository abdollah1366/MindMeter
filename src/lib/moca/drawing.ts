/**
 * مدل داده‌ی نقاشی دیجیتال MoCA (فاز ۲) — خالص و قابل ذخیره‌سازی.
 *
 * هر ضربه‌ی قلم (stroke) شامل نقاط نرمال‌شده‌ی (۰..۱) با زمان نسبی و فشار
 * (در صورت پشتیبانی سخت‌افزار) است؛ برداشتن قلم مرز ضربه‌ی بعدی را مشخص می‌کند.
 * پاک‌کن‌ها به‌صورت ضربه‌های جداگانه با kind=erase ثبت می‌شوند تا مسیر تصمیم
 * متخصص قابل بازبینی بماند. تصویر نهایی PNG از بوم گرفته و جدا ذخیره می‌شود.
 */

export type MocaDrawingPoint = {
  /** مختصات نسبی نسبت به عرض بوم (۰ تا ۱) */
  x: number;
  /** مختصات نسبی نسبت به ارتفاع بوم (۰ تا ۱) */
  y: number;
  /** زمان نسبی از شروع ثبت حرکت جاری (میلی‌ثانیه) */
  t: number;
  /** فشار قلم ۰ تا ۱؛ در سخت‌افزار بدون فشار مقدار پیش‌فرض ۰٫۵ ثبت می‌شود. */
  pressure: number;
};

export type MocaStrokeKind = "draw" | "erase";

export type MocaStroke = {
  kind: MocaStrokeKind;
  points: MocaDrawingPoint[];
};

export type MocaDrawingCapture = {
  strokes: MocaStroke[];
  widthPx: number;
  heightPx: number;
  durationMs: number;
  /** تصویر نهایی بوم (data URL از نوع PNG) یا null اگر گرفته نشده باشد. */
  imagePngDataUrl: string | null;
};

export type MocaDrawingStats = {
  drawStrokeCount: number;
  erasureStrokeCount: number;
  /** پایان هر ضربه یعنی یک pen lift؛ مجموع ضربه‌های ترسیمی مبنای شمارش است. */
  penLiftCount: number;
  totalPoints: number;
  durationMs: number;
  averagePointsPerDrawStroke: number | null;
};

const MAX_POINTS = 200_000;

function round4(value: number) {
  return Math.round(value * 10000) / 10000;
}

/** تبدیل نقطه‌ی PointerEvent به مختصات نرمال‌شده‌ی قابل ذخیره. */
export function normalizeDrawingPoint(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  elapsedMs: number,
  pressure: number,
): MocaDrawingPoint {
  const safeWidth = rect.width > 0 ? rect.width : 1;
  const safeHeight = rect.height > 0 ? rect.height : 1;
  return {
    x: round4(Math.min(1.5, Math.max(0, (clientX - rect.left) / safeWidth))),
    y: round4(Math.min(1.5, Math.max(0, (clientY - rect.top) / safeHeight))),
    t: Math.max(0, Math.round(elapsedMs)),
    pressure: Math.min(1, Math.max(0, Number.isFinite(pressure) && pressure > 0 ? pressure : 0.5)),
  };
}

export function computeDrawingStats(strokes: readonly MocaStroke[]): MocaDrawingStats {
  let drawStrokeCount = 0;
  let erasureStrokeCount = 0;
  let totalPoints = 0;
  let firstT: number | null = null;
  let lastT = 0;
  for (const stroke of strokes) {
    if (stroke.kind === "erase") erasureStrokeCount++;
    else drawStrokeCount++;
    totalPoints += stroke.points.length;
    for (const point of stroke.points) {
      if (firstT === null) firstT = point.t;
      lastT = Math.max(lastT, point.t);
    }
  }
  return {
    drawStrokeCount,
    erasureStrokeCount,
    penLiftCount: drawStrokeCount,
    totalPoints,
    durationMs: firstT === null ? 0 : Math.max(0, lastT - firstT),
    averagePointsPerDrawStroke: drawStrokeCount
      ? Math.round((totalPoints / drawStrokeCount) * 10) / 10
      : null,
  };
}

export type MocaDrawingValidation = { ok: true; value: MocaDrawingCapture } | { ok: false; errors: string[] };

/** اعتبارسنجی کپچر نقاشی ارسالی از مرورگر پیش از ذخیره‌سازی (فاز ۳). */
export function validateMocaDrawingCapture(input: unknown): MocaDrawingValidation {
  const errors: string[] = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: ["داده‌ی نقاشی معتبر نیست."] };
  }
  const raw = input as Record<string, unknown>;
  const widthPx = raw.widthPx;
  const heightPx = raw.heightPx;
  if (typeof widthPx !== "number" || !Number.isInteger(widthPx) || widthPx < 1 || widthPx > 8000) {
    errors.push("عرض بوم نامعتبر است.");
  }
  if (typeof heightPx !== "number" || !Number.isInteger(heightPx) || heightPx < 1 || heightPx > 8000) {
    errors.push("ارتفاع بوم نامعتبر است.");
  }
  if (!Array.isArray(raw.strokes)) {
    return { ok: false, errors: [...errors, "ضربه‌های نقاشی باید آرایه باشند."] };
  }
  if (raw.strokes.length > 5000) errors.push("تعداد ضربه‌ها بیش از حد مجاز است.");

  let pointTotal = 0;
  const strokes: MocaStroke[] = [];
  for (const [strokeIndex, entry] of raw.strokes.entries()) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      errors.push(`ضربه‌ی ${strokeIndex + 1} ساختار نامعتبر دارد.`);
      continue;
    }
    const stroke = entry as Record<string, unknown>;
    const kind = stroke.kind === "erase" ? "erase" : "draw";
    if (!Array.isArray(stroke.points)) {
      errors.push(`نقاط ضربه‌ی ${strokeIndex + 1} آرایه نیستند.`);
      continue;
    }
    pointTotal += stroke.points.length;
    const points: MocaDrawingPoint[] = [];
    let prevT = -1;
    for (const point of stroke.points) {
      if (!point || typeof point !== "object") {
        errors.push("نقطه‌ی نقاشی نامعتبر است.");
        break;
      }
      const p = point as Record<string, unknown>;
      const { x, y, t } = p;
      const pressure = typeof p.pressure === "number" ? p.pressure : 0.5;
      if (typeof x !== "number" || !Number.isFinite(x) || x < 0 || x > 1.5) errors.push("مختصه‌ی x نقطه خارج از بازه است.");
      else if (typeof y !== "number" || !Number.isFinite(y) || y < 0 || y > 1.5) errors.push("مختصه‌ی y نقطه خارج از بازه است.");
      else if (typeof t !== "number" || !Number.isFinite(t) || t < prevT) errors.push("زمان نقاط باید صعودی باشد.");
      else {
        prevT = t;
        points.push({ x, y, t: Math.round(t), pressure: Math.min(1, Math.max(0, pressure)) });
      }
    }
    strokes.push({ kind, points });
  }
  if (pointTotal > MAX_POINTS) errors.push("تعداد نقاط نقاشی بیش از حد مجاز است.");

  const durationMs =
    typeof raw.durationMs === "number" && Number.isFinite(raw.durationMs) && raw.durationMs >= 0
      ? Math.round(raw.durationMs)
      : 0;
  const imagePngDataUrl =
    typeof raw.imagePngDataUrl === "string" && raw.imagePngDataUrl.startsWith("data:image/png;base64,")
      ? raw.imagePngDataUrl.slice(0, 8_000_000)
      : null;

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      strokes,
      widthPx: widthPx as number,
      heightPx: heightPx as number,
      durationMs,
      imagePngDataUrl,
    },
  };
}
