import unittest
from pathlib import Path
from unittest.mock import patch

from worker import DevelopmentTranscriber, NoVisualAnalysis, process_one


class Store:
    def __init__(self, job=("job", "owner", "asset", "contributor")):
        self.job = job
        self.states = []
        self.completed = False
        self.failed = False

    def claim(self): return self.job
    def source(self, job): return "private-key"
    def progress(self, job, expected, status, percent): self.states.append((expected, status, percent))
    def complete_development(self, job): self.completed = True
    def fail(self, job): self.failed = True


class Storage:
    def download(self, key, destination): destination.write_bytes(b"video")


class Media:
    def extract_audio(self, video, audio): audio.write_bytes(b"audio")


class BrokenVisual:
    def analyze(self, frames): raise RuntimeError("private provider error")


class FabricatingTranscriber:
    def transcribe(self, audio): return [{"text": "fabricated"}]


class WorkerTest(unittest.TestCase):
    def test_no_job(self):
        store = Store(None)
        self.assertFalse(process_one(store, Storage(), Media(), DevelopmentTranscriber(), NoVisualAnalysis()))
        self.assertFalse(store.completed)

    def test_development_candidate_is_empty_and_explicit(self):
        store = Store()
        self.assertTrue(process_one(store, Storage(), Media(), DevelopmentTranscriber(), NoVisualAnalysis()))
        self.assertEqual([state[1] for state in store.states], ["transcribing", "analyzing", "generating_candidate"])
        self.assertTrue(store.completed)
        self.assertFalse(store.failed)

    def test_visual_failure_does_not_fail_job(self):
        store = Store()
        process_one(store, Storage(), Media(), DevelopmentTranscriber(), BrokenVisual())
        self.assertTrue(store.completed)
        self.assertFalse(store.failed)

    def test_unvalidated_provider_data_is_not_persisted(self):
        store = Store()
        process_one(store, Storage(), Media(), FabricatingTranscriber(), NoVisualAnalysis())
        self.assertTrue(store.failed)
        self.assertFalse(store.completed)

    def test_download_failure_is_safe_failure(self):
        store = Store()
        with patch.object(Storage, "download", side_effect=RuntimeError("sensitive storage key")):
            process_one(store, Storage(), Media(), DevelopmentTranscriber(), NoVisualAnalysis())
        self.assertTrue(store.failed)
        self.assertFalse(store.completed)


if __name__ == "__main__":
    unittest.main()
