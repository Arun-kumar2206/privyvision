import json 
from datetime import datetime, timezone
from pathlib import Path

REPORT_DIR = Path("reports")
REPORT_DIR.mkdir(exist_ok=True)

def write_report(job_id: str, data: dict) -> Path:
    report = {
        "job_id": job_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        **data,
    }
    path = REPORT_DIR / f"{job_id}.json"
    path.write_text(json.dumps(report, indent=2))
    return path