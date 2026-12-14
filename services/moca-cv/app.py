"""MoCA optional computer-vision service (Phase 4, new series).

Two paths:
  POST /analyze/clock-strokes  {strokes:[{kind,points:[{x,y,t}]}]}
      -> NumPy Kasa circle fit + residuals (works without OpenCV).
  POST /analyze/clock-image    {imageBase64}
      -> OpenCV HoughCircles candidates when opencv is installed;
         otherwise 503 {error: "opencv-not-available"} — never fabricates detections.

GET /health -> {status, cv2Available, numpyAvailable}
Stroke geometry in the main app is analyzed in TypeScript; this service is
an optional augmentation for raster clock images (the drawing canvas PNG export).
"""

import base64
import math
import os
from typing import Any

try:
    import numpy as np

    NUMPY_AVAILABLE = True
except Exception:  # pragma: no cover - environment without numpy
    np = None  # type: ignore[assignment]
    NUMPY_AVAILABLE = False

from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel

try:
    import cv2  # type: ignore

    CV2_AVAILABLE = True
except Exception:  # pragma: no cover - depends on environment
    cv2 = None  # type: ignore
    CV2_AVAILABLE = False

app = FastAPI(title="MindMeter MoCA CV (optional)", version="1.0.0")


class StrokePoint(BaseModel):
    x: float
    y: float
    t: float = 0.0


class Stroke(BaseModel):
    kind: str = "draw"
    points: list[StrokePoint]


class ClockStrokesRequest(BaseModel):
    strokes: list[Stroke]


class ClockImageRequest(BaseModel):
    imageBase64: str


def fit_circle_kasa(points: list[tuple[float, float]]) -> dict | None:
    """Algebraic Kasa circle fit. Returns None for degenerate inputs."""
    if len(points) < 8:
        return None
    arr = np.array(points, dtype=float)
    x = arr[:, 0]
    y = arr[:, 1]
    a = np.column_stack((2 * x, 2 * y, np.ones_like(x)))
    b = x**2 + y**2
    try:
        solution, *_ = np.linalg.lstsq(a, b, rcond=None)
    except np.linalg.LinAlgError:
        return None
    cx, cy, c = (float(solution[0]), float(solution[1]), float(solution[2]))
    radius_sq = c + cx * cx + cy * cy
    if radius_sq <= 0:
        return None
    radius = math.sqrt(radius_sq)
    residuals = np.abs(np.hypot(x - cx, y - cy) - radius)
    residual_rms = float(np.sqrt(np.mean(residuals**2))) if len(residuals) else 0.0
    circularity = max(0.0, min(1.0, 1.0 - residual_rms / radius)) if radius > 0 else 0.0
    bins = [False] * 24
    for px, py in points:
        dist = math.hypot(px - cx, py - cy)
        if radius * 0.4 < dist < radius * 1.6:
            angle = (math.degrees(math.atan2(px - cx, -(py - cy))) + 360) % 360
            bins[int(angle // 15) % 24] = True
    return {
        "cx": cx,
        "cy": cy,
        "radius": radius,
        "residualRms": residual_rms,
        "circularity": circularity,
        "completeness": sum(bins) / 24,
    }


def filter_circle_candidates(candidates: list[dict], min_radius_frac: float = 0.18, max_radius_frac: float = 0.75) -> list[dict]:
    """Keep plausible clock contours: radius within a sane fraction of the shorter side."""
    return [c for c in candidates if min_radius_frac <= float(c.get("radius", 0)) <= max_radius_frac]


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "cv2Available": CV2_AVAILABLE, "numpyAvailable": NUMPY_AVAILABLE}


@app.get("/ready")
def ready_probe() -> dict:
    ready = CV2_AVAILABLE and NUMPY_AVAILABLE
    if not ready:
        raise HTTPException(status_code=503, detail={"ready": False, "cv2Available": CV2_AVAILABLE, "numpyAvailable": NUMPY_AVAILABLE})
    return {"ready": True, "cv2Available": True, "numpyAvailable": True}


SERVICE_TOKEN = os.environ.get("MOCA_SERVICE_TOKEN", "").strip()


def _check_service_token(request) -> None:
    if SERVICE_TOKEN and request.headers.get("x-moca-service-token", "") != SERVICE_TOKEN:
        raise HTTPException(status_code=401, detail={"error": "service-token-invalid"})


@app.post("/analyze/clock-strokes")
def analyze_clock_strokes(request: Request, payload: ClockStrokesRequest) -> dict:
    _check_service_token(request)
    if not NUMPY_AVAILABLE:
        raise HTTPException(status_code=503, detail={"error": "numpy-not-available"})
    longest: list[tuple[float, float]] = []
    for stroke in payload.strokes:
        if stroke.kind != "draw":
            continue
        pts = [(p.x, p.y) for p in stroke.points]
        if len(pts) > len(longest):
            longest = pts
    fit = fit_circle_kasa(longest)
    if fit is None:
        return {"circle": None, "error": "circle-fit-failed"}
    return {"circle": fit}


MAX_IMAGE_BASE64_CHARS = 34_000_000  # ~25 MB decoded


@app.post("/analyze/clock-image")
def analyze_clock_image(request: Request, payload: ClockImageRequest) -> dict:
    _check_service_token(request)
    if not CV2_AVAILABLE:
        raise HTTPException(status_code=503, detail={"error": "opencv-not-available"})
    if not NUMPY_AVAILABLE:
        raise HTTPException(status_code=503, detail={"error": "numpy-not-available"})
    if len(payload.imageBase64) > MAX_IMAGE_BASE64_CHARS:
        raise HTTPException(status_code=413, detail={"error": "image-too-large"})
    try:
        raw = base64.b64decode(payload.imageBase64)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail={"error": "invalid-base64"}) from exc
    image = cv2.imdecode(np.frombuffer(raw, dtype=np.uint8), cv2.IMREAD_GRAYSCALE)  # type: ignore[union-attr]
    if image is None:
        raise HTTPException(status_code=400, detail={"error": "invalid-image"})
    height, width = image.shape[:2]
    shorter = max(1, min(width, height))
    blurred = cv2.medianBlur(image, 5)  # type: ignore[union-attr]
    circles = cv2.HoughCircles(  # type: ignore[union-attr]
        blurred,
        cv2.HOUGH_GRADIENT,
        1.2,
        minDist=shorter / 3,
        param1=100,
        # param2=50 tuned on synthetic clocks (Phase 6 audit): 80 missed complete
        # clocks entirely; 50 detects complete clocks with no blank-image hits.
        param2=50,
        minRadius=int(shorter * 0.18),
        maxRadius=int(shorter * 0.75),
    )
    raw_candidates: list[dict] = []
    if circles is not None:
        for circ in circles[0]:
            cx, cy, r = (float(circ[0]), float(circ[1]), float(circ[2]))
            raw_candidates.append(
                {"cx": cx / width, "cy": cy / height, "radius": r / shorter, "radiusPx": r}
            )
    candidates = filter_circle_candidates(raw_candidates)
    return {"candidates": candidates, "count": len(candidates)}


if __name__ == "__main__":  # pragma: no cover
    import os

    import uvicorn

    uvicorn.run(
        app,
        host=os.environ.get("MOCA_CV_HOST", "127.0.0.1"),
        port=int(os.environ.get("MOCA_CV_PORT", "8792")),
    )
