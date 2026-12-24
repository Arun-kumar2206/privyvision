const STEPS = [
  { id: "upload", label: "Upload" },
  { id: "review", label: "Review" },
  { id: "done", label: "Result" },
];

export default function Masthead({ step }) {
  const current = STEPS.findIndex((s) => s.id === step);

  return (
    <header className="masthead">
      <div className="wordmark">PrivyVision</div>
      <ol className="steps" aria-label="Progress">
        {STEPS.map((s, i) => {
          const state = i === current ? "current" : i < current ? "done" : "todo";
          return (
            <li
              key={s.id}
              className={`step ${state}`}
              aria-current={i === current ? "step" : undefined}
            >
              <span className="step-dot">{state === "done" ? "✓" : i + 1}</span>
              <span className="step-label">{s.label}</span>
              {i < STEPS.length - 1 && <span className="step-line" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </header>
  );
}