"""Unit tests for the MoCA STT service (no model download required).

Run: python -m unittest test_service -v
The not-configured paths are tested for real (faster-whisper may be absent);
the model path is tested through the pure response builder.
"""

import unittest

try:
    from fastapi.testclient import TestClient

    from app import app, assess_vad, build_transcription_response, should_run_secondary

    HAS_CLIENT = True
except Exception:  # pragma: no cover
    HAS_CLIENT = False


@unittest.skipUnless(HAS_CLIENT, "fastapi/httpx test client not available")
class TestSttService(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_health_shape(self):
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["status"], "ok")
        self.assertIn("modelLoaded", body)
        self.assertIn("model", body)

    def test_ready_matches_model_state(self):
        # Phase 8 semantics: /ready=200 only when model loaded AND warm-up done.
        # TestClient without a context manager does not run startup events, so
        # inferenceReady may legitimately lag modelLoaded here.
        health = self.client.get("/health").json()
        ready = self.client.get("/ready")
        if not health["modelLoaded"]:
            self.assertEqual(ready.status_code, 503)
        elif health.get("inferenceReady"):
            self.assertEqual(ready.status_code, 200)
            self.assertTrue(ready.json()["ready"])
        else:
            self.assertEqual(ready.status_code, 503)
            self.assertFalse(ready.json()["detail"]["inferenceReady"])

    def test_transcribe_without_model_is_503_not_fake_text(self):
        # Locate whether a model can load in this environment.
        health = self.client.get("/health").json()
        if health["modelLoaded"]:
            self.skipTest("model loaded in this environment; 503 path not applicable")
        response = self.client.post(
            "/transcribe",
            files={"file": ("sample.webm", b"\x1a\x45\xdf\xa3 fake audio", "audio/webm")},
            data={"language": "fa", "response_format": "verbose_json"},
        )
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["detail"]["error"], "model-not-loaded")


class TestVadAndRouting(unittest.TestCase):
    def test_silence_is_clearly_empty(self):
        import numpy as np

        vad = assess_vad(np.zeros(32000, dtype=np.float32))
        self.assertTrue(vad["clearlyEmpty"])
        self.assertEqual(vad["speechMs"], 0)

    def test_secondary_disabled_by_default(self):
        self.assertFalse(
            should_run_secondary(confidence=0.1, text="", speech_ms=5000, detected_triggers=["language-mismatch"])
        )

    def test_transcribe_silence_returns_empty_fast_when_model_loaded(self):
        if not HAS_CLIENT:
            self.skipTest("client unavailable")
        import io
        import wave

        buf = io.BytesIO()
        w = wave.open(buf, "wb")
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
        w.writeframes(b"\x00\x00" * 16000)
        w.close()
        client = TestClient(app)
        health = client.get("/health").json()
        if not health["modelLoaded"]:
            self.skipTest("model not loaded; VAD-empty path needs the model process")
        response = client.post(
            "/transcribe",
            files={"file": ("silence.wav", buf.getvalue(), "audio/wav")},
            data={"language": "fa"},
        )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["text"], "")
        self.assertIn("no-speech-detected", body.get("qualityFlags", []))


class TestResponseBuilder(unittest.TestCase):
    def test_builds_words_segments_and_confidence(self):
        segments = [
            {
                "start": 0.0,
                "end": 1.2,
                "text": " سلام دنیا",
                "words": [
                    {"word": "سلام", "start": 0.0, "end": 0.5, "probability": 0.9},
                    {"word": "دنیا", "start": 0.6, "end": 1.2, "probability": 0.7},
                ],
            }
        ]
        result = build_transcription_response("", segments, 1.2)
        self.assertEqual(result["text"], "سلام دنیا")
        self.assertEqual(result["language"], "fa")
        self.assertEqual(len(result["words"]), 2)
        self.assertEqual(result["words"][1]["word"], "دنیا")
        self.assertAlmostEqual(result["confidence"], 0.8)
        self.assertEqual(result["segments"][0]["text"], " سلام دنیا")

    def test_empty_segments_yield_empty_text_not_fabricated(self):
        result = build_transcription_response("", [], 0.0)
        self.assertEqual(result["text"], "")
        self.assertIsNone(result["confidence"])
        self.assertEqual(result["words"], [])


if __name__ == "__main__":
    unittest.main()
