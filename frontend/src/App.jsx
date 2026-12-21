import { useEffect, useRef, useState } from "react";
import "./App.css";
import { API } from "./constants";
import Masthead from "./components/Masthead";
import UploadStep from "./components/UploadStep";
import ReviewStep from "./components/ReviewStep";
import ResultStep from "./components/ResultStep";
import VideoReview from "./VideoReview";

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

    // Poll until the background job finishes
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
    setSourceUrl(`${API}/jobs/${id}/source`);
    setOutputUrl(`${API}/jobs/${id}/output?t=${Date.now()}`);
    setStep("review");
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
            onFileChange={setFile}
            categories={categories}
            onToggleCategory={toggleCategory}
            style={style}
            onStyleChange={setStyle}
            videoMode={videoMode}
            onVideoModeChange={setVideoMode}
            busy={busy}
            progress={progress}
            error={error}
            onSubmit={upload}
          />
        )}

        {step === "review" && mediaType === "video" && (
          <VideoReview
            sourceUrl={sourceUrl}
            outputUrl={outputUrl}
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
          />
        )}

        {step === "done" && (
          <ResultStep
            mediaType={mediaType}
            outputUrl={outputUrl}
            downloadUrl={`${API}/jobs/${jobId}/download`}
            reportUrl={`${API}/jobs/${jobId}/report`}
            style={style}
            summary={summary}
            onReset={reset}
          />
        )}
      </main>
    </div>
  );
}