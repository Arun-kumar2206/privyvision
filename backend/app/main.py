import uuid
import cv2
import subprocess
import threading
import json

from pathlib import Path
from typing import Literal
from fastapi import FastAPI, File, HTTPException, Query, UploadFile, BackgroundTasks, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from contextlib import asynccontextmanager
from app.jobs import create_record, mark_downloaded, start_cleanup_thread, load_record, update_record, BOXES_DIR
from pydantic import BaseModel
from app.detectors import CATEGORIES, get_detector
from app.redact import redact
from app.video import check_length, detect_video, render_video
from app.report import REPORT_DIR, write_report


def find_upload(job_id: str) -> Path | None:
    if not job_id.isalnum():
        return None
    matches = list(UPLOAD_DIR.glob(f"{job_id}.*"))
    return matches[0] if matches else None

UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

OUTPUT_DIR = Path("outputs")
OUTPUT_DIR.mkdir(exist_ok=True)

ALLOWED_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "video/mp4": ".mp4",
    "video/quicktime": ".mov",
}
MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_VIDEO_BYTES = 100 * 1024 * 1024


@asynccontextmanager
async def lifespan(app: FastAPI):
    start_cleanup_thread()
    yield

app = FastAPI(title="PrivyVision", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# One video at a time, because the models are shared and MPS is not thread-safe
video_lock = threading.Lock()


def run_video_job(job_id: str, path: Path, wanted: list[str], every_n: int, track: bool):
    with video_lock:
        update_record(job_id, status="processing", progress=0.0, message=None)

        def detect_frame(sample: Path) -> list[dict]:
            found = []
            for category in wanted:
                found.extend(get_detector(category).detect(sample))
            return found

        def on_progress(done: int, total: int) -> None:
            if total:
                update_record(job_id, progress=round(done / total, 3))

        try:
            result = detect_video(
                path, detect_frame, every_n=every_n, track=track, on_progress=on_progress
            )
            (BOXES_DIR / f"{job_id}.json").write_text(json.dumps(result))
            update_record(job_id, status="done", progress=1.0)
        except Exception as err:
            update_record(job_id, status="failed", message=str(err))

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/jobs")
async def create_job(file: UploadFile = File(...)):
    ext = ALLOWED_TYPES.get(file.content_type)
    if ext is None:
        raise HTTPException(400, "Only JPEG, PNG, MP4 and MOV files are supported")

    is_video = ext in (".mp4", ".mov")
    data = await file.read()
    limit = MAX_VIDEO_BYTES if is_video else MAX_IMAGE_BYTES
    if len(data) > limit:
        raise HTTPException(413, f"File is too large (max {limit // (1024 * 1024)} MB)")

    job_id = uuid.uuid4().hex
    path = UPLOAD_DIR / f"{job_id}{ext}"
    path.write_bytes(data)

    if is_video:
        try:
            check_length(path)
        except ValueError as err:
            path.unlink(missing_ok=True)
            raise HTTPException(400, str(err))

    create_record(job_id)
    return {"job_id": job_id, "type": "video" if is_video else "image"}

@app.post("/jobs/{job_id}/detect")
def detect(job_id: str, categories: str = "face,plate"):
    path = find_upload(job_id)
    if path is None:
        raise HTTPException(404, "Job not found")

    wanted = [c for c in categories.split(",") if c in CATEGORIES]
    if not wanted:
        raise HTTPException(400, "No valid categories selected")

    detections = []
    for category in wanted:
        detections.extend(get_detector(category).detect(path))

    for i, d in enumerate(detections, start=1):
        d["id"] = i

    return {"job_id": job_id, "detections": detections}

class Box(BaseModel):
    x: int
    y: int
    width: int
    height: int

class Region(BaseModel):
    id: int
    category: str
    source: str
    confidence: float | None = None
    box: Box
    selected: bool = True

class ApplyRequest(BaseModel):
    style: Literal["blur", "pixelate", "solid"] = "blur"
    regions: list[Region]

@app.post("/jobs/{job_id}/apply")
def apply(job_id: str, req: ApplyRequest):
    path = find_upload(job_id)
    if path is None:
        raise HTTPException(404, "Job not found")

    # cv2.imread decodes pixels only, so EXIF metadata is not carried over
    image = cv2.imread(str(path))
    if image is None:
        raise HTTPException(500, "Could not read the image")

    selected = [r.box.model_dump() for r in req.regions if r.selected]
    result = redact(image, selected, req.style)
    cv2.imwrite(str(OUTPUT_DIR / f"{job_id}{path.suffix}"), result)

    write_report(job_id, {
        "media_type": "image",
        "style": req.style,
        "regions": [
            {
                "id": r.id,
                "category": r.category,
                "source": r.source,
                "confidence": r.confidence,
                "box": r.box.model_dump(),
                "redacted": r.selected,
            }
            for r in req.regions
        ],
        "summary": {"found": len(req.regions), "redacted": len(selected)},
    })
    return {"job_id": job_id, "redacted_regions": len(selected)}

@app.post("/jobs/{job_id}/preview")
def preview(job_id: str, req: ApplyRequest):
    path = find_upload(job_id)
    if path is None:
        raise HTTPException(404, "Job not found")

    image = cv2.imread(str(path))
    if image is None:
        raise HTTPException(500, "Could not read the image")

    selected = [r.box.model_dump() for r in req.regions if r.selected]
    result = redact(image, selected, req.style)

    # imencode writes pixels only, so the preview carries no metadata either
    ok, buf = cv2.imencode(path.suffix, result)
    if not ok:
        raise HTTPException(500, "Could not encode the preview")

    media = "image/png" if path.suffix == ".png" else "image/jpeg"
    return Response(content=buf.tobytes(), media_type=media)


@app.get("/jobs/{job_id}/output")
def get_output(job_id: str):
    if not job_id.isalnum():
        raise HTTPException(404, "Output not found")
    matches = list(OUTPUT_DIR.glob(f"{job_id}.*"))
    if not matches:
        raise HTTPException(404, "Output not found")
    return FileResponse(matches[0])

@app.get("/jobs/{job_id}/source")
def get_source(job_id: str):
    if not job_id.isalnum():
        raise HTTPException(404, "Source not found")
    path = find_upload(job_id)
    if path is None:
        raise HTTPException(404, "Source not found")
    return FileResponse(path)

@app.get("/jobs/{job_id}/download")
def download(job_id: str):
    if not job_id.isalnum():
        raise HTTPException(404, "Output not found")
    matches = list(OUTPUT_DIR.glob(f"{job_id}.*"))
    if not matches:
        raise HTTPException(404, "Output not found")

    mark_downloaded(job_id)
    return FileResponse(matches[0], filename=f"redacted-{matches[0].name}")

@app.post("/jobs/{job_id}/process-video", status_code=202)
def process_video(
    job_id: str,
    background: BackgroundTasks,
    categories: str = "face,plate",
    every_n: int = Query(1, ge=1, le=30),
    track: bool = False,
):
    path = find_upload(job_id)
    if path is None or path.suffix not in (".mp4", ".mov"):
        raise HTTPException(404, "Video job not found")

    wanted = [c for c in categories.split(",") if c in CATEGORIES]
    if not wanted:
        raise HTTPException(400, "No valid categories selected")

    update_record(job_id, status="queued", progress=0.0, message=None)
    background.add_task(run_video_job, job_id, path, wanted, every_n, track)
    return {"job_id": job_id, "status": "queued"}

@app.get("/jobs/{job_id}/report")
def get_report(job_id: str):
    if not job_id.isalnum():
        raise HTTPException(404, "Report not found")
    path = REPORT_DIR / f"{job_id}.json"
    if not path.exists():
        raise HTTPException(404, "Report not found")

    # Downloading the report counts as a download for the cleanup timer
    mark_downloaded(job_id)
    return FileResponse(path, filename=f"report-{job_id}.json", media_type="application/json")

@app.get("/jobs/{job_id}/status")
def job_status(job_id: str):
    if not job_id.isalnum():
        raise HTTPException(404, "Job not found")
    record = load_record(job_id)
    if record is None:
        raise HTTPException(404, "Job not found")
    return {
        "job_id": job_id,
        "status": record.get("status", "uploaded"),
        "progress": record.get("progress", 0.0),
        "message": record.get("message"),
    }

@app.post("/jobs/{job_id}/render-video")
def render_job_video(job_id: str, style: Literal["blur", "pixelate", "solid"] = "blur"):
    if not job_id.isalnum():
        raise HTTPException(404, "Video job not found")
    path = find_upload(job_id)
    if path is None or path.suffix not in (".mp4", ".mov"):
        raise HTTPException(404, "Video job not found")

    boxes_path = BOXES_DIR / f"{job_id}.json"
    if not boxes_path.exists():
        raise HTTPException(409, "Video is still processing or has not been processed")

    result = json.loads(boxes_path.read_text())
    dst = OUTPUT_DIR / f"{job_id}.mp4"
    render_video(
        path, dst, result["boxes"], style,
        fps=result["fps"], width=result["width"], height=result["height"],
    )

    write_report(job_id, {
        "media_type": "video",
        "style": style,
        "summary": {
            "frames": result["frames"],
            "detected_every": result["detected_every"],
            "detections_run": result["detections_run"],
            "tracking": result["tracking"],
        },
        "regions": [],
        "note": "Per-frame boxes are not listed for video yet.",
    })
    return {"job_id": job_id, "style": style, "frames": result["frames"]}