from functools import lru_cache
from pathlib import Path

from .yolo import YoloDetector

# One entry per category. Adding a new category means adding one entry here.
#   conf:     minimum confidence to keep a box
#   imgsz:    size the image is resized to before detection
#   aspect:   allowed width-to-height range for a box (None means no check)
#   min_side: smallest allowed width or height in pixels
SETTINGS = {
    "face": {
        "weights": Path("models/yolov8n-face.pt"),
        "conf": 0.35,
        "imgsz": 640,
    },
    "plate": {
        "weights": Path("models/license-plate-finetune-v1l.pt"),
        "conf": 0.4,
        "imgsz": 1280,
        "aspect": (2.0, 5.5),
        "min_side": 25,
    },
}

CATEGORIES = list(SETTINGS)


@lru_cache(maxsize=None)
def get_detector(category: str) -> YoloDetector:
    s = SETTINGS[category]
    return YoloDetector(
        category,
        s["weights"],
        s["conf"],
        s["imgsz"],
        aspect=s.get("aspect"),
        min_side=s.get("min_side", 0),
    )