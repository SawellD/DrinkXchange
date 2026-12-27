import { useText } from "../lib/i18n";
import { Check } from "lucide-react";

export const hints = {
  curve: "Je höher die Kurve rechts endet, desto näher der Preissturz.",
  trend:
    "Mehr Lichter bedeuten bessere Chancen. ↗ näher dran · ↘ weiter weg · → unverändert.",
  bar: "Je voller der Balken, desto näher der Preissturz.",
  led: "Je mehr Segmente leuchten, desto näher der Preissturz.",
  dial: "Je weiter rechts der Zeiger, desto näher der Preissturz.",
};
const labels = {
  bar: "Balken",
  led: "LED-Segmente",
  dial: "Tacho",
  curve: "Kurskurve",
  trend: "LED + Trend",
};
const steps = Array.from({ length: 12 }, (_, i) => i);
function rank(level) {
  if (level === 100) return "Favorit";
  if (level >= 75) return "Sehr nah";
  if (level >= 50) return "Im Rennen";
  if (level > 0) return "Weit weg";
  return "Offen";
}

export function CrashIndicator({
  mode,
  level,
  trace = [15, 35, 25, 48, 42, 61, 55, 80],
}) {
  const lit = Math.ceil((level * 12) / 100);
  const tr = useText();
  const description = tr(rank(level));
  if (mode === "curve")
    return (
      <div className="spark">
        <svg
          viewBox="0 0 160 40"
          preserveAspectRatio="none"
          aria-label={description}
        >
          <path
            d={trace
              .map(
                (n, i) =>
                  (i ? "L" : "M") +
                  ((i * 157) / (trace.length - 1) + 1) +
                  " " +
                  (37 - n * 0.34),
              )
              .join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  if (mode === "trend") {
    const delta = level - trace[Math.max(0, trace.length - 4)];
    return (
      <div className="trend">
        <CrashIndicator mode="led" level={level} />
        <b>{delta > 0 ? "↗" : delta < 0 ? "↘" : "→"}</b>
      </div>
    );
  }
  if (mode === "dial")
    return (
      <div className="crash-dial">
        <svg viewBox="0 0 106 60" aria-hidden="true">
          {steps.map((i) => (
            <path
              key={i}
              d="M 9 52 A 44 44 0 0 1 97 52"
              pathLength="120"
              strokeDasharray="8.5 120"
              strokeDashoffset={-10 * i}
              strokeWidth="12"
              fill="none"
              stroke={
                i < lit
                  ? "var(--lamp" + Math.floor(i / 3) + ")"
                  : "var(--unlit)"
              }
            />
          ))}
          <g
            style={{ transform: "rotate(" + (level * 1.8 - 90) + "deg)" }}
            className="needle"
          >
            <path fill="currentColor" d="M53 15 L58 52 H48Z" />
            <circle cx="53" cy="52" r="6" fill="currentColor" />
            <circle cx="53" cy="52" r="2.5" fill="var(--panel)" />
          </g>
        </svg>
        <span>{description}</span>
      </div>
    );
  if (mode === "led")
    return (
      <div role="img" aria-label={description} className="led-meter">
        {steps.map((i) => (
          <i
            key={i}
            style={{
              height: 42 + i * 5 + "%",
              backgroundColor:
                i < lit
                  ? "var(--lamp" + Math.floor(i / 3) + ")"
                  : "var(--unlit)",
            }}
          />
        ))}
      </div>
    );
  return (
    <div className="track" role="img" aria-label={description}>
      <div style={{ width: level + "%" }} />
    </div>
  );
}
export function IndicatorControls({ m, busy, action }) {
  const tr = useText();

  return (
    <section className="panel">
      <h2>{tr("Crash-Indikator")}</h2>
      <div className="indicator-options">
        {Object.entries(labels).map(([mode, name]) => (
          <button
            type="button"
            key={mode}
            aria-label={tr(name)}
            aria-pressed={m.indicator === mode}
            disabled={busy}
            onClick={() =>
              m.indicator !== mode && action("indicator", { indicator: mode })
            }
          >
            <span>
              {tr(name)}
              {m.indicator === mode && <Check />}
            </span>
            <div className="indicator-preview">
              <CrashIndicator mode={mode} level={80} />
            </div>
          </button>
        ))}
      </div>
      <p>
        {tr(hints[m.indicator])}{" "}
        {tr("Die Auswahl gilt sofort für alle Live-Anzeigen.")}
      </p>
    </section>
  );
}
