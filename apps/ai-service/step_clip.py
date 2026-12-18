"""Internal owner-authorized step clip subprocess: JSON stdin, MP4 stdout."""
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import tempfile

import boto3

from pegasus_quantity import compute_window, probe_duration

MAX_BYTES = 8 * 1024 * 1024


def create_clip(data):
    start, end = data["start"], data["end"]
    if any(isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) for v in (start, end)) or start < 0 or end <= start:
        raise ValueError("Invalid timestamp")
    with tempfile.TemporaryDirectory(prefix="media-", dir=data["temp_root"]) as folder:
        video, clip = Path(folder) / "source", Path(folder) / "clip.mp4"
        boto3.client("s3", region_name=os.environ.get("AWS_REGION", "ap-southeast-2")).download_file(os.environ["S3_MEDIA_BUCKET"], data["storage_key"], str(video))
        clip_start, clip_end = compute_window(probe_duration(video), start, end)
        subprocess.run([
            "ffmpeg", "-nostdin", "-v", "error", "-ss", str(clip_start), "-i", str(video),
            "-t", str(clip_end - clip_start), "-map", "0:v:0", "-map", "0:a:0?", "-sn", "-dn",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", "-y", str(clip),
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
        if probe_duration(clip) > 6.001 or not 0 < clip.stat().st_size <= MAX_BYTES:
            raise ValueError("Invalid clip size or duration")
        return clip.read_bytes()


if __name__ == "__main__":
    try:
        output = create_clip(json.load(sys.stdin))
        sys.stdout.buffer.write(output)
    except Exception as error:
        print(f"Step clip failed: {type(error).__name__}", file=sys.stderr)
        sys.exit(1)
