import { useText, translate } from "../lib/i18n";
import { useState } from "react";
import { CalendarClock, Check, Play } from "lucide-react";

const localInput = (timestamp) => {
  const d = new Date(timestamp);
  return new Date(timestamp - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
export const startLabel = (at, language) =>
  new Date(at).toLocaleString(translate(language, "de-DE"), {
    dateStyle: "short",
    timeStyle: "short",
  }) + (language === "en" ? "" : " Uhr");

export function ThemeControls({ m, busy, action }) {
  const tr = useText();

  return (
    <section className="panel">
      <h2>{tr("Farb-Layout")}</h2>
      <div className="themes">
        {[
          ["standard", "Standard"],
          ["brome", "JG Brome"],
          ["street", "Wall Street"],
          ["neon", "Neon Night"],
          ["gold", "Black & Gold"],
          ["ice", "Ice Blue"],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={m.theme === key}
            disabled={busy}
            onClick={() => m.theme !== key && action("theme", { theme: key })}
          >
            <span className={"swatch " + key + "-sample"} />
            {label}
            {m.theme === key && <Check />}
          </button>
        ))}
      </div>
      <p>
        {tr(
          "Gilt sofort für die Live-Börse, den Verkauf und die Einstellungen auf allen Geräten.",
        )}
      </p>
    </section>
  );
}

import { cycles } from "../lib/cycles.cjs";
const hour = 3600000;
const readTime = (value) => {
  const t = new Date(value).getTime();
  return Number.isFinite(t) && localInput(t) === value ? t : NaN;
};
function CycleSummary({ m, start, close }) {
  const tr = useText();

  if (!Number.isFinite(start) || !Number.isFinite(close) || close <= start)
    return null;
  const { count, first, last } = cycles(start, close, m.interval, m.duration);
  return (
    <div className="planned" aria-live="polite">
      <div>
        {tr("Runde ·")} {m.interval} {tr("Min.")}
        <b>
          {tr("Angebot ·")} {m.duration} {tr("Min.")}
        </b>
      </div>
      {count ? (
        <>
          <div>
            {tr("Erste Auswertung")}
            <b>{startLabel(first, m.language)}</b>
          </div>
          <div>
            {tr("Letzte Auswertung")}
            <b>{startLabel(last, m.language)}</b>
          </div>
          <div>
            {tr("Auswertungen")}
            <b>{count}</b>
          </div>
        </>
      ) : (
        <span>
          {tr("Für ein vollständiges Angebot sind mindestens")}{" "}
          {m.interval + m.duration} {tr("Minuten nötig.")}
        </span>
      )}
    </div>
  );
}
export function EventControls({ m, busy, action }) {
  const tr = useText();

  const [later, setLater] = useState(true);
  const [title, setTitle] = useState(m.plan?.title || m.title);
  const [base] = useState(
    () => m.plan?.at || Math.ceil((m.serverTime + 60000) / hour) * hour,
  );
  const [doors, setDoors] = useState(() =>
    localInput(m.plan?.hours?.doors || base - 0.5 * hour),
  );
  const [when, setWhen] = useState(() => localInput(base));
  const [until, setUntil] = useState(() =>
    localInput(m.plan?.hours?.close || m.plan?.hours?.end || base + 6 * hour),
  );
  const at = later ? readTime(when) : m.serverTime,
    close = readTime(until),
    entry = readTime(doors);
  const issue = !m.drinks.length
    ? tr("Bitte zuerst unter Getränke & Preise ein aktives Getränk speichern.")
    : later && (!Number.isFinite(at) || at <= m.serverTime)
      ? tr("Der Börsenstart muss in der Zukunft liegen.")
      : later && (!Number.isFinite(entry) || entry >= at)
        ? tr("Der Einlass muss vor dem Börsenstart liegen.")
        : (later || until) && (!Number.isFinite(close) || close <= at)
          ? tr(
              "Das Börsenende muss nach dem Start liegen. Nach Mitternacht bitte den Folgetag wählen.",
            )
          : "";
  function submit(e) {
    e.preventDefault();
    if (issue || !title.trim()) return;
    const hours = until ? { close } : {};
    if (later) {
      hours.doors = entry;
      if (
        confirm(
          tr(
            "„{name}“ am {time} starten? Beim Start wird der bisherige Stand archiviert.",
            { name: title.trim(), time: startLabel(at, m.language) },
          ),
        )
      )
        action("schedule", { at, title, hours });
    } else if (
      confirm(
        tr(
          "„{name}“ jetzt mit null Verkäufen starten? Der bisherige Stand wird archiviert. Eine vorhandene Planung entfällt.",
          { name: title.trim() },
        ),
      )
    )
      action("reset", { title, demo: false, hours });
  }
  return (
    <>
      <section className="panel planner">
        <h2>
          <CalendarClock /> {tr("Veranstaltung planen")}
        </h2>
        {m.plan && (
          <div className="planned">
            <div>
              {tr("Geplanter Start")}
              <b>
                {m.plan.title} · {startLabel(m.plan.at, m.language)}
              </b>
            </div>
            <button
              disabled={busy}
              onClick={() =>
                confirm(tr("Geplanten Start absagen?")) &&
                action("cancelSchedule")
              }
            >
              {tr("Planung aufheben")}
            </button>
          </div>
        )}
        <form onSubmit={submit}>
          <div className="actions">
            {[tr("Zeit planen"), tr("Sofortstart")].map((label, i) => (
              <button
                type="button"
                key={label}
                aria-pressed={later === (i === 0)}
                className={later === (i === 0) ? "selected" : ""}
                onClick={() => setLater(i === 0)}
              >
                {label}
              </button>
            ))}
          </div>
          <label>
            {tr("Veranstaltungsname")}
            <input
              required
              maxLength={32}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <div className="plan-fields">
            {later && (
              <>
                <label>
                  {tr("Einlass ab")}
                  <input
                    required
                    type="datetime-local"
                    value={doors}
                    onChange={(e) => setDoors(e.target.value)}
                  />
                </label>
                <label>
                  {tr("Börsenstart")}
                  <input
                    required
                    type="datetime-local"
                    value={when}
                    onChange={(e) => setWhen(e.target.value)}
                  />
                </label>
              </>
            )}
            <label>
              {tr("Börsenende")}
              {!later && " (optional)"}
              <input
                required={later}
                type="datetime-local"
                value={until}
                onChange={(e) => setUntil(e.target.value)}
              />
            </label>
          </div>
          <p>
            {later &&
              tr("Ab Einlass sehen Gäste den Countdown zum Börsenstart.") + " "}
            {tr("Nach Börsenende gelten die Normalpreise.")}
          </p>
          {issue ? (
            <p role="alert">{issue}</p>
          ) : (
            <CycleSummary m={m} start={at} close={close} />
          )}
          <button
            className="primary"
            disabled={busy || !!issue || !title.trim()}
          >
            {later ? <CalendarClock /> : <Play />}
            {later
              ? m.plan
                ? tr("Planung aktualisieren")
                : tr("Start planen")
              : tr("Jetzt starten")}
          </button>
        </form>
      </section>
      {!m.setup && !m.ended && !m.demo && (
        <section className="panel">
          <details>
            <summary>
              {tr("Laufende Börse ·")}{" "}
              {m.hours.close
                ? tr("Ende") + " " + startLabel(m.hours.close, m.language)
                : tr("Ende festlegen")}
            </summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const close = readTime(e.currentTarget.elements.close.value);
                if (
                  !Number.isFinite(close) ||
                  close > m.serverTime ||
                  confirm(
                    tr(
                      "Die Börse jetzt schließen und zu Normalpreisen wechseln?",
                    ),
                  )
                )
                  action("hours", { hours: close ? { close } : {} });
              }}
            >
              <label>
                {tr("Börsenende")}
                <input
                  key={m.hours.close}
                  type="datetime-local"
                  name="close"
                  defaultValue={m.hours.close ? localInput(m.hours.close) : ""}
                />
              </label>
              <button disabled={busy}>{tr("Ende speichern")}</button>
            </form>
          </details>
        </section>
      )}
    </>
  );
}
