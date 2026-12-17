import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from transcribe_sample import transcribe_sample


class S3:
    def __init__(self): self.deleted = []
    def upload_file(self, *args, **kwargs): pass
    def get_object(self, **kwargs): return {"Body": io.BytesIO(json.dumps({"results": {"transcripts": [{"transcript": "थोड़ा salt"}], "items": [{"start_time": "1.0", "end_time": "1.4"}]}}).encode())}
    def delete_object(self, **kwargs): self.deleted.append(kwargs["Key"])


class Transcribe:
    def __init__(self, status="COMPLETED"): self.status, self.request = status, None
    def start_transcription_job(self, **kwargs): self.request = kwargs
    def get_transcription_job(self, **kwargs): return {"TranscriptionJob": {"TranscriptionJobStatus": self.status}}


class TranscribeSampleTest(unittest.TestCase):
    def test_multilingual_and_timestamped_output(self):
        with tempfile.TemporaryDirectory() as tmp, patch("transcribe_sample.subprocess.run"):
            video = Path(tmp) / "video.mp4"; video.write_bytes(b"video")
            output = Path(tmp) / "result.json"; s3 = S3(); provider = Transcribe()
            result = transcribe_sample(video, "bucket", "ap-southeast-2", output, s3, provider)
            self.assertTrue(provider.request["IdentifyMultipleLanguages"])
            self.assertEqual(provider.request["LanguageOptions"], ["hi-IN", "en-IN"])
            self.assertEqual(json.loads(output.read_text(encoding="utf-8"))["results"]["items"][0]["start_time"], "1.0")
            self.assertEqual(result["words"], 1)
            self.assertEqual(len(s3.deleted), 2)

    def test_timeout_keeps_audio_for_running_job(self):
        with tempfile.TemporaryDirectory() as tmp, patch("transcribe_sample.subprocess.run"):
            video = Path(tmp) / "video.mp4"; video.write_bytes(b"video")
            s3 = S3(); provider = Transcribe("IN_PROGRESS")
            times = iter([0, 0, 2])
            with self.assertRaises(TimeoutError):
                transcribe_sample(video, "bucket", "ap-southeast-2", Path(tmp)/"out.json", s3, provider, clock=lambda: next(times), sleep=lambda _: None, timeout=1)
            self.assertEqual(s3.deleted, [])

    def test_never_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            video = Path(tmp)/"video.mp4"; video.write_bytes(b"video")
            with self.assertRaises(FileExistsError): transcribe_sample(video, "bucket", "region", video, S3(), Transcribe())


if __name__ == "__main__": unittest.main()
