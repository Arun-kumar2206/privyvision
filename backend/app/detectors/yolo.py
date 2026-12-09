from pathlib import Path

from ultralytics import YOLO

from .device import pick_device


class YoloDetector:
    def __init__(self, category: str, weights: Path, conf: float, imgsz: int):
        self.category = category
        self.conf = conf
        self.imgsz = imgsz
        self.device = pick_device()
        print(f"[{category}] loading {weights.name} on {self.device} (conf={conf}, imgsz={imgsz})")
        self.model = YOLO(str(weights))

    def detect(self, image_path: Path) -> list[dict]:
        results = self.model.predict(
            str(image_path),
            device=self.device,
            conf=self.conf,
            imgsz=self.imgsz,
            verbose=False,
        )
        detections = []
        for box in results[0].boxes:
            x1, y1, x2, y2 = box.xyxy[0].tolist()
            detections.append({
                "category": self.category,
                "box": {
                    "x": round(x1),
                    "y": round(y1),
                    "width": round(x2 - x1),
                    "height": round(y2 - y1),
                },
                "confidence": round(float(box.conf[0]), 3),
                "source": "model",
            })
        return detections