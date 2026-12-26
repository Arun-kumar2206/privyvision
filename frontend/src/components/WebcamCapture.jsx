import { useEffect, useRef, useState } from "react";

const MAX_RECORD_SECONDS = 30;

function pickMimeType() {
  const options = ["video/mp4", "video/webm;codecs=vp9", "video/webm"];
  return options.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

export default function WebcamCapture({ onCapture, onClose }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const [error, setError] = useState("");
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);

  // Open the camera when the screen appears, and release it when it closes
  useEffect(() => {
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      })
      .catch(() =>
        setError("Camera access was blocked. Allow it in your browser settings and try again.")
      );

    return () => {
      cancelled = true;
      clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Stop automatically at the length limit so the file passes the server check
  useEffect(() => {
    if (recording && seconds >= MAX_RECORD_SECONDS) stopRecording();
  }, [seconds, recording]);

  function takePhoto() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext("2d").drawImage(v, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return setError("Could not capture the photo");
        onCapture(new File([blob], `webcam-${Date.now()}.jpg`, { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.92
    );
  }

  function startRecording() {
    const stream = streamRef.current;
    const mimeType = pickMimeType();
    if (!stream) return;
    if (!mimeType) {
      setError("This browser cannot record video. Try Chrome or Safari.");
      return;
    }

    chunksRef.current = [];
    const recorder = new MediaRecorder(stream, { mimeType });
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType });
      const ext = recorder.mimeType.includes("mp4") ? "mp4" : "webm";
      onCapture(new File([blob], `webcam-${Date.now()}.${ext}`, { type: blob.type }));
    };

    recorder.start();
    recorderRef.current = recorder;
    setSeconds(0);
    setRecording(true);
    timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
  }

  function stopRecording() {
    clearInterval(timerRef.current);
    const r = recorderRef.current;
    if (r && r.state !== "inactive") r.stop();
    setRecording(false);
  }

  // Stops recording and discards the take. Nothing is uploaded.
  function cancel() {
    clearInterval(timerRef.current);
    const r = recorderRef.current;
    if (r && r.state !== "inactive") {
      r.onstop = null; // prevents the onCapture call that would upload the take
      r.stop();
    }
    onClose();
  }

  return (
    <div className="webcam-overlay" role="dialog" aria-label="Webcam">
      <div className="webcam-panel">
        <video ref={videoRef} autoPlay playsInline muted />

        {error && <p className="error">{error}</p>}

        <div className="webcam-controls">
          {!recording ? (
            <>
              <button className="btn primary" onClick={takePhoto} disabled={!!error}>
                Take photo
              </button>
              <button className="btn" onClick={startRecording} disabled={!!error}>
                Record video
              </button>
            </>
          ) : (
            <button className="btn primary" onClick={stopRecording}>
              Stop ({seconds}s / {MAX_RECORD_SECONDS}s)
            </button>
          )}
          <button className="btn" onClick={cancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}