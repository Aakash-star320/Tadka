import unittest
from pathlib import Path

from quantity_orchestrator import analyze_quantities


class QuantityOrchestratorTest(unittest.TestCase):
    def test_preserves_original_words_and_isolates_provider_failures(self):
        requests = [
            {"id": "salt", "ingredient": "salt", "spoken_text": "थोड़ा सा नमक", "phrase_start": 25.079, "phrase_end": 25.76},
            {"id": "ajwain", "ingredient": "ajwain", "spoken_text": "थोड़ी सी अजवाइन", "phrase_start": 25.92, "phrase_end": 26.68},
        ]
        calls = []

        def analyzer(video, start, end, spoken, ingredient):
            calls.append((video, start, end, spoken, ingredient))
            if ingredient == "salt":
                raise RuntimeError("private storage path and provider details")
            return {"source": "on_screen_text", "quantity": "1 tsp"}

        results = analyze_quantities(Path("video.mp4"), requests, analyzer)
        self.assertEqual(len(calls), 2)
        self.assertEqual(calls[1], (Path("video.mp4"), 25.92, 26.68, "थोड़ी सी अजवाइन", "ajwain"))
        self.assertEqual(results[0]["spoken_text"], "थोड़ा सा नमक")
        self.assertEqual(results[0]["status"], "analysis_unavailable")
        self.assertIsNone(results[0]["visual_result"])
        self.assertNotIn("private", repr(results))
        self.assertEqual(results[1]["status"], "analyzed")
        self.assertEqual(results[1]["spoken_text"], "थोड़ी सी अजवाइन")
        self.assertEqual(results[1]["visual_result"]["source"], "on_screen_text")


if __name__ == "__main__":
    unittest.main()
