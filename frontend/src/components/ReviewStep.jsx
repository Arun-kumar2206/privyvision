import { useRef, useState } from "react";
import { MIN_SIZE, REGION_LABELS, STYLE_OPTIONS } from "../constants";

export default function ReviewStep({
  previewUrl,
  redactedUrl,
  regions,
  selectedCount,
  onToggle,
  onAddBox,
  style,
  onStyleChange,
  busy,
  error,
  onApply,
  onReset,
}) {
  const overlayRef = useRef(null);
  const [imgSize, setImgSize] = useState(null);
  const [drag, setDrag] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);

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
    // Only start a drag on empty overlay, not on an existing box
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
    if (box.width >= MIN_SIZE && box.height >= MIN_SIZE) onAddBox(box);
    setDrag(null);
  }

  const count = selectedCount;
  const styleLabel = STYLE_OPTIONS.find((o) => o.value === style)?.label ?? style;

  return (
    <section className="split">
      <div className="split-main">
        <p className="micro">Step 02 · Review</p>
        <h1 className="display">Check what was found</h1>

        <div className="compare">
          <figure>
            <figcaption className="muted">Detected regions</figcaption>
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
                    <button
                      key={r.id}
                      type="button"
                      className={`box ${r.selected ? "on" : "off"} ${
                        hoveredId === r.id ? "hover" : ""
                      }`}
                      style={{
                        left: `${(r.box.x / imgSize.w) * 100}%`,
                        top: `${(r.box.y / imgSize.h) * 100}%`,
                        width: `${(r.box.width / imgSize.w) * 100}%`,
                        height: `${(r.box.height / imgSize.h) * 100}%`,
                      }}
                      onClick={() => onToggle(r.id)}
                      onMouseEnter={() => setHoveredId(r.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      aria-pressed={r.selected}
                      aria-label={`${REGION_LABELS[r.category] ?? r.category} region`}
                    >
                      <span className="box-tag">
                        {REGION_LABELS[r.category] ?? r.category}
                        {r.confidence != null && ` ${Math.round(r.confidence * 100)}%`}
                      </span>
                    </button>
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
          </figure>

          <figure>
            <figcaption className="muted">Redacted ({styleLabel})</figcaption>
            <div className="stage">
              {redactedUrl ? (
                <img src={redactedUrl} alt="Redacted preview" />
              ) : (
                <p className="muted" style={{ padding: "2rem", lineHeight: 1.5 }}>
                  Preparing preview…
                </p>
              )}
            </div>
          </figure>
        </div>

        <p className="hint">
          Click a region to include or skip it. Drag on empty space to add a box.
        </p>
      </div>

      <aside className="split-side">
        <div>
          <div className="ledger-head">
            <span className="micro">Regions</span>
            <span className="mono tnum muted">
              {count} of {regions.length} selected
            </span>
          </div>

          <ul className="ledger">
            {regions.map((r, i) => (
              <li key={r.id}>
                <button
                  type="button"
                  className={`ledger-row ${r.selected ? "on" : ""}`}
                  onClick={() => onToggle(r.id)}
                  onMouseEnter={() => setHoveredId(r.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onFocus={() => setHoveredId(r.id)}
                  onBlur={() => setHoveredId(null)}
                >
                  <span className="mono tnum muted">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span>{REGION_LABELS[r.category] ?? r.category}</span>
                  <span className="mono tnum muted">
                    {r.confidence != null ? `${Math.round(r.confidence * 100)}%` : "—"}
                  </span>
                  <span className="state">{r.selected ? "Redact" : "Skip"}</span>
                </button>
              </li>
            ))}
          </ul>

          {regions.length === 0 && (
            <p className="muted">Nothing detected. Drag on the image to add a box.</p>
          )}
        </div>

        <div className="action-bar">
          <div className="seg">
            {STYLE_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                aria-pressed={style === o.value}
                onClick={() => onStyleChange(o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>

          <button
            className="primary wide"
            disabled={count === 0 || busy}
            onClick={onApply}
          >
            <span>{busy ? "Preparing download…" : "Continue to download"}</span>
            <kbd>⌘↵</kbd>
          </button>

          <button className="btn wide" onClick={onReset}>
            Start over
          </button>
          {error && <p className="error">{error}</p>}
        </div>
      </aside>
    </section>
  );
}