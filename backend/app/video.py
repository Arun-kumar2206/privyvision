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


def _new_tracker():
    # CSRT is in the main module on newer OpenCV, and under "legacy" on some builds
    if hasattr(cv2, "TrackerCSRT_create"):
        return cv2.TrackerCSRT_create()
    return cv2.legacy.TrackerCSRT_create()


def redact_video(
    src: Path,
    dst: Path,
    detect_frame,
    style: str,
    every_n: int = 1,
    track: bool = False,
    on_progress=None,
) -> dict:
    cap = cv2.VideoCapture(str(src))
    fps = cap.get(cv2.CAP_PROP_FPS) or 25
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

    frame_no = 0
    boxes = []
    trackers = []
    detections_run = 0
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
                # Detection frame: fresh boxes, and fresh trackers started on them
                sample = Path(tmp) / "frame.png"
                cv2.imwrite(str(sample), frame)
                boxes = [d["box"] for d in detect_frame(sample)]
                detections_run += 1
                boxes_applied += len(boxes)

                trackers = []
                if track:
                    for b in boxes:
                        t = _new_tracker()
                        t.init(frame, (b["x"], b["y"], b["width"], b["height"]))
                        trackers.append(t)

            elif track and trackers:
                # Between detections: move each box with its tracker, drop lost ones
                kept_boxes, kept_trackers = [], []
                for t in trackers:
                    found, (x, y, w, h) = t.update(frame)
                    if found:
                        kept_boxes.append(
                            {"x": int(x), "y": int(y), "width": int(w), "height": int(h)}
                        )
                        kept_trackers.append(t)
                boxes, trackers = kept_boxes, kept_trackers

            writer.write(redact(frame, boxes, style) if boxes else frame)
            frame_no += 1

            if on_progress:
                on_progress(frame_no, total)

        cap.release()
        writer.release()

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

    return {
        "frames": frame_no,
        "detected_every": every_n,
        "detections_run": detections_run,
        "tracking": track,
        "boxes_applied": boxes_applied,
    }