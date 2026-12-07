import { useState } from "react";

const API = "http://localhost:8000";

export default function App() {
  const [file, setFile] = useState(null);
  const [job, setJob] = useState(null);
  const [style, setStyle] = useState("blur")
  const [resultUrl, setResultUrl] = useState("");
  const [status, setStatus] = useState("");

  async function upload() {
    const form = new FormData();
    form.append("file", file);

    const res = await fetch(`${API}/jobs`,
      {
        method: "POST",
        body: form
      }
    );
    const data = await res.json();
    if (!res.ok){
      setStatus(data.detail);
      return;
    }

    const detect = await fetch(`${API}/jobs/${data.job_id}/detect`, {
      method: "POST"
    });
    const result = await detect.json();
    setJob({
      job_id: data.job_id,
      detections: result.detections
    });
    setResultUrl("");
    setStatus(`Found ${result.detections.length} face(s)`);
    console.log(result.detections)
  }

  async function applyAll() {
    const res = await fetch(`${API}/jobs/${job.job_id}/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ style, regions: job.detections }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus(data.detail);
      return;
    }
    // The timestamp forces the browser to reload the image after each apply
    setResultUrl(`${API}/jobs/${job.job_id}/output?t=${Date.now()}`);
    setStatus(`Redacted ${data.redacted_regions} region(s)`);
  }

  return (
    <main style={{ maxWidth: 520, margin: "4rem auto", fontFamily: "system-ui" }}>
      <h1>PrivyVision</h1>

      <input
        type="file"
        accept="image/jpeg,image/png"
        onChange={(e) => setFile(e.target.files[0])}
      />
      <button disabled={!file} onClick={upload}>Upload</button>

      {job && (
        <div style={{ marginTop: 16 }}>
          <select value={style} onChange={(e) => setStyle(e.target.value)}>
            <option value="blur">Blur</option>
            <option value="pixelate">Pixelate</option>
            <option value="solid">Solid box</option>
          </select>
          <button onClick={applyAll} disabled={job.detections.length === 0}>
            Redact faces
          </button>
        </div>
      )}

      <p>{status}</p>

      {resultUrl && <img src={resultUrl} alt="Redacted result" style={{ maxWidth: "100%" }} />}
    </main>
  );
}