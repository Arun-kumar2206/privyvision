// In development, the API runs on port 8000 of the same machine.
// In the hosted build, the API is served from the same address as the page.
export const API = import.meta.env.DEV
  ? `http://${window.location.hostname}:8000`
  : "";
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