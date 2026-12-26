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


# Tried in order; the first one this OpenCV build provides is used.
# The Mac build has CSRT and KCF. The Linux container build has MIL.
TRACKER_FACTORIES = ["TrackerCSRT_create", "TrackerKCF_create", "TrackerMIL_create"]


def _new_tracker():
    for name in TRACKER_FACTORIES:
        factory = getattr(cv2, name, None)
        if factory is None and hasattr(cv2, "legacy"):
            factory = getattr(cv2.legacy, name, None)
        if factory is not None:
            return factory()
    raise RuntimeError("This OpenCV build has no usable object tracker")


def detect_video(
    src: Path,
    detect_frame,
    every_n: int = 1,
    track: bool = False,
    on_progress=None,
) -> dict:
    """
    Run the models and record the boxes for every frame. Nothing is drawn here,
    so the result can be rendered later with any style.
    """
    cap = cv2.VideoCapture(str(src))
    if not cap.isOpened():
        raise ValueError("Could not open the video")

    fps = cap.get(cv2.CAP_PROP_FPS) or 25
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

    per_frame = []      # one list of {"category", "box"} per frame
    boxes = []
    trackers = []       # (tracker, category) pairs
    frame_no = 0
    detections_run = 0

    with tempfile.TemporaryDirectory() as tmp:
        sample = Path(tmp) / "frame.png"

        while True:
            ok, frame = cap.read()
            if not ok:
                break

            if frame_no % every_n == 0:
                cv2.imwrite(str(sample), frame)
                boxes = [
                    {"category": d["category"], "box": d["box"]}
                    for d in detect_frame(sample)
                ]
                detections_run += 1

                trackers = []
                if track:
                    for d in boxes:
                        b = d["box"]
                        t = _new_tracker()
                        t.init(frame, (b["x"], b["y"], b["width"], b["height"]))
                        trackers.append((t, d["category"]))

            elif track and trackers:
                kept_boxes, kept = [], []
                for t, category in trackers:
                    found, (x, y, w, h) = t.update(frame)
                    if found:
                        box = {"x": int(x), "y": int(y), "width": int(w), "height": int(h)}
                        kept_boxes.append({"category": category, "box": box})
                        kept.append((t, category))
                boxes, trackers = kept_boxes, kept

            per_frame.append(list(boxes))
            frame_no += 1

            if on_progress:
                on_progress(frame_no, total)

    cap.release()

    return {
        "fps": fps,
        "width": width,
        "height": height,
        "frames": frame_no,
        "detected_every": every_n,
        "detections_run": detections_run,
        "tracking": track,
        "boxes": per_frame,
    }


def render_video(
    src: Path,
    dst: Path,
    per_frame: list[list[dict]],
    style: str,
    fps: float,
    width: int,
    height: int,
) -> int:
    """Draw the saved boxes onto every frame and pipe the frames straight into ffmpeg."""
    cap = cv2.VideoCapture(str(src))
    if not cap.isOpened():
        raise ValueError("Could not open the video")

    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "bgr24",
        "-s", f"{width}x{height}", "-r", str(fps),
        "-i", "-",
        "-map_metadata", "-1",
        "-an",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        str(dst),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    frame_no = 0
    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                break

            boxes = [d["box"] for d in per_frame[frame_no]] if frame_no < len(per_frame) else []
            out = redact(frame, boxes, style) if boxes else frame
            proc.stdin.write(out.tobytes())
            frame_no += 1
    finally:
        cap.release()
        proc.stdin.close()
        ret = proc.wait()

    if ret != 0:
        raise subprocess.CalledProcessError(ret, cmd)
    return frame_no