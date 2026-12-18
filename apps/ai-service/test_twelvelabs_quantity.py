import json
import unittest
from pathlib import Path
from unittest.mock import patch

from pegasus_quantity import FIELDS
from twelvelabs_quantity import analyze_quantity


class Response:
    def __enter__(self): return self
    def __exit__(self, *args): pass
    def read(self):
        result = {field: "" for field in FIELDS}
        result.update(source="screen_text", written_text="1/4 tsp salt", explanation="Visible text", confidence="high")
        return json.dumps({"data": json.dumps(result), "finish_reason": "stop", "usage": {"input_tokens": 10}}).encode()


class TwelveLabsTest(unittest.TestCase):
    @patch("twelvelabs_quantity.probe_duration", return_value=30)
    @patch("twelvelabs_quantity.extract_clip")
    def test_request_sends_only_clip_and_returns_validated_evidence(self, extract, probe):
        extract.side_effect = lambda source, target, start, end: target.write_bytes(b"clip")
        def opener(request, timeout):
            payload = json.loads(request.data)
            self.assertEqual(payload["model_name"], "pegasus1.6")
            self.assertEqual(payload["video"], {"type": "base64_string", "base64_string": "Y2xpcA=="})
            self.assertIn("salt", payload["prompt"])
            self.assertEqual(request.get_header("X-api-key"), "test-key")
            self.assertFalse(payload["stream"])
            return Response()
        result = analyze_quantity(Path("original"), 10, 11, "thoda namak", "salt", api_key="test-key", opener=opener)
        self.assertEqual(result["result"]["written_text"], "1/4 tsp salt")
        self.assertEqual(result["spoken_text"], "thoda namak")
        self.assertLessEqual(result["clip_end"] - result["clip_start"], 6)

    def test_missing_key_is_rejected(self):
        with self.assertRaises(ValueError):
            analyze_quantity(Path("original"), 1, 2, "salt", "salt", api_key="")
