"""Direct Twelve Labs Pegasus adapter for short, silent quantity clips."""
import base64
import json
import os
import tempfile
from pathlib import Path
from urllib.request import Request, urlopen

from pegasus_quantity import FIELDS, MAX_INLINE_BYTES, PROMPT, _validate_result, compute_window, extract_clip, probe_duration

ENDPOINT = "https://api.twelvelabs.io/v1.3/analyze"


def analyze_quantity(video_path, phrase_start, phrase_end, spoken_text, ingredient, *, api_key, model_name="pegasus1.6", opener=urlopen):
    if not isinstance(api_key, str) or not api_key.strip():
        raise ValueError("TWELVELABS_API_KEY is required")
    if not isinstance(spoken_text, str) or not spoken_text.strip() or len(spoken_text) > 2000:
        raise ValueError("Invalid spoken text")
    if not isinstance(ingredient, str) or not ingredient.strip() or len(ingredient) > 200:
        raise ValueError("Invalid ingredient")
    start, end = compute_window(probe_duration(Path(video_path)), phrase_start, phrase_end)
    if end - start < 1:
        raise ValueError("Clip too short for Twelve Labs")
    with tempfile.TemporaryDirectory(prefix="tadka-quantity-") as directory:
        clip = Path(directory) / "clip.mp4"
        extract_clip(Path(video_path), clip, start, end)
        data = clip.read_bytes()
        if not data or len(data) > MAX_INLINE_BYTES:
            raise ValueError("Video clip is empty or exceeds inline limit")
        context = json.dumps({"ingredient": ingredient, "spoken_text": spoken_text}, ensure_ascii=False)
        payload = {"model_name": model_name, "video": {"type": "base64_string", "base64_string": base64.b64encode(data).decode("ascii")},
                   "prompt": PROMPT + "\nTarget ingredient and contributor speech: " + context,
                   "stream": False, "temperature": 0, "max_tokens": 1024,
                   "response_format": {"type": "json_schema", "json_schema": {"type": "object", "properties": {field: {"type": "string"} for field in sorted(FIELDS)}, "required": sorted(FIELDS)}}}
        request = Request(ENDPOINT, data=json.dumps(payload, ensure_ascii=False).encode("utf-8"), headers={"Content-Type": "application/json", "x-api-key": api_key}, method="POST")
        with opener(request, timeout=300) as response:
            envelope = json.loads(response.read())
        if envelope.get("finish_reason") != "stop":
            raise ValueError("Twelve Labs response did not finish")
        result = _validate_result(json.loads(envelope["data"]))
    return {"ingredient": ingredient, "spoken_text": spoken_text, "clip_start": start, "clip_end": end, "result": result, "metering": envelope.get("usage", {})}


def main():
    import argparse
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).with_name(".env"))
    parser = argparse.ArgumentParser(description="Test Twelve Labs Pegasus quantity analysis")
    parser.add_argument("video", type=Path)
    parser.add_argument("--start", type=float, required=True)
    parser.add_argument("--end", type=float, required=True)
    parser.add_argument("--spoken", required=True)
    parser.add_argument("--ingredient", required=True)
    parser.add_argument("--model", choices=("pegasus1.5", "pegasus1.6"), default="pegasus1.6")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.output.exists():
        raise SystemExit("Output already exists; choose another path")
    result = analyze_quantity(args.video, args.start, args.end, args.spoken, args.ingredient, api_key=os.environ.get("TWELVELABS_API_KEY", ""), model_name=args.model)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("x", encoding="utf-8") as target:
        json.dump(result, target, ensure_ascii=False, indent=2)
    print(f"Quantity analysis saved to {args.output}")


if __name__ == "__main__":
    main()
