import cv2
import numpy as np

def redact(image: np.ndarray, boxes: list[dict], style: str) -> np.ndarray:
    out = image.copy()
    height, width = out.shape[:2]

    for b in boxes:
        x1, y1 = max(0, b["x"]), max(0, b["y"])
        x2, y2 = min(width, b["x"] + b["width"]), min(height, b["y"] + b["height"])
        if x2 <= x1 or y2 <= y1:
            continue

        roi = out[y1:y2, x1:x2]

        if style == "blur":
            k = max(15, (min(roi.shape[:2]) // 3) | 1)
            out[y1:y2, x1:x2] = cv2.GaussianBlur(roi, (k, k), 0)
        elif style == "pixelate":
            cell = max(4, min(roi.shape[:2]) // 8)
            small = cv2.resize(
                roi,
                (max(1, roi.shape[1] // cell), max(1, roi.shape[0] // cell)),
                interpolation=cv2.INTER_LINEAR,
            )
            out[y1:y2, x1:x2] = cv2.resize(
                small, (roi.shape[1], roi.shape[0]), interpolation=cv2.INTER_NEAREST
            )
        elif style == "solid":
            out[y1:y2, x1:x2] = 0
    return out