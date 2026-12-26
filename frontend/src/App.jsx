import { useEffect, useRef, useState } from "react";
import "./App.css";
import { API } from "./constants";
import Masthead from "./components/Masthead";
import UploadStep from "./components/UploadStep";
import ReviewStep from "./components/ReviewStep";
import ResultStep from "./components/ResultStep";
import WebcamCapture from "./components/WebcamCapture";
import VideoReview from "./VideoReview";


const PENDING_KEY = "privyvision-pending";

export default function App() {
  const [step, setStep] = useState("upload"); // upload | review | done
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [jobId, setJobId] = useState(null);
  const [regions, setRegions] = useState([]);
  const [style, setStyle] = useState("blur");
  const [categories, setCategories] = useState({ face: true, plate: true });
  const [videoMode, setVideoMode] = useState("fast");
  const [mediaType, setMediaType] = useState("image");
  const [outputUrl, setOutputUrl] = useState("");
  const [summary, setSummary] = useState(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [rendering, setRendering] = useState(false)
  const [redactedPreviewUrl, setRedactedPreviewUrl] = useState("");
  const [webcamOpen, setWebcamOpen] = useState(false);

  const redactedUrlRef = useRef("");
  const previewSeq = useRef(0);

  const nextManualId = useRef(1000);
  const selectedCount = regions.filter((r) => r.selected).length;

  // Free the browser's copy of the image when it's replaced
  useEffect(() => {
    return () => previewUrl && URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  // ⌘↵ / Ctrl↵ runs the redaction from the review screen
  useEffect(() => {
    if (step !== "review" || mediaType !== "image") return;
    function onKey(e) {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && selectedCount > 0 && !busy) {
        apply();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, selectedCount, busy, regions, style, jobId, mediaType]);

  // Ask the server for a fresh preview whenever the boxes or style change.
  // Changes within 150 ms are merged into one request.
  useEffect(() => {
    if (step !== "review" || mediaType !== "image" || !jobId) return;

    const seq = ++previewSeq.current;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`${API}/jobs/${jobId}/preview`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ style, regions }),
        });
        if (!res.ok) return;
        const blob = await res.blob();
        // Drop the response if a newer request has started since this one
        if (seq !== previewSeq.current) return;

        const url = URL.createObjectURL(blob);
        if (redactedUrlRef.current) URL.revokeObjectURL(redactedUrlRef.current);
        redactedUrlRef.current = url;
        setRedactedPreviewUrl(url);
      } catch {
        // Keep the last preview if a request fails
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [step, mediaType, jobId, style, regions]);

    // Restore the last upload if the page was reloaded, for example after the camera app closes
  useEffect(() => {
    const saved = localStorage.getItem(PENDING_KEY);
    if (saved) setFile(JSON.parse(saved));
  }, []);

  // Upload as soon as a file is chosen, so the capture is stored on the server right away
  async function handlePick(picked) {
    setError("");
    if (!picked) {
      setFile(null);
      return;
    }

    try {
      const form = new FormData();
      form.append("file", picked);
      const res = await fetch(`${API}/jobs`, { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);

      const saved = {
        job_id: data.job_id,
        type: data.type,
        name: picked.name,
        size: picked.size,
      };
      localStorage.setItem(PENDING_KEY, JSON.stringify(saved));
      setFile(saved);
    } catch (err) {
      setFile(null);
      setError(err.message);
    }
  }

  // Removes the saved upload from this browser and from the server
  async function removePending() {
    if (file?.job_id) {
      await fetch(`${API}/jobs/${file.job_id}`, { method: "DELETE" }).catch(() => {});
    }
    localStorage.removeItem(PENDING_KEY);
    setFile(null);
  }

  async function upload() {
    const chosen = Object.keys(categories).filter((c) => categories[c]);
    if (chosen.length === 0) {
      setError("Choose at least one category");
      return;
    }
    if (!file?.job_id) {
      setError("Choose a file first");
      return;
    }

    setBusy(true);
    setProgress(0);
    setError("");
    try {
      const id = file.job_id;

      if (file.type === "video") {
        await processVideo(id, chosen);
        return;
      }

      const det = await fetch(
        `${API}/jobs/${id}/detect?categories=${chosen.join(",")}`,
        { method: "POST" }
      );
      const result = await det.json();
      if (!det.ok) throw new Error(result.detail);

      setJobId(id);
      setMediaType("image");
      setRegions(result.detections.map((d) => ({ ...d, selected: true })));
      setPreviewUrl(`${API}/jobs/${id}/source`);
      setStep("review");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function processVideo(id, chosen) {
    const params = new URLSearchParams({ categories: chosen.join(",") });
    if (videoMode === "fast") {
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

    // Poll until detection finishes
    while (true) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const statusRes = await fetch(`${API}/jobs/${id}/status`);
      const s = await statusRes.json();
      setProgress(s.progress);

      if (s.status === "failed") throw new Error(s.message || "Video processing failed");
      if (s.status === "done") break;
    }

    // Detection saves boxes only, so render the first preview with the default style
    setStyle("blur");
    const rendered = await renderVideo(id, "blur");
    setSummary({
      frames: rendered.frames,
      speed:
        videoMode === "fast"
          ? "Fast (every 10th frame, tracked)"
          : "Best quality (every frame)",
    });

    setJobId(id);
    setMediaType("video");
    setSourceUrl(`${API}/jobs/${id}/source`);
    setStep("review");
  }

  async function renderVideo(id, newStyle) {
    const res = await fetch(
      `${API}/jobs/${id}/render-video?style=${newStyle}`,
      { method: "POST" }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail);
    setOutputUrl(`${API}/jobs/${id}/output?t=${Date.now()}`);
    return data;
  }

  async function changeVideoStyle(newStyle) {
    setStyle(newStyle);
    setRendering(true);
    setError("");
    try {
      await renderVideo(jobId, newStyle);
    } catch (err) {
      setError(err.message);
    } finally {
      setRendering(false);
    }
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

      setSummary({ found: regions.length, redacted: selectedCount });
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
    setOutputUrl("");
    setSummary(null);
    setMediaType("image");
    setProgress(0);
    setError("");
    setSourceUrl("");
    setRendering(false);
    
    if (redactedUrlRef.current) {
      URL.revokeObjectURL(redactedUrlRef.current);
      redactedUrlRef.current = "";
    }
    setRedactedPreviewUrl("");

    localStorage.removeItem(PENDING_KEY)
  }

  function toggle(id) {
    setRegions((prev) =>
      prev.map((r) => (r.id === id ? { ...r, selected: !r.selected } : r))
    );
  }

  function addBox(box) {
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

  function toggleCategory(category, checked) {
    setCategories((prev) => ({ ...prev, [category]: checked }));
  }

  return (
    <div className="shell">
      <Masthead step={step} />

      <main className="page">
        {step === "upload" && (
          <UploadStep
            file={file}
            onFileChange={handlePick}
            categories={categories}
            onToggleCategory={toggleCategory}
            videoMode={videoMode}
            onVideoModeChange={setVideoMode}
            busy={busy}
            progress={progress}
            error={error}
            onSubmit={upload}
            onRemove={removePending}
            onOpenWebcam={() => setWebcamOpen(true)}
          />
        )}

        {step === "upload" && webcamOpen && (
          <WebcamCapture
            onCapture={(f) => {
              setWebcamOpen(false);
              handlePick(f);
            }}
            onClose={() => setWebcamOpen(false)}
          />
        )}

        {step === "review" && mediaType === "video" && (
          <VideoReview
            sourceUrl={sourceUrl}
            outputUrl={outputUrl}
            redactStyle={style}
            onRedactStyleChange={changeVideoStyle}
            rendering={rendering}
            error={error}
            onContinue={() => setStep("done")}
            onReset={reset}
          />
        )} 

        {step === "review" && mediaType === "image" && (
          <ReviewStep
            previewUrl={previewUrl}
            regions={regions}
            selectedCount={selectedCount}
            onToggle={toggle}
            onAddBox={addBox}
            style={style}
            onStyleChange={setStyle}
            busy={busy}
            error={error}
            onApply={apply}
            onReset={reset}
            redactedUrl={redactedPreviewUrl}
          />
        )}

        {step === "done" && (
          <ResultStep
            mediaType={mediaType}
            outputUrl={outputUrl}
            downloadUrl={`${API}/jobs/${jobId}/download`}
            style={style}
            summary={summary}
            onReset={reset}
          />
        )}
      </main>
    </div>
  );
}