import { useState } from "react";

const API = "http://localhost:8000";

export default function App() {
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState("")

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
    setStatus(`Found ${result.detections.length} face(s)`);
    console.log(result.detections)
  }

  return (
    <main style={{ maxWidth: 400, margin: "4rem auto", fontFamily: "system-ui" }}>
      <h1>PrivyVision</h1>
      <input 
        type="file" 
        accept="image/jpeg,image/png"
        onChange={(e) => setFile(e.target.files[0])}
      />
      <button disabled={!file} onClick={upload}>Upload</button>
      <p>{status}</p>
    </main>
  )
}

