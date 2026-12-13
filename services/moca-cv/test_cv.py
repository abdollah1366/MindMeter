"""Tests for the optional MoCA CV service. Run: python -m unittest test_cv -v"""

import math
import unittest

from app import app, filter_circle_candidates, fit_circle_kasa

try:
    from fastapi.testclient import TestClient

    HAS_CLIENT = True
except Exception:  # pragma: no cover
    HAS_CLIENT = False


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


@unittest.skipUnless(HAS_CLIENT, "fastapi test client not available")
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

    def test_clock_image_without_opencv_is_503(self):
        health = self.client.get("/health").json()
        if health["cv2Available"]:
            self.skipTest("opencv installed; 503 path not applicable")
        response = self.client.post("/analyze/clock-image", json={"imageBase64": "AAAA"})
        self.assertEqual(response.status_code, 503)


if __name__ == "__main__":
    unittest.main()
