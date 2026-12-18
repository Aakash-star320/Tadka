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


def quantity_suggestion(visual):
    """Never display an explicit lack of evidence as a quantity."""
    source = visual.get("source")
    suggestion = visual.get("written_text") if source == "screen_text" else visual.get("amount_poured") if source == "visual_observation" else None
    if not isinstance(suggestion, str) or not suggestion.strip() or len(suggestion) > 300:
        return None
    normalized = " ".join(suggestion.casefold().split()).strip(" .!?")
    if normalized in {"unknown", "not determined", "undetermined", "not visible", "unclear", "n/a"} or any(phrase in normalized for phrase in ("not enough evidence", "insufficient evidence")):
        return None
    return suggestion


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
                    RETURNING id, owner_user_id, source_video_asset_id, contributor_id, source_kind
                """)
                return cursor.fetchone()

    def source(self, job):
        with self.db.transaction():
            with self.db.cursor() as cursor:
                cursor.execute("""
                    SELECT a.storage_key FROM media_assets a
                    WHERE (%s::uuid IS NULL OR EXISTS (SELECT 1 FROM contributors c WHERE c.id = %s AND c.owner_user_id = %s))
                      AND a.id = %s AND a.owner_user_id = %s AND a.kind = 'original_video'
                """, (job[3], job[3], job[1], job[2], job[1]))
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
                cursor.execute("UPDATE recipe_versions SET labels = (SELECT labels FROM processing_jobs WHERE id = %s AND owner_user_id = %s) WHERE id = %s AND owner_user_id = %s", (job[0], job[1], recipe_id, job[1]))
                cursor.execute("""
                    UPDATE processing_jobs SET status = 'candidate_ready', progress_percent = 100,
                        recipe_candidate_id = %s, updated_at = now()
                    WHERE id = %s AND owner_user_id = %s AND status = 'generating_candidate'
                """, (recipe_id, job[0], job[1]))

    def complete_candidate(self, job, candidate, analyses):
        """Save a contributor-specific candidate and its source evidence atomically."""
        from psycopg.types.json import Jsonb
        by_index = {int(entry["id"]): entry for entry in analyses if str(entry["id"]).isdigit()}
        with self.db.transaction():
            with self.db.cursor() as cursor:
                cursor.execute("""
                    SELECT j.id FROM processing_jobs j
                    JOIN media_assets a ON a.id = j.source_video_asset_id AND a.owner_user_id = j.owner_user_id
                    WHERE j.id = %s AND j.owner_user_id = %s AND j.source_video_asset_id = %s
                        AND j.contributor_id IS NOT DISTINCT FROM %s AND j.status = 'generating_candidate'
                        AND (j.contributor_id IS NULL OR EXISTS (SELECT 1 FROM contributors c WHERE c.id = j.contributor_id AND c.owner_user_id = j.owner_user_id))
                    FOR UPDATE OF j
                """, (job[0], job[1], job[2], job[3]))
                if cursor.fetchone() is None:
                    raise ValueError("Job state changed")
                cursor.execute("""
                    INSERT INTO recipe_versions (owner_user_id, contributor_id, title, description, lifecycle, original_video_asset_id)
                    VALUES (%s, %s, %s, %s, 'candidate', %s) RETURNING id
                """, (job[1], job[3], candidate["title"], "Source: Internet" if job[4] == "internet" else None, job[2]))
                recipe_id = cursor.fetchone()[0]
                cursor.execute("UPDATE recipe_versions SET labels = (SELECT labels FROM processing_jobs WHERE id = %s AND owner_user_id = %s) WHERE id = %s AND owner_user_id = %s", (job[0], job[1], recipe_id, job[1]))
                evidence_by_id = {}
                for item in candidate["ingredients"] + candidate["steps"]:
                    for excerpt in item["source_excerpts"]:
                        if excerpt["id"] in evidence_by_id:
                            continue
                        cursor.execute("""
                            INSERT INTO transcript_segments (video_asset_id, start_seconds, end_seconds, text)
                            VALUES (%s, %s, %s, %s)
                        """, (job[2], float(excerpt["start"]), float(excerpt["end"]), excerpt["text"]))
                        cursor.execute("""
                            INSERT INTO evidence_items (recipe_version_id, kind, certainty, excerpt, video_asset_id, start_seconds, end_seconds)
                            VALUES (%s, 'contributor_speech', 'probable', %s, %s, %s, %s) RETURNING id
                        """, (recipe_id, excerpt["text"], job[2], float(excerpt["start"]), float(excerpt["end"])))
                        evidence_by_id[excerpt["id"]] = cursor.fetchone()[0]
                for index, ingredient in enumerate(candidate["ingredients"]):
                    spoken = ingredient["spoken_quantity"]
                    entry = by_index.get(index, {})
                    raw = entry.get("visual_result") or {}
                    visual = raw.get("result") or {}
                    source = visual.get("source")
                    suggestion = quantity_suggestion(visual)
                    explanation = visual.get("explanation")
                    if suggestion and (not isinstance(explanation, str) or not explanation.strip() or len(explanation) > 1000):
                        suggestion = None
                    certainty = "probable" if visual.get("confidence") == "high" else "uncertain"
                    suggestion_json = Jsonb({"displayText": suggestion, "rationale": explanation, "certainty": certainty, "evidenceIds": []}) if suggestion else None
                    cursor.execute("""
                        INSERT INTO ingredients (recipe_version_id, position, name, preparation_note, quantity_display_text,
                            quantity_original_spoken_text, quantity_source, quantity_certainty, ai_quantity_suggestion)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id
                    """, (recipe_id, index + 1, ingredient["name"], ingredient.get("preparation_note"), spoken, spoken,
                          "contributor_speech" if spoken else None, "probable" if spoken else None, suggestion_json))
                    ingredient_id = cursor.fetchone()[0]
                    for excerpt in ingredient["source_excerpts"]:
                        evidence_id = evidence_by_id[excerpt["id"]]
                        cursor.execute("INSERT INTO ingredient_evidence_links (ingredient_id,evidence_id,role) VALUES (%s,%s,'ingredient') ON CONFLICT DO NOTHING", (ingredient_id, evidence_id))
                        if spoken:
                            cursor.execute("INSERT INTO ingredient_evidence_links (ingredient_id,evidence_id,role) VALUES (%s,%s,'quantity') ON CONFLICT DO NOTHING", (ingredient_id, evidence_id))
                    if suggestion:
                        description = f"{source}: {suggestion}. {explanation}"[:2000]
                        cursor.execute("""
                            INSERT INTO visual_observations (video_asset_id, description)
                            VALUES (%s, %s)
                        """, (job[2], description))
                        cursor.execute("""
                            INSERT INTO evidence_items (recipe_version_id, kind, certainty, excerpt, video_asset_id)
                            VALUES (%s, %s, %s, %s, %s) RETURNING id
                        """, (recipe_id, "visual_observation" if source == "screen_text" else "ai_inference", certainty, description, job[2]))
                        visual_evidence = cursor.fetchone()[0]
                        cursor.execute("INSERT INTO ingredient_evidence_links (ingredient_id,evidence_id,role) VALUES (%s,%s,'suggestion')", (ingredient_id, visual_evidence))
                for index, step in enumerate(candidate["steps"]):
                    cursor.execute("INSERT INTO instructions (recipe_version_id, position, text) VALUES (%s,%s,%s) RETURNING id", (recipe_id, index + 1, step["text"]))
                    instruction_id = cursor.fetchone()[0]
                    for excerpt in step["source_excerpts"]:
                        cursor.execute("INSERT INTO instruction_evidence_links (instruction_id,evidence_id) VALUES (%s,%s) ON CONFLICT DO NOTHING", (instruction_id, evidence_by_id[excerpt["id"]]))
                cursor.execute("""
                    UPDATE processing_jobs SET status = 'candidate_ready', progress_percent = 100,
                        recipe_candidate_id = %s, updated_at = now()
                    WHERE id = %s AND owner_user_id = %s AND status = 'generating_candidate'
                """, (recipe_id, job[0], job[1]))
                if cursor.rowcount != 1:
                    raise ValueError("Job state changed")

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


def process_real(store, storage, media, transcriber, extractor, analyzer) -> bool:
    """Run a real job; unavailable visual inference never fabricates a quantity."""
    from quantity_requests import build_quantity_requests
    from quantity_orchestrator import analyze_quantities
    from pipeline_providers import validate_candidate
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
            store.progress(job, "transcribing", "analyzing", 55)
            candidate = validate_candidate(extractor.extract(transcript))
            requests = build_quantity_requests(candidate)
            analyses = analyze_quantities(video, requests, analyzer)
            store.progress(job, "analyzing", "generating_candidate", 80)
            store.complete_candidate(job, candidate, analyses)
        return True
    except Exception:
        store.fail(job)
        return True


def main():
    # Dependencies are imported here so mock unit tests don't need AWS or PostgreSQL.
    import boto3
    import psycopg
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    load_dotenv(Path(__file__).with_name(".env"))

    mode = os.environ.get("TADKA_WORKER_MODE")
    if mode not in ("development", "processing"):
        raise RuntimeError("Set TADKA_WORKER_MODE to development or processing")
    url = os.environ["DATABASE_URL"]
    bucket = os.environ["S3_MEDIA_BUCKET"]
    region = os.environ.get("AWS_REGION", "ap-southeast-2")
    ca = Path(__file__).resolve().parents[2] / "packages/db/certs/ap-southeast-2-bundle.pem"
    with psycopg.connect(url, sslmode="verify-full", sslrootcert=str(ca), autocommit=True) as connection:
        store = JobStore(connection)
        s3 = boto3.client("s3", region_name=region)
        storage = S3Storage(s3, bucket)
        if mode == "processing":
            from functools import partial
            from botocore.config import Config
            from pipeline_providers import AmazonTranscriber, GeminiRecipeExtractor, NovaRecipeExtractor
            transcriber = AmazonTranscriber(s3, boto3.client("transcribe", region_name=region), bucket)
            recipe_provider = os.environ.get("RECIPE_PROVIDER", "gemini")
            if recipe_provider == "gemini":
                extractor = GeminiRecipeExtractor(os.environ.get("GEMINI_API_KEY", ""), os.environ.get("GEMINI_MODEL_ID", "gemini-3.5-flash-lite"))
            elif recipe_provider == "bedrock":
                runtime = boto3.client("bedrock-runtime", region_name=region, config=Config(read_timeout=300, retries={"max_attempts": 0}))
                extractor = NovaRecipeExtractor(runtime, os.environ.get("NOVA_MODEL_ID", "global.amazon.nova-2-lite-v1:0"))
            else:
                raise RuntimeError("RECIPE_PROVIDER must be gemini or bedrock")
            provider = os.environ.get("PEGASUS_PROVIDER", "bedrock")
            if provider == "twelvelabs":
                from twelvelabs_quantity import analyze_quantity
                api_key = os.environ.get("TWELVELABS_API_KEY", "").strip()
                if not api_key:
                    raise RuntimeError("TWELVELABS_API_KEY is required for the Twelve Labs provider")
                analyzer = partial(analyze_quantity, api_key=api_key)
            elif provider == "bedrock":
                from pegasus_quantity import analyze_quantity
                pegasus_region = os.environ.get("PEGASUS_AWS_REGION", "us-west-2")
                pegasus = boto3.client("bedrock-runtime", region_name=pegasus_region, config=Config(read_timeout=300, retries={"max_attempts": 0}))
                analyzer = partial(analyze_quantity, client=pegasus, model_id=os.environ.get("PEGASUS_MODEL_ID", "global.twelvelabs.pegasus-1-5-v1:0"))
            else:
                raise RuntimeError("PEGASUS_PROVIDER must be bedrock or twelvelabs")
        while True:
            handled = process_real(store, storage, FFmpegProcessor(), transcriber, extractor, analyzer) if mode == "processing" else process_one(store, storage, FFmpegProcessor(), DevelopmentTranscriber(), NoVisualAnalysis())
            if not handled:
                time.sleep(5)


if __name__ == "__main__":
    main()
