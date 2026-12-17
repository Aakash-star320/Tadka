"""Internal database-backed worker. Start explicitly; this is not a public API."""

from __future__ import annotations

import os
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Protocol
from face_blur import BlurredFrame


class Storage(Protocol):
    def download(self, key: str, destination: Path) -> None: ...


class MediaProcessor(Protocol):
    def extract_audio(self, video: Path, audio: Path) -> None: ...


class Transcriber(Protocol):
    def transcribe(self, audio: Path) -> list[dict]: ...


class VisualAnalyzer(Protocol):
    """External implementations must only accept frames already blurred locally."""
    def analyze(self, frames: list[BlurredFrame]) -> list[dict]: ...


class DevelopmentTranscriber:
    """Empty result is deliberate: no inference or contributor speech occurred."""
    def transcribe(self, audio: Path) -> list[dict]:
        return []


class NoVisualAnalysis:
    def analyze(self, frames: list[BlurredFrame]) -> list[dict]:
        return []


class S3Storage:
    def __init__(self, client, bucket: str):
        self.client, self.bucket = client, bucket

    def download(self, key: str, destination: Path) -> None:
        self.client.download_file(self.bucket, key, str(destination))


class FFmpegProcessor:
    def extract_audio(self, video: Path, audio: Path) -> None:
        # Never include original path or provider output in an exception or public job error.
        subprocess.run(
            ["ffmpeg", "-nostdin", "-v", "error", "-i", str(video), "-vn",
             "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(audio)],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            timeout=1800,
        )


class JobStore:
    def __init__(self, connection):
        self.db = connection

    def claim(self):
        """Row locking and state transition commit together so two workers cannot claim it."""
        with self.db.transaction():
            with self.db.cursor() as cursor:
                cursor.execute("""
                    UPDATE processing_jobs SET status = 'preprocessing', progress_percent = 10,
                        updated_at = now()
                    WHERE id = (
                        SELECT id FROM processing_jobs WHERE status = 'queued'
                        ORDER BY created_at, id FOR UPDATE SKIP LOCKED LIMIT 1
                    ) AND status = 'queued'
                    RETURNING id, owner_user_id, source_video_asset_id, contributor_id
                """)
                return cursor.fetchone()

    def source(self, job):
        with self.db.transaction():
            with self.db.cursor() as cursor:
                cursor.execute("""
                    SELECT a.storage_key FROM media_assets a
                    JOIN contributors c ON c.id = %s AND c.owner_user_id = %s
                    WHERE a.id = %s AND a.owner_user_id = %s AND a.kind = 'original_video'
                """, (job[3], job[1], job[2], job[1]))
                row = cursor.fetchone()
                if row is None:
                    raise ValueError("Invalid job source")
                return row[0]

    def progress(self, job, expected, status, percent):
        with self.db.transaction():
            with self.db.cursor() as cursor:
                cursor.execute("""
                    UPDATE processing_jobs SET status = %s, progress_percent = %s, updated_at = now()
                    WHERE id = %s AND owner_user_id = %s AND status = %s
                """, (status, percent, job[0], job[1], expected))
                if cursor.rowcount != 1:
                    raise ValueError("Job state changed")

    def complete_development(self, job):
        """Persist only honest placeholder data, atomically with job completion."""
        with self.db.transaction():
            with self.db.cursor() as cursor:
                cursor.execute("""
                    SELECT id FROM processing_jobs
                    WHERE id = %s AND owner_user_id = %s AND status = 'generating_candidate'
                    FOR UPDATE
                """, (job[0], job[1]))
                if cursor.fetchone() is None:
                    raise ValueError("Job state changed")
                cursor.execute("""
                    INSERT INTO recipe_versions
                        (owner_user_id, contributor_id, title, description, lifecycle, original_video_asset_id)
                    VALUES (%s, %s, %s, %s, 'candidate', %s) RETURNING id
                """, (job[1], job[3], "Development candidate — add recipe details",
                      "Development placeholder. No transcription or AI analysis was performed. "
                      "Add the ingredients and instructions during review.", job[2]))
                recipe_id = cursor.fetchone()[0]
                cursor.execute("""
                    UPDATE processing_jobs SET status = 'candidate_ready', progress_percent = 100,
                        recipe_candidate_id = %s, updated_at = now()
                    WHERE id = %s AND owner_user_id = %s AND status = 'generating_candidate'
                """, (recipe_id, job[0], job[1]))

    def fail(self, job):
        with self.db.transaction():
            with self.db.cursor() as cursor:
                cursor.execute("""
                    UPDATE processing_jobs SET status = 'failed', failure_code = 'PROCESSING_FAILED',
                        failure_message = 'We could not process this video. Please try again.',
                        updated_at = now()
                    WHERE id = %s AND owner_user_id = %s
                        AND status IN ('preprocessing', 'transcribing', 'analyzing', 'generating_candidate')
                """, (job[0], job[1]))


def process_one(store: JobStore, storage: Storage, media: MediaProcessor,
                transcriber: Transcriber, visual: VisualAnalyzer) -> bool:
    job = store.claim()
    if job is None:
        return False
    try:
        key = store.source(job)
        with tempfile.TemporaryDirectory(prefix="tadka-worker-") as directory:
            video, audio = Path(directory) / "source", Path(directory) / "audio.wav"
            storage.download(key, video)
            media.extract_audio(video, audio)
            store.progress(job, "preprocessing", "transcribing", 30)
            transcript = transcriber.transcribe(audio)
            # Until shared-contract validation and real provider adapters exist, do not
            # persist any provider data or mistake mock output for family evidence.
            if transcript:
                raise ValueError("Real transcription adapter not enabled")
            store.progress(job, "transcribing", "analyzing", 55)
            # No frames are passed out in development mode. Visual failures must not
            # prevent a candidate; its quantities remain undetermined.
            try:
                visual.analyze([])
            except Exception:
                pass
            store.progress(job, "analyzing", "generating_candidate", 80)
            store.complete_development(job)
        return True
    except Exception:
        store.fail(job)
        return True


def main():
    # Dependencies are imported here so mock unit tests don't need AWS or PostgreSQL.
    import boto3
    import psycopg

    if os.environ.get("TADKA_WORKER_MODE") != "development":
        raise RuntimeError("Only explicitly enabled development mode is available")
    url = os.environ["DATABASE_URL"]
    bucket = os.environ["S3_MEDIA_BUCKET"]
    region = os.environ.get("AWS_REGION", "ap-southeast-2")
    ca = Path(__file__).resolve().parents[2] / "packages/db/certs/ap-southeast-2-bundle.pem"
    with psycopg.connect(url, sslmode="verify-full", sslrootcert=str(ca), autocommit=True) as connection:
        store = JobStore(connection)
        storage = S3Storage(boto3.client("s3", region_name=region), bucket)
        while True:
            if not process_one(store, storage, FFmpegProcessor(), DevelopmentTranscriber(), NoVisualAnalysis()):
                time.sleep(5)


if __name__ == "__main__":
    main()
