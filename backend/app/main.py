import uuid
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from functools import lru_cache
from app.detectors.faces import FaceDetector

@lru_cache(maxsize=1)
def get_face_detector() -> FaceDetector:
    # Loaded once and reused, so the model is not reloaded for every request
    return FaceDetector()

def find_upload(job_id: str) -> Path | None:
    if not job_id.isalnum():
        return None
    matches = list(UPLOAD_DIR.glob(f"{job_id}.*"))
    return matches[0] if matches else None

UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

ALLOWED_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png"
}
MAX_BYTES = 10 * 1024 * 1024

app = FastAPI(title="PrivyVision")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/jobs")
async def create_job(file: UploadFile = File(...)):
    ext = ALLOWED_TYPES.get(file.content_type)
    if ext is None:
        raise HTTPException(400, "Only JPEG and PNG files are supported")

    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "File is too large (max 10MB)")

    job_id = uuid.uuid4().hex
    (UPLOAD_DIR / f"{job_id}{ext}").write_bytes(data)
    return {"job_id": job_id}

@app.post("/jobs/{job_id}/detect")
def detect(job_id: str):
    path = find_upload(job_id)
    if path is None:
        raise HTTPException(404, "Job not found")

    detections = get_face_detector().detect(path)
    for i, d in enumerate(detections, start=1):
        d["id"] = i

    return {
        "job_id": job_id,
        "detections": detections
    }