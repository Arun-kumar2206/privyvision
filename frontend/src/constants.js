// Uses the same host the page was loaded from, so the app works on
// localhost on the laptop and on the laptop's IP address from the phone.
export const API = `http://${window.location.hostname}:8000`;
export const MIN_SIZE = 8; // ignore accidental drags smaller than 8 px

export const CATEGORY_LABELS = { face: "Faces", plate: "Number plates" };
export const REGION_LABELS = { face: "Face", plate: "Plate", manual: "Manual" };

export const STYLE_OPTIONS = [
  { value: "blur", label: "Blur" },
  { value: "pixelate", label: "Pixelate" },
  { value: "solid", label: "Solid" },
];
export const STYLE_LABELS = Object.fromEntries(
  STYLE_OPTIONS.map((o) => [o.value, o.label])
);

export const VIDEO_MODES = [
  { value: "fast", label: "Fast", note: "Detects every 10th frame and tracks boxes in between." },
  { value: "quality", label: "Best quality", note: "Detects on every frame. Slower." },
];