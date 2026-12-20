import { useEffect, useRef, useState } from "react";
import "./App.css";

const API = "http://localhost:8000";
const MIN_SIZE = 8; // ignore accidental clicks that drag less than 8 pixels

export default function App() {
  const [mediaType, setMediaType] = useState("image");
  const [step, setStep] = useState("upload"); // upload | review | done
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [jobId, setJobId] = useState(null);
  const [regions, setRegions] = useState([]);
  const [imgSize, setImgSize] = useState(null);
  const [style, setStyle] = useState("blur");
  const [drag, setDrag] = useState(null);
  const [outputUrl, setOutputUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [categories, setCategories] = useState({ face: true, plate: true });
  const [progress, setProgress] = useState(0);
  const [videoMode, setVideoMode] = useState("fast");

  const overlayRef = useRef(null);
  const nextManualId = useRef(1000);

  // Free the browser's copy of the image when it's replaced
  useEffect(() => {
    return () => previewUrl && URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  async function upload() {
    const chosen = Object.keys(categories).filter((c) => categories[c]);
    if (chosen.length === 0) {
      setError("Choose at least one category");
      return;
    }

    setBusy(true);
    setProgress(0);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${API}/jobs`, { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);

      if (data.type === "video") {
        await processVideo(data.job_id, chosen);
        return;
      }

      const det = await fetch(
        `${API}/jobs/${data.job_id}/detect?categories=${chosen.join(",")}`,
        { method: "POST" }
      );
      const result = await det.json();
      if (!det.ok) throw new Error(result.detail);

      setJobId(data.job_id);
      setMediaType("image");
      setRegions(result.detections.map((d) => ({ ...d, selected: true })));
      setPreviewUrl(URL.createObjectURL(file));
      setStep("review");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function processVideo(id, chosen) {
    const params = new URLSearchParams({ categories: chosen.join(","), style });
    if (videoMode === "fast"){
      params.set("every_n", "10");
      params.set("track", "true");
    } else {
      params.set("every_n", "1");
    }
    const res = await fetch(`${API}/jobs/${id}/process-video?${params}`, {
      method: "POST",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail);

    // Poll the status until the background job finishes
    while (true) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const statusRes = await fetch(`${API}/jobs/${id}/status`);
      const s = await statusRes.json();
      setProgress(s.progress);

      if (s.status === "failed") throw new Error(s.message || "Video processing failed");
      if (s.status === "done") break;
    }

    setJobId(id);
    setMediaType("video");
    setOutputUrl(`${API}/jobs/${id}/output?t=${Date.now()}`);
    setStep("done");
  }

  async function apply() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${API}/jobs/${jobId}/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ style, regions }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);

      setOutputUrl(`${API}/jobs/${jobId}/output?t=${Date.now()}`);
      setStep("done");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setStep("upload");
    setFile(null);
    setPreviewUrl("");
    setJobId(null);
    setRegions([]);
    setImgSize(null);
    setOutputUrl("");
    setError("");
  }

  function toggle(id) {
    setRegions((prev) =>
      prev.map((r) => (r.id === id ? { ...r, selected: !r.selected } : r))
    );
  }

  // Convert a pointer position on the overlay into original-image pixels
  function toImageCoords(e) {
    const rect = overlayRef.current.getBoundingClientRect();
    const sx = imgSize.w / rect.width;
    const sy = imgSize.h / rect.height;
    return {
      x: Math.round((e.clientX - rect.left) * sx),
      y: Math.round((e.clientY - rect.top) * sy),
    };
  }

  function onPointerDown(e) {
    // Only start a drag when the empty overlay is hit, not an existing box
    if (e.target !== e.currentTarget) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toImageCoords(e);
    setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
  }

  function onPointerMove(e) {
    if (!drag) return;
    const p = toImageCoords(e);
    setDrag({ ...drag, x1: p.x, y1: p.y });
  }

  function onPointerUp() {
    if (!drag) return;
    const box = {
      x: Math.min(drag.x0, drag.x1),
      y: Math.min(drag.y0, drag.y1),
      width: Math.abs(drag.x1 - drag.x0),
      height: Math.abs(drag.y1 - drag.y0),
    };
    if (box.width >= MIN_SIZE && box.height >= MIN_SIZE) {
      setRegions((prev) => [
        ...prev,
        {
          id: nextManualId.current++,
          category: "manual",
          box,
          confidence: null,
          source: "manual",
          selected: true,
        },
      ]);
    }
    setDrag(null);
  }

  const selectedCount = regions.filter((r) => r.selected).length;

  if (step === "upload") {
    return (
      <main className="app">
        <h1>PrivyVision</h1>
        <input
          type="file"
          accept="image/jpeg,image/png,video/mp4,video/quicktime"
          onChange={(e) => setFile(e.target.files[0])}
        />

        <div className="controls">
          {Object.keys(categories).map((c) => (
            <label key={c}>
              <input
                type="checkbox"
                checked={categories[c]}
                onChange={(e) =>
                  setCategories({ ...categories, [c]: e.target.checked })
                }
              />{" "}
              {c === "face" ? "Faces" : "Number plates"}
            </label>
          ))}
        </div>

        <div className="controls">
          {file?.type.startsWith("video") && (
            <select value={videoMode} onChange={(e) => setVideoMode(e.target.value)}>
              <option value="fast">Fast (tracking)</option>
              <option value="quality">Best quality (every frame)</option>
            </select>
          )}
          <select value={style} onChange={(e) => setStyle(e.target.value)}>
            <option value="blur">Blur</option>
            <option value="pixelate">Pixelate</option>
            <option value="solid">Solid box</option>
          </select>
          <button className="primary" disabled={!file || busy} onClick={upload}>
            {busy ? "Processing…" : "Upload and process"}
          </button>
        </div>

        {busy && file?.type.startsWith("video") && (
          <div style={{ marginTop: 16 }}>
            <div className="progress">
              <div className="progress-fill" style={{ width: `${progress * 100}%` }} />
            </div>
            <p className="muted">
              {progress >= 1
                ? "Finishing and encoding the video…"
                : `Processing ${Math.round(progress * 100)}%`}
            </p>
          </div>
        )}
        {busy && !file?.type.startsWith("video") && (
          <p className="muted">Processing…</p>
        )}
        {error && <p className="error">{error}</p>}
      </main>
    );
  }

  if (step === "review") {
    return (
      <main className="app">
        <h1>Review regions</h1>

        <div className="stage">
          <img
            src={previewUrl}
            alt="Uploaded"
            onLoad={(e) =>
              setImgSize({ w: e.target.naturalWidth, h: e.target.naturalHeight })
            }
          />

          {imgSize && (
            <div
              ref={overlayRef}
              className="overlay"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
            >
              {regions.map((r) => (
                <div
                  key={r.id}
                  className={`box ${r.selected ? "on" : "off"}`}
                  style={{
                    left: `${(r.box.x / imgSize.w) * 100}%`,
                    top: `${(r.box.y / imgSize.h) * 100}%`,
                    width: `${(r.box.width / imgSize.w) * 100}%`,
                    height: `${(r.box.height / imgSize.h) * 100}%`,
                  }}
                  onClick={() => toggle(r.id)}
                >
                  <span className="box-label">
                    {r.category}
                    {r.confidence != null && ` ${Math.round(r.confidence * 100)}%`}
                  </span>
                </div>
              ))}

              {drag && (
                <div
                  className="draft"
                  style={{
                    left: `${(Math.min(drag.x0, drag.x1) / imgSize.w) * 100}%`,
                    top: `${(Math.min(drag.y0, drag.y1) / imgSize.h) * 100}%`,
                    width: `${(Math.abs(drag.x1 - drag.x0) / imgSize.w) * 100}%`,
                    height: `${(Math.abs(drag.y1 - drag.y0) / imgSize.h) * 100}%`,
                  }}
                />
              )}
            </div>
          )}
        </div>

        <div className="controls">
          <select value={style} onChange={(e) => setStyle(e.target.value)}>
            <option value="blur">Blur</option>
            <option value="pixelate">Pixelate</option>
            <option value="solid">Solid box</option>
          </select>
          <button className="primary" disabled={selectedCount === 0 || busy} onClick={apply}>
            {busy ? "Redacting…" : `Redact ${selectedCount} region${selectedCount === 1 ? "" : "s"}`}
          </button>
          <button onClick={reset}>Start over</button>
        </div>
        <p className="muted">
          Click a box to include or skip it. Drag on empty space to add one.
        </p>
        {error && <p className="error">{error}</p>}
      </main>
    );
  }

  return (
    <main className="app">
      <h1>{mediaType === "video" ? "Redacted video" : "Redacted"}</h1>

      {mediaType === "video" ? (
        <video src={outputUrl} controls style={{ width: "100%" }} />
      ) : (
        <img src={outputUrl} alt="Redacted result" style={{ width: "100%" }} />
      )}

      <p className="muted">
        Files are deleted 5 minutes after you download them. If you don't download,
        they're deleted 10 minutes after upload.
      </p>
      <div className="controls">
        <a className="button" href={`${API}/jobs/${jobId}/download`}>
          Download
        </a>
        <a href={`${API}/jobs/${jobId}/report`}>Report (JSON)</a>
        <button onClick={reset}>Start over</button>
      </div>
    </main>
  );
}