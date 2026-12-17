import base64
import io
import json
import math
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from pegasus_quantity import analyze_quantity, compute_window, extract_clip


RESULT = {
    "source": "screen_text",
    "written_text": "1/4 tsp salt (as per taste)",
    "utensil": "spoon",
    "initial_fill": "",
    "remaining_fill": "",
    "amount_poured": "",
    "explanation": "Written in the clip",
    "confidence": "high",
}


class Client:
    def __init__(self, message=None):
        self.message = json.dumps(RESULT) if message is None else message
        self.requests = []

    def invoke_model(self, **request):
        self.requests.append(request)
        body = {"message": self.message, "finishReason": "stop"}
        return {"body": io.BytesIO(json.dumps(body).encode())}


class WindowTest(unittest.TestCase):
    def test_window_is_centered_and_at_most_six_seconds(self):
        start, end = compute_window(100.0, 25.0, 26.0)
        self.assertAlmostEqual(start, 22.5)
        self.assertAlmostEqual(end, 28.5)
        self.assertLessEqual(end - start, 6)

    def test_window_clips_to_actual_video_boundaries(self):
        for duration, phrase_start, phrase_end in [(60, 0, 1), (60, 59, 60), (2, 0, 1)]:
            with self.subTest(duration=duration, phrase_start=phrase_start):
                start, end = compute_window(duration, phrase_start, phrase_end)
                self.assertGreaterEqual(start, 0)
                self.assertLessEqual(end, duration)
                self.assertLessEqual(end - start, 6)
                self.assertLessEqual(start, phrase_start)
                self.assertGreaterEqual(end, phrase_end)

    def test_invalid_or_outside_video_timestamps_are_rejected(self):
        for arguments in [(10, -1, 1), (10, 2, 2), (10, 2, 11), (0, 0, 1), (10, 11, 12), (10, math.nan, 2), (10, 1, math.inf)]:
            with self.subTest(arguments=arguments), self.assertRaises(ValueError):
                compute_window(*arguments)


class AnalyzeTest(unittest.TestCase):
    def test_extraction_selects_video_and_removes_audio(self):
        with patch("pegasus_quantity.subprocess.run") as run:
            extract_clip(Path("source.mp4"), Path("clip.mp4"), 4, 10)
        args = run.call_args_list[0].args[0]
        self.assertIn("-an", args)
        self.assertIn("0:v:0", args)
        self.assertEqual(args[args.index("-t") + 1], "6")

    def test_sends_only_extracted_clip_and_preserves_speech(self):
        client = Client()
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "private-original.mp4"
            source.write_bytes(b"private full video")
            def fake_extract(_source, output, _start, _end):
                output.write_bytes(b"trimmed-silent-clip")
            with patch("pegasus_quantity.probe_duration", return_value=60), patch("pegasus_quantity.extract_clip", side_effect=fake_extract):
                result = analyze_quantity(source, 25.0, 26.0, "थोड़ा सा नमक", "salt", client=client)
        self.assertEqual(result["spoken_text"], "थोड़ा सा नमक")
        self.assertEqual(result["ingredient"], "salt")
        self.assertAlmostEqual(result["clip_start"], 22.5)
        self.assertAlmostEqual(result["clip_end"], 28.5)
        self.assertEqual(result["result"]["written_text"], RESULT["written_text"])
        request = json.loads(client.requests[0]["body"])
        self.assertEqual(base64.b64decode(request["mediaSource"]["base64String"]), b"trimmed-silent-clip")
        self.assertNotIn("private-original.mp4", json.dumps(request))
        self.assertNotIn("s3Location", request["mediaSource"])

    def test_rejects_malformed_model_output(self):
        client = Client("not JSON")
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "original.mp4"
            source.write_bytes(b"original")
            def fake_extract(_source, output, _start, _end):
                output.write_bytes(b"clip")
            with patch("pegasus_quantity.probe_duration", return_value=60), patch("pegasus_quantity.extract_clip", side_effect=fake_extract), self.assertRaises(ValueError):
                analyze_quantity(source, 25, 26, "थोड़ा सा", "salt", client=client)

    def test_insufficient_evidence_cannot_be_promoted_to_quantity(self):
        result = {**RESULT, "source": "insufficient_evidence", "written_text": "", "amount_poured": "one teaspoon", "confidence": "high"}
        client = Client(json.dumps(result))
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "original.mp4"
            source.write_bytes(b"original")
            def fake_extract(_source, output, _start, _end):
                output.write_bytes(b"clip")
            with patch("pegasus_quantity.probe_duration", return_value=60), patch("pegasus_quantity.extract_clip", side_effect=fake_extract):
                actual = analyze_quantity(source, 25, 26, "थोड़ा सा", "salt", client=client)
        self.assertEqual(actual["result"]["amount_poured"], "")
        self.assertEqual(actual["result"]["confidence"], "low")


if __name__ == "__main__":
    unittest.main()
