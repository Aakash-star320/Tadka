import io
import json
import tempfile
import unittest
from pathlib import Path
from copy import deepcopy

from pipeline_providers import AmazonTranscriber, GeminiRecipeExtractor, validate_candidate
from worker import process_real
from test_worker import Store, Storage, Media


EXCERPT = {"id": 0, "start": "1", "end": "2", "text": "thoda sa salt", "words": [
    {"id": 1, "start": "1", "end": "1.2", "text": "thoda"},
    {"id": 2, "start": "1.2", "end": "1.4", "text": "sa"},
    {"id": 3, "start": "1.4", "end": "2", "text": "salt"},
]}
CANDIDATE = {"title": "Dal", "ingredients": [{"name": "salt", "spoken_quantity": "thoda sa", "preparation_note": None, "ambiguous_quantity": True, "source_excerpts": [EXCERPT]}], "steps": [{"text": "Add salt", "source_excerpts": [EXCERPT]}]}


class FakeS3:
    def __init__(self): self.deleted = []
    def upload_file(self, *args, **kwargs): pass
    def delete_object(self, **kwargs): self.deleted.append(kwargs["Key"])
    def get_object(self, **kwargs): return {"Body": io.BytesIO(json.dumps({"results": {"items": [1]}}).encode())}


class FakeTranscribe:
    def __init__(self, status="COMPLETED"): self.status = status
    def start_transcription_job(self, **kwargs): self.request = kwargs
    def get_transcription_job(self, **kwargs): return {"TranscriptionJob": {"TranscriptionJobStatus": self.status}}


class ProviderTest(unittest.TestCase):
    def test_gemini_candidate_is_grounded_in_real_transcript(self):
        document = {"results": {"items": [{"type": "pronunciation", "start_time": "1", "end_time": "2", "alternatives": [{"content": "salt"}]}]}}
        generated = {"title": "Dal", "ingredients": [{"name": "salt", "spoken_quantity": None, "preparation_note": None, "ambiguous_quantity": True, "source_item_ids": [0]}], "steps": [{"text": "Add salt", "source_item_ids": [0]}]}
        class Response:
            def __enter__(self): return self
            def __exit__(self, *args): pass
            def read(self): return json.dumps({"candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": json.dumps(generated)}]}}]}).encode()
        def opener(request, timeout):
            self.assertEqual(request.get_header("X-goog-api-key"), "test-key")
            body = json.loads(request.data)
            self.assertEqual(body["generationConfig"]["responseMimeType"], "application/json")
            self.assertIn("salt", body["contents"][0]["parts"][0]["text"])
            return Response()
        result = GeminiRecipeExtractor("test-key", opener=opener).extract(document)
        self.assertEqual(result["ingredients"][0]["source_excerpts"][0]["text"], "salt")
        generated["steps"][0]["source_item_ids"] = [99]
        with self.assertRaises(ValueError): GeminiRecipeExtractor("test-key", opener=opener).extract(document)

    def test_gemini_requires_key(self):
        with self.assertRaises(ValueError): GeminiRecipeExtractor("")

    def test_gemini_recovers_quantity_split_across_excerpt_boundary(self):
        words = ["mix"] * 11 + ["thoda", "sa", "salt"]
        document = {"results": {"items": [{"type": "pronunciation", "start_time": str(i), "end_time": str(i + 0.5), "alternatives": [{"content": word}]} for i, word in enumerate(words)]}}
        generated = {"title": "Dal", "ingredients": [{"name": "salt", "spoken_quantity": "thoda sa", "preparation_note": None, "ambiguous_quantity": True, "source_item_ids": [1]}], "steps": [{"text": "Add salt", "source_item_ids": [1]}]}
        class Response:
            def __enter__(self): return self
            def __exit__(self, *args): pass
            def read(self): return json.dumps({"candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": json.dumps(generated)}]}}]}).encode()
        result = GeminiRecipeExtractor("test-key", opener=lambda *args, **kwargs: Response()).extract(document)
        self.assertEqual([entry["id"] for entry in result["ingredients"][0]["source_excerpts"]], [0, 1])

    def test_transcription_uses_hindi_and_english_and_cleans_completed_staging(self):
        s3, provider = FakeS3(), FakeTranscribe()
        data = AmazonTranscriber(s3, provider, "private").transcribe(Path("audio.wav"))
        self.assertEqual(data["results"]["items"], [1])
        self.assertTrue(provider.request["IdentifyMultipleLanguages"])
        self.assertEqual(provider.request["LanguageOptions"], ["hi-IN", "en-IN"])
        self.assertEqual(len(s3.deleted), 2)

    def test_timeout_keeps_input_so_inflight_transcribe_can_finish(self):
        s3 = FakeS3()
        times = iter([0, 0, 2])
        provider = AmazonTranscriber(s3, FakeTranscribe("IN_PROGRESS"), "private", clock=lambda: next(times), sleep=lambda _: None, timeout=1)
        with self.assertRaises(TimeoutError): provider.transcribe(Path("audio.wav"))
        self.assertEqual(s3.deleted, [])

    def test_rejects_unsupported_spoken_quantity(self):
        data = deepcopy(CANDIDATE)
        data["ingredients"][0]["spoken_quantity"] = "two cups"
        with self.assertRaises(ValueError): validate_candidate(data)


class RealStore(Store):
    def complete_candidate(self, job, candidate, analyses):
        self.saved = (candidate, analyses)
        self.completed = True


class RealPipelineTest(unittest.TestCase):
    def test_visual_failure_is_nonfatal_and_original_quantity_is_retained(self):
        store = RealStore()
        transcriber = type("Transcriber", (), {"transcribe": lambda self, _: {"results": {"items": []}}})()
        extractor = type("Extractor", (), {"extract": lambda self, _: deepcopy(CANDIDATE)})()
        def failure(*_args): raise RuntimeError("private error")
        self.assertTrue(process_real(store, Storage(), Media(), transcriber, extractor, failure))
        self.assertTrue(store.completed)
        self.assertFalse(store.failed)
        self.assertEqual(store.saved[0]["ingredients"][0]["spoken_quantity"], "thoda sa")
        self.assertEqual(store.saved[1][0]["status"], "analysis_unavailable")

    def test_transcription_failure_never_persists_candidate(self):
        store = RealStore()
        class BadTranscriber:
            def transcribe(self, _): raise RuntimeError("unavailable")
        self.assertTrue(process_real(store, Storage(), Media(), BadTranscriber(), None, None))
        self.assertTrue(store.failed)
        self.assertFalse(store.completed)


if __name__ == "__main__": unittest.main()
