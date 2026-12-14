from pathlib import Path

import cv2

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