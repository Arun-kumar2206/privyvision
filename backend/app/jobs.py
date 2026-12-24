import json
import threading
import time
from pathlib import Path
from app.report import REPORT_DIR

JOBS_DIR = Path("jobs")
UPLOAD_DIR = Path("uploads")
OUTPUT_DIR = Path("outputs")
BOXES_DIR = Path("boxes")

UNDOWNLOADED_TTL = 10 * 60  # seconds after upload
DOWNLOADED_TTL = 5 * 60     # seconds after download
SWEEP_EVERY = 30            # how often the cleanup thread checks

JOBS_DIR.mkdir(exist_ok=True)
BOXES_DIR.mkdir(exist_ok=True)


def _record_path(job_id: str) -> Path:
    return JOBS_DIR / f"{job_id}.json"


def _write(job_id: str, record: dict) -> None:
    _record_path(job_id).write_text(json.dumps(record))


def create_record(job_id: str) -> None:
    _write(job_id, {
        "created_at": time.time(),
        "downloaded_at": None,
        "status": "uploaded",
        "progress": 0.0,
        "message": None,
    })


def load_record(job_id: str) -> dict | None:
    path = _record_path(job_id)
    if not path.exists():
        return None
    return json.loads(path.read_text())


def mark_downloaded(job_id: str) -> None:
    record = load_record(job_id)
    # Only the first download starts the timer, so repeat downloads don't extend it
    if record and record["downloaded_at"] is None:
        record["downloaded_at"] = time.time()
        _write(job_id, record)

def update_record(job_id: str, **fields) -> None:
    record = load_record(job_id)
    if record is None:
        return
    record.update(fields)
    _write(job_id, record)


def _expires_at(record: dict) -> float:
    if record["downloaded_at"] is None:
        return record["created_at"] + UNDOWNLOADED_TTL
    return record["downloaded_at"] + DOWNLOADED_TTL


def delete_job(job_id: str) -> None:
    files = (
        list(UPLOAD_DIR.glob(f"{job_id}.*"))
        + list(OUTPUT_DIR.glob(f"{job_id}.*"))
        + [REPORT_DIR / f"{job_id}.json", BOXES_DIR / f"{job_id}.json", _record_path(job_id)]
    )
    for path in files:
        path.unlink(missing_ok=True)


def sweep() -> None:
    now = time.time()
    for path in JOBS_DIR.glob("*.json"):
        job_id = path.stem
        record = load_record(job_id)
        if record is None:
            continue
        if record.get("status") in ("queued", "processing"):
            continue
        if _expires_at(record) <= now:
            delete_job(job_id)


def start_cleanup_thread() -> None:
    def loop():
        while True:
            try:
                sweep()
            except Exception as err:
                print(f"[cleanup] {err}")
            time.sleep(SWEEP_EVERY)

    # daemon=True means the thread stops when the server stops
    threading.Thread(target=loop, daemon=True).start()