from pathlib import Path
from ultralytics import YOLO
from .device import pick_device

WEIGHTS = Path("models/yolov8n-face.pt")

class FaceDetector:
    def __init__(self):
        self.device = pick_device()
        print(f"[FaceDetector] loading model on {self.device}")
        self.model = YOLO(str(WEIGHTS))

    def detect(self, image_path: Path, conf: float = 0.35) -> list[dict]:
        results = self.model.predict(
            str(image_path), device=self.device, conf=conf, verbose=False
        )
        detections = []
        for box in results[0].boxes:
            x1, y1, x2, y2 = box.xyxy[0].tolist()
            detections.append({
                "category": "face",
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