"""Explicit, isolated Hinglish transcription test; not the production worker."""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import tempfile
import time
import uuid
from pathlib import Path


def transcribe_sample(video: Path, bucket: str, region: str, output: Path, s3, transcribe, *, sleep=time.sleep, clock=time.monotonic, timeout=1800):
    if not video.is_file():
        raise ValueError("Video file not found")
    if output.exists():
        raise FileExistsError("Output file already exists; choose a new path")
    run_id = uuid.uuid4().hex
    job_name = f"tadka-sample-{run_id}"
    audio_key = f"transcription-tests/{run_id}/audio.wav"
    output_key = f"transcription-tests/{run_id}/transcript.json"
    uploaded = False
    started = False
    terminal = False
    try:
        with tempfile.TemporaryDirectory(prefix="tadka-transcribe-") as temp:
            audio = Path(temp) / "audio.wav"
            subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", str(video), "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(audio)], check=True, timeout=1800)
            s3.upload_file(str(audio), bucket, audio_key, ExtraArgs={"ContentType": "audio/wav"})
            uploaded = True
        # A network error can occur after AWS accepted the request, so keep the
        # input unless the job reaches a known terminal state.
        started = True
        try:
            transcribe.start_transcription_job(
                TranscriptionJobName=job_name,
                Media={"MediaFileUri": f"s3://{bucket}/{audio_key}"},
                MediaFormat="wav",
                IdentifyMultipleLanguages=True,
                LanguageOptions=["hi-IN", "en-IN"],
                OutputBucketName=bucket,
                OutputKey=output_key,
            )
        except Exception as error:
            # An explicit AWS access-denied response means the job was not
            # accepted. Other errors can be ambiguous; retain the input then.
            if getattr(error, "response", {}).get("Error", {}).get("Code") in ("AccessDeniedException", "AccessDenied"):
                started = False
            raise
        deadline = clock() + timeout
        while clock() < deadline:
            job = transcribe.get_transcription_job(TranscriptionJobName=job_name)["TranscriptionJob"]
            status = job["TranscriptionJobStatus"]
            if status in ("COMPLETED", "FAILED"):
                terminal = True
                if status == "FAILED":
                    raise RuntimeError("Transcription failed. Check the AWS console for the job status.")
                body = s3.get_object(Bucket=bucket, Key=output_key)["Body"].read()
                data = json.loads(body)
                results = data.get("results", {})
                if not isinstance(results.get("transcripts"), list) or not isinstance(results.get("items"), list):
                    raise ValueError("Unexpected transcription output")
                output.parent.mkdir(parents=True, exist_ok=True)
                with output.open("x", encoding="utf-8") as target:
                    json.dump(data, target, ensure_ascii=False, indent=2)
                return {"job_name": job_name, "output": str(output), "words": len(results["items"])}
            sleep(5)
        raise TimeoutError(f"Transcription is still running: {job_name}. Temporary S3 files were retained.")
    finally:
        # Do not remove input if a job may still be reading it or if its state is unknown.
        if uploaded and (not started or terminal):
            s3.delete_object(Bucket=bucket, Key=audio_key)
        if terminal and output.exists():
            s3.delete_object(Bucket=bucket, Key=output_key)


def main():
    parser = argparse.ArgumentParser(description="Transcribe a local video with Amazon Transcribe (private test).")
    parser.add_argument("video", type=Path)
    parser.add_argument("--bucket", default=os.environ.get("S3_MEDIA_BUCKET"), required=not bool(os.environ.get("S3_MEDIA_BUCKET")))
    parser.add_argument("--region", default=os.environ.get("AWS_REGION", "ap-southeast-2"))
    parser.add_argument("--output", type=Path, default=Path("uploads/transcription-test.json"))
    args = parser.parse_args()
    import boto3
    result = transcribe_sample(args.video, args.bucket, args.region, args.output, boto3.client("s3", region_name=args.region), boto3.client("transcribe", region_name=args.region))
    print(f"Transcript saved to {result['output']} ({result['words']} items).")


if __name__ == "__main__":
    main()
