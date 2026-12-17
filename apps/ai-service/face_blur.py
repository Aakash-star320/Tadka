"""Local face-blurring boundary for sampled image frames.

No remote provider is called here. Detection can miss faces, so callers must not
represent blur as anonymity. Classifier failures abort rather than emitting the
input frame. This module is not used by the development-only worker yet.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class BlurredFrame:
    jpeg: bytes
    timestamp_seconds: float


class FaceBlurrer:
    def __init__(self):
        import cv2
        self.cv2 = cv2
        self.detector = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
        if self.detector.empty():
            raise RuntimeError("Face detector could not be initialized")

    def blur(self, frame, timestamp_seconds: float) -> BlurredFrame:
        cv2 = self.cv2
        if frame is None or timestamp_seconds < 0:
            raise ValueError("Invalid frame")
        image = frame.copy()
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        height, width = image.shape[:2]
        faces = self.detector.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=4, minSize=(24, 24))
        for x, y, w, h in faces:
            # Expand boxes to cover edges of detected faces.
            x1, y1 = max(0, x - w // 4), max(0, y - h // 4)
            x2, y2 = min(width, x + w + w // 4), min(height, y + h + h // 4)
            region = image[y1:y2, x1:x2]
            image[y1:y2, x1:x2] = cv2.GaussianBlur(region, (0, 0), sigmaX=max(w, h) / 6)
        ok, encoded = cv2.imencode(".jpg", image)
        if not ok:
            raise RuntimeError("Could not encode blurred frame")
        return BlurredFrame(encoded.tobytes(), timestamp_seconds)

    def sample_window(self, video_path: str, speech_start: float, speech_end: float,
                      frames_per_second: float = 2.0) -> list[BlurredFrame]:
        """Sample a 3s-before / 5s-after phrase window, bounded to actual video.

        Timestamped frames are only returned after local blurring. Never send
        the raw capture, decoded frames or original media to a visual provider.
        """
        import math

        if (not all(math.isfinite(x) for x in (speech_start, speech_end, frames_per_second))
                or speech_start < 0 or speech_end <= speech_start
                or not 0 < frames_per_second <= 5 or speech_end - speech_start > 120):
            raise ValueError("Invalid sampling window")
        cv2 = self.cv2
        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            cap.release()
            raise ValueError("Cannot open source video")
        try:
            fps = cap.get(cv2.CAP_PROP_FPS)
            count = cap.get(cv2.CAP_PROP_FRAME_COUNT)
            if not math.isfinite(fps) or fps <= 0 or not math.isfinite(count) or count <= 0:
                raise ValueError("Video duration unavailable")
            duration = count / fps
            start, end = max(0.0, speech_start - 3.0), min(duration, speech_end + 5.0)
            if start >= end or speech_start >= duration:
                raise ValueError("Timestamp outside video")
            result = []
            for i in range(math.ceil((end - start) * frames_per_second)):
                timestamp = start + i / frames_per_second
                cap.set(cv2.CAP_PROP_POS_MSEC, timestamp * 1000)
                ok, image = cap.read()
                if not ok:
                    raise ValueError("Unable to read sampled frame")
                # Capture reports the next frame index after read. Record the
                # decoded frame's actual position, not just our seek request.
                position = cap.get(cv2.CAP_PROP_POS_FRAMES)
                if not math.isfinite(position) or position < 1:
                    raise ValueError("Sample timestamp unavailable")
                actual_timestamp = (position - 1) / fps
                if actual_timestamp < 0 or actual_timestamp >= duration:
                    raise ValueError("Sample timestamp outside video")
                result.append(self.blur(image, actual_timestamp))
            return result
        finally:
            cap.release()
