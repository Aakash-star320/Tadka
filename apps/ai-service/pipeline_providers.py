"""AWS adapters and conservative validation for a transcript-backed candidate."""
from __future__ import annotations

import json
import math
import time
import unicodedata
import uuid
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError

from recipe_sample import PROMPT, generate, words_from_transcript

NOVA_PROMPT = PROMPT + """
For each ingredient additionally include ambiguous_quantity, a boolean. It is true
when the stated quantity is vague, relative, to taste, or not stated; false only
when a concrete quantity is explicitly stated. Do not infer a quantity. If it is
not clear, set it true. Every spoken_quantity must be an exact contiguous quotation
from the cited transcript excerpts. Provide enough adjacent excerpt IDs for it.
"""


class AmazonTranscriber:
    """Transcribe audio staged in private S3 and retain staging when state is unknown."""
    def __init__(self, s3, transcribe, bucket, *, sleep=time.sleep, clock=time.monotonic, timeout=1800):
        self.s3, self.client, self.bucket = s3, transcribe, bucket
        self.sleep, self.clock, self.timeout = sleep, clock, timeout

    def transcribe(self, audio: Path) -> dict:
        run_id = uuid.uuid4().hex
        job_name = f"tadka-worker-{run_id}"
        audio_key = f"transcription-jobs/{run_id}/audio.wav"
        output_key = f"transcription-jobs/{run_id}/transcript.json"
        uploaded = started = terminal = saved = False
        try:
            self.s3.upload_file(str(audio), self.bucket, audio_key, ExtraArgs={"ContentType": "audio/wav"})
            uploaded = True
            started = True
            try:
                self.client.start_transcription_job(
                    TranscriptionJobName=job_name, Media={"MediaFileUri": f"s3://{self.bucket}/{audio_key}"},
                    MediaFormat="wav", IdentifyMultipleLanguages=True, LanguageOptions=["hi-IN", "en-IN"],
                    OutputBucketName=self.bucket, OutputKey=output_key,
                )
            except Exception as error:
                if getattr(error, "response", {}).get("Error", {}).get("Code") in ("AccessDeniedException", "AccessDenied"):
                    started = False
                raise
            deadline = self.clock() + self.timeout
            while self.clock() < deadline:
                job = self.client.get_transcription_job(TranscriptionJobName=job_name)["TranscriptionJob"]
                status = job["TranscriptionJobStatus"]
                if status == "FAILED":
                    terminal = True
                    raise RuntimeError("Transcription failed")
                if status == "COMPLETED":
                    terminal = True
                    data = json.loads(self.s3.get_object(Bucket=self.bucket, Key=output_key)["Body"].read())
                    if not isinstance(data.get("results", {}).get("items"), list):
                        raise ValueError("Invalid transcription")
                    saved = True
                    return data
                self.sleep(5)
            raise TimeoutError("Transcription did not complete")
        finally:
            if uploaded and (not started or terminal):
                self.s3.delete_object(Bucket=self.bucket, Key=audio_key)
            if terminal and saved:
                self.s3.delete_object(Bucket=self.bucket, Key=output_key)


def _text(value, limit, *, optional=False):
    if optional and value is None:
        return None
    if not isinstance(value, str) or not value.strip() or len(value) > limit or "\0" in value:
        raise ValueError("Invalid generated text")
    return value


def _normal(value):
    return " ".join(unicodedata.normalize("NFKC", value).split()).casefold()


def _excerpts(item):
    values = item.get("source_excerpts")
    if not isinstance(values, list) or not values:
        raise ValueError("Missing source evidence")
    for entry in values:
        if not isinstance(entry, dict) or not isinstance(entry.get("id"), int):
            raise ValueError("Invalid source evidence")
        _text(entry.get("text"), 2000)
        try:
            start, end = float(entry["start"]), float(entry["end"])
        except (KeyError, ValueError, TypeError) as error:
            raise ValueError("Invalid source timestamp") from error
        if not math.isfinite(start) or not math.isfinite(end) or start < 0 or end <= start:
            raise ValueError("Invalid source timestamp")
    return values


def validate_candidate(data):
    """Validate provider data before DB access; never treat model timestamps as actions."""
    if not isinstance(data, dict):
        raise ValueError("Invalid recipe candidate")
    _text(data.get("title"), 200)
    for key in ("ingredients", "steps"):
        if not isinstance(data.get(key), list) or len(data[key]) > 150:
            raise ValueError("Invalid recipe list")
    for ingredient in data["ingredients"]:
        if not isinstance(ingredient, dict):
            raise ValueError("Invalid ingredient")
        _text(ingredient.get("name"), 200)
        quantity = _text(ingredient.get("spoken_quantity"), 300, optional=True)
        _text(ingredient.get("preparation_note"), 1000, optional=True)
        if not isinstance(ingredient.get("ambiguous_quantity"), bool):
            raise ValueError("Invalid quantity classification")
        excerpts = _excerpts(ingredient)
        if quantity:
            source = " ".join(entry["text"] for entry in sorted(excerpts, key=lambda x: x["id"]))
            if _normal(quantity) not in _normal(source):
                raise ValueError("Spoken quantity not found in cited transcript")
    for step in data["steps"]:
        if not isinstance(step, dict):
            raise ValueError("Invalid instruction")
        _text(step.get("text"), 8000)
        _excerpts(step)
    return data


class NovaRecipeExtractor:
    def __init__(self, client, model_id="global.amazon.nova-2-lite-v1:0"):
        self.client, self.model_id = client, model_id

    def extract(self, transcript):
        response = generate(transcript, self.client, model_id=self.model_id, system_prompt=NOVA_PROMPT)
        return validate_candidate(response["candidate"])


class GeminiRecipeExtractor:
    """Use Gemini for text extraction while retaining transcript evidence validation."""
    def __init__(self, api_key, model_id="gemini-3.5-flash-lite", opener=urlopen):
        if not api_key or not api_key.strip():
            raise ValueError("GEMINI_API_KEY is required")
        if not model_id.startswith("gemini-") or not all(c.isalnum() or c in "-." for c in model_id):
            raise ValueError("Invalid Gemini model ID")
        self.api_key, self.model_id, self.opener = api_key, model_id, opener

    def converse(self, *, modelId, system, messages, inferenceConfig):
        body = {"systemInstruction": {"parts": [{"text": system[0]["text"]}]},
                "contents": [{"role": "user", "parts": [{"text": messages[0]["content"][0]["text"]}]}],
                "generationConfig": {"responseMimeType": "application/json", "maxOutputTokens": 8192, "temperature": 0.1}}
        request = Request(f"https://generativelanguage.googleapis.com/v1beta/models/{self.model_id}:generateContent",
                          data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
                          headers={"Content-Type": "application/json", "x-goog-api-key": self.api_key}, method="POST")
        for attempt in range(3):
            try:
                with self.opener(request, timeout=300) as response:
                    envelope = json.loads(response.read())
                break
            except HTTPError as error:
                if error.code != 503 or attempt == 2:
                    raise
                time.sleep(2 ** attempt)
        candidates = envelope.get("candidates") or []
        if not candidates or candidates[0].get("finishReason") != "STOP":
            raise ValueError("Gemini did not complete its response")
        parts = candidates[0].get("content", {}).get("parts", [])
        text = "".join(part.get("text", "") for part in parts if not part.get("thought"))
        return {"stopReason": "end_turn", "output": {"message": {"content": [{"text": text}]}}, "usage": envelope.get("usageMetadata", {})}

    def extract(self, transcript):
        response = generate(transcript, self, model_id=self.model_id, system_prompt=NOVA_PROMPT)
        candidate = response["candidate"]
        # A quotation can straddle the fixed excerpt boundaries. Restore only a
        # uniquely matching adjacent original excerpt, never invented wording.
        words = words_from_transcript(transcript)
        groups = []
        for offset in range(0, len(words), 12):
            group = words[offset:offset + 12]
            groups.append({"id": len(groups), "start": group[0]["start"], "end": group[-1]["end"], "text": " ".join(word["text"] for word in group), "words": group})
        for ingredient in candidate.get("ingredients", []):
            quantity = ingredient.get("spoken_quantity")
            excerpts = ingredient.get("source_excerpts", [])
            if not isinstance(quantity, str) or not quantity.strip() or not excerpts:
                continue
            ids = {entry["id"] for entry in excerpts}
            source = " ".join(entry["text"] for entry in sorted(excerpts, key=lambda item: item["id"]))
            if _normal(quantity) in _normal(source):
                continue
            matches = []
            for group in groups:
                if group["id"] in ids or not any(abs(group["id"] - identifier) == 1 for identifier in ids):
                    continue
                combined = sorted([*excerpts, group], key=lambda item: item["id"])
                if _normal(quantity) in _normal(" ".join(item["text"] for item in combined)):
                    matches.append(group)
            if len(matches) == 1:
                ingredient["source_excerpts"] = sorted([*excerpts, matches[0]], key=lambda item: item["id"])
        return validate_candidate(candidate)
