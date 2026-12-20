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
      <ol className="crumbs" aria-label="Progress">
        {STEPS.map((s, i) => {
          const state = i === current ? "current" : i < current ? "done" : "";
          return (
            <li
              key={s.id}
              className={`crumb ${state}`}
              aria-current={i === current ? "step" : undefined}
            >
              <span className="crumb-num">0{i + 1}</span>
              {s.label}
            </li>
          );
        })}
      </ol>
    </header>
  );
}