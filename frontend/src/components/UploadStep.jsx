import { CATEGORY_LABELS, VIDEO_MODES, STYLE_OPTIONS } from "../constants";

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function UploadStep({
  file,
  onFileChange,
  categories,
  onToggleCategory,
  videoMode,
  onVideoModeChange,
  busy,
  progress,
  error,
  onSubmit,
  onRemove,
  onOpenWebcam,
}) {
  const isVideo = file?.type.startsWith("video");
  const activeMode = VIDEO_MODES.find((m) => m.value === videoMode);

  // Webcam needs a secure origin, so it works on localhost but not over a plain IP address
  const canUseWebcam =
    typeof window !== "undefined" &&
    window.isSecureContext &&
    !!navigator.mediaDevices?.getUserMedia;

  return (
    <section className="split">
      <div className="split-main">
        <p className="micro">Step 01 · Upload</p>
        <h1 className="display">Upload a photo or a short clip</h1>

        <label className={`dropzone ${file ? "has-file" : ""}`}>
          <input
            type="file"
            className="visually-hidden"
            accept="image/jpeg,image/png,video/mp4,video/quicktime"
            onChange={(e) => onFileChange(e.target.files[0] ?? null)}
          />
          {file ? (
            <>
              <span className="dz-name">{file.name}</span>
              <span className="mono tnum muted">
                {formatSize(file.size)} · {isVideo ? "Video" : "Image"}
              </span>
              <span className="dz-hint">Choose a different file</span>
            </>
          ) : (
            <>
              <span className="dz-title">Choose a file</span>
              <span className="muted">
                JPEG or PNG up to 10 MB. MP4 or MOV up to 100 MB and 30 seconds.
              </span>
            </>
          )}
        </label>

        {file && (
          <button type="button" className="remove-file" onClick={onRemove}>
            Remove this file
          </button>
        )}

        {canUseWebcam ? (
          <div className="controls">
            <button type="button" className="btn camera-btn" onClick={onOpenWebcam}>
              Use webcam
            </button>
          </div>
        ) : (
          <>
            <input
              id="camera-photo"
              type="file"
              accept="image/*"
              capture
              className="visually-hidden"
              onChange={(e) => onFileChange(e.target.files[0] ?? null)}
            />
            <input
              id="camera-video"
              type="file"
              accept="video/*"
              capture
              className="visually-hidden"
              onChange={(e) => onFileChange(e.target.files[0] ?? null)}
            />
            <div className="controls">
              <label htmlFor="camera-photo" className="btn camera-btn">
                Take photo
              </label>
              <label htmlFor="camera-video" className="btn camera-btn">
                Record video
              </label>
            </div>
          </>
        )}

        {busy && isVideo && (
          <div className="status" aria-live="polite">
            <div className="bar">
              <div className="bar-fill" style={{ width: `${progress * 100}%` }} />
            </div>
            <p className="mono tnum muted">
              {progress >= 1
                ? "Encoding video"
                : `Processing ${Math.round(progress * 100)}%`}
            </p>
          </div>
        )}
        {busy && !isVideo && (
          <div className="status" aria-live="polite">
            <div className="bar indeterminate">
              <div className="bar-fill" />
            </div>
            <p className="mono muted">Detecting regions</p>
          </div>
        )}
        {error && <p className="error">{error}</p>}
      </div>

      <aside className="split-side">
        <fieldset>
          <legend className="micro">Detect</legend>
          {Object.keys(CATEGORY_LABELS).map((c) => (
            <label key={c} className="row-check">
              <input
                type="checkbox"
                checked={categories[c]}
                onChange={(e) => onToggleCategory(c, e.target.checked)}
              />
              <span>{CATEGORY_LABELS[c]}</span>
            </label>
          ))}
        </fieldset>

        {isVideo && (
          <fieldset>
            <legend className="micro">Video</legend>
            <div className="seg">
              {VIDEO_MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  aria-pressed={videoMode === m.value}
                  onClick={() => onVideoModeChange(m.value)}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="field-note">{activeMode.note}</p>
          </fieldset>
        )}

        <button
          className="primary wide"
          disabled={!file || busy}
          onClick={onSubmit}
        >
          {busy ? "Processing…" : "Upload and process"}
        </button>
      </aside>
    </section>
  );
}