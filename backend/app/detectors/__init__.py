from functools import lru_cache
from pathlib import Path

from .yolo import YoloDetector

# One entry per category. Adding a new category means adding one entry here.
#   conf:  minimum confidence to keep a box (lower finds more, with more false alarms)
#   imgsz: size the image is resized to before detection (larger finds smaller objects, but is slower)
SETTINGS = {
    "face": {
        "weights": Path("models/yolov8n-face.pt"),
        "conf": 0.35,
        "imgsz": 640,
    },
    "plate": {
        "weights": Path("models/yolov8-license-plate.pt"),
        "conf": 0.15,
        "imgsz": 1280,
    },
}

CATEGORIES = list(SETTINGS)


@lru_cache(maxsize=None)
def get_detector(category: str) -> YoloDetector:
    s = SETTINGS[category]
    return YoloDetector(category, s["weights"], s["conf"], s["imgsz"])