import subprocess
import tempfile
from pathlib import Path

import cv2

from app.redact import redact

MAX_SECONDS = 30


def probe(path: Path) -> dict:
    """Read basic facts about a video without decoding every frame."""
    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        raise ValueError("Could not open the video")

    fps = cap.get(cv2.CAP_PROP_FPS) or 0
    frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    info = {
        "width": int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)),
        "height": int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)),
        "fps": round(fps, 2),
        "frames": frames,
        "seconds": round(frames / fps, 2) if fps else 0,
    }
    cap.release()
    return info


def check_length(path: Path) -> dict:
    info = probe(path)
    if info["seconds"] <= 0 or info["seconds"] > MAX_SECONDS:
        raise ValueError(f"Video must be between 1 and {MAX_SECONDS} seconds long")
    return info


def redact_video(src: Path, dst: Path, detect_frame, style: str, every_n: int = 5) -> dict:
    """
    detect_frame(image_path) -> list of detections, the same as for images.
    Detection runs on every `every_n`th frame. The boxes from that frame are
    reused for the frames that follow, until the next detection.
    """
    cap = cv2.VideoCapture(str(src))
    fps = cap.get(cv2.CAP_PROP_FPS) or 25
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    frame_no = 0
    boxes = []
    boxes_applied = 0

    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / "raw.mp4"
        writer = cv2.VideoWriter(
            str(raw), cv2.VideoWriter_fourcc(*"mp4v"), fps, (width, height)
        )

        while True:
            ok, frame = cap.read()
            if not ok:
                break

            if frame_no % every_n == 0:
                sample = Path(tmp) / "frame.png"
                cv2.imwrite(str(sample), frame)
                boxes = [d["box"] for d in detect_frame(sample)]
                boxes_applied += len(boxes)

            writer.write(redact(frame, boxes, style) if boxes else frame)
            frame_no += 1

        cap.release()
        writer.release()

        # Re-encode as H.264 for browser playback, remove all metadata, and drop audio
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", str(raw),
                "-map_metadata", "-1",
                "-an",
                "-c:v", "libx264",
                "-pix_fmt", "yuv420p",
                "-movflags", "+faststart",
                str(dst),
            ],
            check=True,
        )

    return {"frames": frame_no, "detected_every": every_n, "boxes_applied": boxes_applied}