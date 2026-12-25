import { STYLE_LABELS } from "../constants";

export default function ResultStep({
  mediaType,
  outputUrl,
  downloadUrl,
  style,
  summary,
  onReset,
}) {
  const isVideo = mediaType === "video";

  return (
    <section className="split">
      <div className="split-main">
        <p className="micro">Step 03 · Result</p>
        <h1 className="display">{isVideo ? "Redacted clip" : "Redacted photo"}</h1>

        <div className="frame">
          {isVideo ? (
            <video src={outputUrl} controls />
          ) : (
            <img src={outputUrl} alt="Redacted result" />
          )}
        </div>
      </div>

      <aside className="split-side">
        <dl className="facts">
          <div>
            <dt>Style</dt>
            <dd>{STYLE_LABELS[style]}</dd>
          </div>
          {summary && isVideo && (
            <>
              <div>
                <dt>Frames</dt>
                <dd className="tnum">{summary.frames}</dd>
              </div>
              <div>
                <dt>Detection</dt>
                <dd>{summary.speed}</dd>
              </div>
            </>
          )}

          {summary && !isVideo && (
            <>
              <div>
                <dt>Regions found</dt>
                <dd className="tnum">{summary.found}</dd>
              </div>
              <div>
                <dt>Regions redacted</dt>
                <dd className="tnum">{summary.redacted}</dd>
              </div>
            </>
          )}

          <div>
            <dt>Metadata</dt>
            <dd>Removed</dd>
          </div>
          {isVideo && (
            <div>
              <dt>Audio</dt>
              <dd>Removed</dd>
            </div>
          )}
        </dl>

        <div className="action-stack">
          <a className="btn primary wide" href={downloadUrl}>
            Download
          </a>
          <button className="btn wide" onClick={onReset}>
            Start over
          </button>
        </div>

        <p className="field-note">
          Files are deleted 5 minutes after you download them. If you don't
          download, they're deleted 10 minutes after upload.
        </p>
      </aside>
    </section>
  );
}