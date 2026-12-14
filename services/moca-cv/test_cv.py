"""Tests for the optional MoCA CV service. Run: python -m unittest test_cv -v"""

import math
import unittest

try:
    from app import app, filter_circle_candidates, fit_circle_kasa

    HAS_APP = True
except Exception:  # pragma: no cover - missing fastapi/dependencies
    HAS_APP = False
    app = None  # type: ignore[assignment]
    filter_circle_candidates = None  # type: ignore[assignment]
    fit_circle_kasa = None  # type: ignore[assignment]

try:
    from fastapi.testclient import TestClient

    HAS_CLIENT = True
except Exception:  # pragma: no cover
    HAS_CLIENT = False


@unittest.skipUnless(HAS_APP, "fastapi app not importable in this environment")
class TestCircleFit(unittest.TestCase):
    def test_recovers_synthetic_circle(self):
        points = [
            (0.5 + 0.3 * math.cos(i * 0.3), 0.5 + 0.3 * math.sin(i * 0.3)) for i in range(24)
        ]
        fit = fit_circle_kasa(points)
        self.assertIsNotNone(fit)
        self.assertAlmostEqual(fit["cx"], 0.5, places=3)
        self.assertAlmostEqual(fit["cy"], 0.5, places=3)
        self.assertAlmostEqual(fit["radius"], 0.3, places=3)
        self.assertGreater(fit["circularity"], 0.95)
        self.assertGreater(fit["completeness"], 0.8)

    def test_too_few_points_returns_none(self):
        self.assertIsNone(fit_circle_kasa([(0.1, 0.1), (0.2, 0.2)]))

    def test_filter_candidates_bounds(self):
        candidates = [
            {"radius": 0.1},
            {"radius": 0.4},
            {"radius": 0.9},
        ]
        kept = filter_circle_candidates(candidates)
        self.assertEqual([c["radius"] for c in kept], [0.4])


@unittest.skipUnless(HAS_APP and HAS_CLIENT, "fastapi test client not available")
class TestCvEndpoints(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_health_shape(self):
        body = self.client.get("/health").json()
        self.assertEqual(body["status"], "ok")
        self.assertIn("cv2Available", body)

    def test_clock_strokes_endpoint(self):
        strokes = [
            {
                "kind": "draw",
                "points": [
                    {"x": 0.5 + 0.3 * math.cos(i * 0.3), "y": 0.5 + 0.3 * math.sin(i * 0.3), "t": i * 100}
                    for i in range(24)
                ],
            }
        ]
        response = self.client.post("/analyze/clock-strokes", json={"strokes": strokes})
        self.assertEqual(response.status_code, 200)
        circle = response.json()["circle"]
        self.assertIsNotNone(circle)
        self.assertAlmostEqual(circle["radius"], 0.3, places=2)

    def test_clock_image_detects_synthetic_clock(self):
        # Regression (Phase 6 audit): param2=80 returned zero candidates even for a
        # complete synthetic clock. Blank images must still yield zero candidates.
        import base64

        try:
            import cv2
            import numpy as np
        except Exception:
            self.skipTest("opencv/numpy not available")
        img = np.full((400, 400), 255, np.uint8)
        cv2.circle(img, (200, 200), 140, 0, 3)
        for h in range(1, 13):
            a = math.radians(h * 30 - 90)
            x1, y1 = int(200 + 105 * math.cos(a)), int(200 + 105 * math.sin(a))
            x2, y2 = int(200 + 128 * math.cos(a)), int(200 + 128 * math.sin(a))
            cv2.line(img, (x1, y1), (x2, y2), 0, 3)
        ok, buf = cv2.imencode(".png", img)
        self.assertTrue(ok)
        response = self.client.post(
            "/analyze/clock-image", json={"imageBase64": base64.b64encode(buf.tobytes()).decode()}
        )
        self.assertEqual(response.status_code, 200)
        self.assertGreaterEqual(response.json()["count"], 1)

    def test_clock_image_without_opencv_is_503(self):
        health = self.client.get("/health").json()
        if health["cv2Available"]:
            self.skipTest("opencv installed; 503 path not applicable")
        response = self.client.post("/analyze/clock-image", json={"imageBase64": "AAAA"})
        self.assertEqual(response.status_code, 503)


if __name__ == "__main__":
    unittest.main()
