import base64
import json
import os
import unittest
from pathlib import Path
from unittest.mock import patch

from assistant_service import visual_check


class AssistantVisualTest(unittest.TestCase):
    @patch.dict(os.environ, {"TWELVELABS_API_KEY": "test-key"})
    @patch("assistant_service.probe_duration", return_value=100)
    @patch("assistant_service.extract_clip")
    @patch("assistant_service.urlopen")
    def test_only_silent_bounded_clip_and_focused_question_are_sent(self, opener, extract, probe):
        extract.side_effect = lambda source, target, start, end: target.write_bytes(b"derived clip")
        opener.return_value.__enter__.return_value.read.return_value = json.dumps({"finish_reason": "stop", "data": json.dumps({"status": "answered", "observation": "A white bowl"})}).encode()
        result = visual_check(Path("private-original"), {"speech_start": 20, "speech_end": 21, "question": "What colour is the bowl?"})
        request = opener.call_args.args[0]
        payload = json.loads(request.data)
        self.assertEqual(base64.b64decode(payload["video"]["base64_string"]), b"derived clip")
        self.assertIn("What colour is the bowl?", payload["prompt"])
        self.assertNotIn("private-original", json.dumps(payload))
        self.assertLessEqual(extract.call_args.args[3] - extract.call_args.args[2], 6)
        self.assertEqual(result["observation"], "A white bowl")
