import { useEffect, useRef, useState } from "react";
import { STYLE_OPTIONS } from "./constants";

const SPEEDS = [0.25, 0.5, 1, 1.5, 2];
const SYNC_TOLERANCE = 0.15; // seconds of drift allowed before the redacted video is corrected

function formatTime(s) {
  if (!Number.isFinite(s)) return "0:00.0";
  const m = Math.floor(s / 60);
  const sec = (s % 60).toFixed(1).padStart(4, "0");
  return `${m}:${sec}`;
}

export default function VideoReview({
  sourceUrl,
  outputUrl,
  redactStyle,
  onRedactStyleChange,
  rendering,
  error,
  onContinue,
  onReset,
}) {
  const origRef = useRef(null);
  const redRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);

  // Run an action on both videos
  function both(fn) {
    [origRef.current, redRef.current].forEach((v) => v && fn(v));
  }

  // Pause while a new style is being rendered
  useEffect(() => {
    if (rendering) both((v) => v.pause());
  }, [rendering]);

  function togglePlay() {
    const orig = origRef.current;
    if (!orig) return;
    if (orig.paused) {
      both((v) => v.play().catch(() => {}));
    } else {
      both((v) => v.pause());
    }
  }

  function seek(t) {
    both((v) => {
      v.currentTime = t;
    });
    setTime(t);
  }

  function skip(delta) {
    const orig = origRef.current;
    if (!orig) return;
    seek(Math.min(Math.max(0, orig.currentTime + delta), duration));
  }

  function changeSpeed(s) {
    setSpeed(s);
    both((v) => {
      v.playbackRate = s;
    });
  }

  function onTimeUpdate() {
    const orig = origRef.current;
    const red = redRef.current;
    if (!orig) return;
    setTime(orig.currentTime);
    // The original drives the clock. Correct the redacted video if the two drift apart.
    if (red && Math.abs(red.currentTime - orig.currentTime) > SYNC_TOLERANCE) {
      red.currentTime = orig.currentTime;
    }
  }

  // After a re-render, put the redacted video back at the same position
  function onRedactedLoaded() {
    const orig = origRef.current;
    const red = redRef.current;
    if (orig && red) red.currentTime = orig.currentTime;
  }

  // Keyboard shortcuts. Ignored while a button, select, or slider has focus.
  useEffect(() => {
    function onKey(e) {
      if (["BUTTON", "SELECT", "INPUT"].includes(e.target.tagName)) return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        skip(e.shiftKey ? 1 / 30 : 5);
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        skip(e.shiftKey ? -1 / 30 : -5);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <main className="app wide">
      <h1>Review video</h1>

      <div className="compare">
        <figure>
          <figcaption className="muted">Original</figcaption>
          <video
            ref={origRef}
            src={sourceUrl}
            muted
            preload="auto"
            onLoadedMetadata={(e) => setDuration(e.target.duration)}
            onTimeUpdate={onTimeUpdate}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
          />
        </figure>
        <figure>
          <figcaption className="muted">Redacted ({redactStyle})</figcaption>
          <video
            ref={redRef}
            src={outputUrl}
            muted
            preload="auto"
            onLoadedData={onRedactedLoaded}
          />
        </figure>
      </div>

      <div className="player-bar">
        <button onClick={togglePlay} disabled={rendering}>
          {playing ? "Pause" : "Play"}
        </button>
        <button onClick={() => skip(-5)} disabled={rendering}>−5s</button>
        <button onClick={() => skip(5)} disabled={rendering}>+5s</button>
        <input
          type="range"
          min="0"
          max={duration || 0}
          step="0.01"
          value={time}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Seek"
        />
        <span className="mono tnum muted">
          {formatTime(time)} / {formatTime(duration)}
        </span>
        <select value={speed} onChange={(e) => changeSpeed(Number(e.target.value))}>
          {SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
      </div>

      <div className="controls" style={{ alignItems: "center" }}>
        <div className="seg" style={{ minWidth: 320 }}>
          {STYLE_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              aria-pressed={redactStyle === o.value}
              disabled={rendering}
              onClick={() => onRedactStyleChange(o.value)}
            >
              {o.label}
            </button>
          ))}
        </div>
        {rendering && <span className="muted">Rendering…</span>}
      </div>

      <p className="muted">
        Space: play or pause · ←/→: 5 seconds · Shift+←/→: about one frame
      </p>
      {error && <p className="error">{error}</p>}

      <div className="controls">
        <button className="btn primary" onClick={onContinue} disabled={rendering}>
          Continue to download
        </button>
        <button className="btn" onClick={onReset}>
          Start over
        </button>
      </div>
    </main>
  );
}