import { useText } from "../lib/i18n";
import { useState, useEffect } from "react";
import { hints } from "./CrashIndicator";
import { Zap, Check, ArrowRight } from "lucide-react";
export function Logo({ m, side }) {
  const tr = useText();

  return m.logo && m.display.position === side ? (
    <img
      className="club"
      alt={tr("Vereinslogo")}
      style={{ height: m.display.logosize }}
      src={"/api/market?logo=" + m.logo}
    />
  ) : null;
}
export function Marquee({ m }) {
  const tr = useText();

  const guide =
    m.display.explain && (m.waiting || (!m.ended && !m.noMore))
      ? [
          tr("So funktioniert die Getränkebörse"),
          tr("Alle") +
            " " +
            m.interval +
            " " +
            tr(
              "Minuten prüfen wir, welches Getränk in dieser Runde am seltensten bestellt wurde.",
            ),
          tr("Dieses Getränk wird beim Crash für") +
            " " +
            m.duration +
            (m.duration === 1 ? " " + tr("Minute") : " " + tr("Minuten")) +
            " " +
            tr("günstiger."),
          m.secret && !m.waiting
            ? tr("Kurz vor dem Crash bleibt die Rangliste geheim.")
            : tr(hints[m.indicator]),
          tr("Jede Bestellung kann die Reihenfolge ändern."),
        ]
      : [];
  const text = [...guide, ...m.display.ticker.trim().split("\n")]
    .filter(Boolean)
    .join("     ◆     ");
  if (!text) return null;
  return (
    <div className="news">
      <div
        style={{ animationDuration: Math.max(14, text.length * 0.105) + "s" }}
      >
        <span>{text}</span>
        <span aria-hidden="true">{text}</span>
      </div>
    </div>
  );
}
export function Lobby({ m }) {
  const tr = useText();

  const [now, N] = useState(m.serverTime);
  useEffect(() => {
    const base = Date.now();
    N(m.serverTime);
    const id = setInterval(() => N(m.serverTime + Date.now() - base), 250);
    return () => clearInterval(id);
  }, [m.serverTime]);
  const seconds = Math.max(0, Math.ceil(((m.plan?.at || 0) - now) / 1000));
  const remaining = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  return (
    <main className="lobby">
      <div>
        <Zap fill="currentColor" />
        {m.waiting ? (
          <>
            <p>{tr(m.display.welcome)}</p>
            <h1>{m.plan.title}</h1>
            <p>{tr("Es geht los in")}</p>
            <strong>{remaining}</strong>
            <p>
              {tr("Alle")} {m.interval} {tr("Minuten ein Angebot für")}{" "}
              {m.duration} {tr("Minuten")}
            </p>
          </>
        ) : (
          <h1 className="farewell">{tr(m.display.bye)}</h1>
        )}
      </div>
      {m.waiting && <Marquee m={m} />}
    </main>
  );
}
export function Stage({ m, time, d, money }) {
  if (m.paused || m.ended) return null;
  const left = Math.ceil((m.next - time) / 1000);
  const elapsed = (time - m.deal?.since) / 1000;
  const duration = m.display.seconds;
  if (m.display.show && d && elapsed >= 0 && elapsed < duration) {
    const phase = elapsed / duration;
    return (
      <section
        className="blast crash-reveal"
        key={m.deal.since}
        style={{
          "--draw": Math.min(1.7, duration * 0.26) + "s",
          opacity: Math.min(1, (duration - elapsed) * 3),
        }}
      >
        <p>{m.banner || m.title}</p>
        <svg
          className="crash-line"
          aria-hidden="true"
          viewBox="0 0 600 200"
          preserveAspectRatio="none"
        >
          <path
            pathLength="1"
            d="M0 21 L80 47 122 30 213 99 240 72 270 83 305 58 391 154 438 124 503 171 524 158 580 190"
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
          />
        </svg>
        <b>MARKET CRASH</b>
        {phase >= 0.2 && <h1>{d.name}</h1>}
        {phase >= 0.36 && (
          <div className="crash-price">
            <s>{money(d.price, m)}</s>
            <ArrowRight aria-hidden="true" />
            <span>{money(m.deal.price, m)}</span>
          </div>
        )}
      </section>
    );
  }
  if (m.display.countdown && m.upcoming && !d && left <= 10 && left >= 0)
    return (
      <section className={"blast crash-count" + (left <= 3 ? " final" : "")}>
        <p>{m.banner || m.title}</p>
        <b>MARKET CRASH IN</b>
        <div className="count-ring">
          <svg
            viewBox="0 0 200 200"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
          >
            <circle
              cx="100"
              cy="100"
              r="95"
              pathLength="60"
              strokeDasharray=".22 .78"
              strokeWidth="5"
              opacity=".55"
            />
            <circle cx="100" cy="100" r="85" strokeWidth="6" opacity=".14" />
            <circle
              cx="100"
              cy="100"
              r="85"
              pathLength="100"
              strokeDasharray="100"
              strokeLinecap="round"
              strokeWidth="6"
              strokeDashoffset={100 - Math.max(0, (m.next - time) / 100)}
            />
          </svg>
          <strong key={left}>{left || <Zap fill="currentColor" />}</strong>
        </div>
      </section>
    );
  return null;
}
function Preview({ m, display, money, stop }) {
  const tr = useText();

  const [start] = useState(Date.now);
  const [time, tick] = useState(start);
  const [mode, choose] = useState("crash");
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 150);
    const escape = (e) => {
      if (e.key === "Escape") stop();
    };
    window.addEventListener("keydown", escape);
    return () => {
      clearInterval(id);
      window.removeEventListener("keydown", escape);
    };
  }, []);
  const d = m.drinks.find((drink) => !drink.soldOut) || {
      name: tr("Beispiel"),
      price: 2 * 10 ** m.digits,
    },
    since = start + 3000;
  const mock = {
    ...m,
    serverTime: start,
    display: { ...display, countdown: true, show: true },
    paused: false,
    ended: false,
    upcoming: true,
    waiting: mode === "entry",
    next: since,
    plan: { title: m.plan?.title || m.title, at: start + 1800000 },
    deal:
      time >= since
        ? {
            since,
            price:
              m.admin.c.drinks.find((x) => x.id === d.id)?.offer ??
              10 ** m.digits,
          }
        : null,
  };
  return (
    <div className="preview" role="dialog" aria-label={tr("Show-Vorschau")}>
      {mode === "crash" ? (
        <Stage
          m={mock}
          time={
            since -
            3000 +
            ((time - start) % ((Number(display.seconds) || 10) * 1000 + 3000))
          }
          d={
            time >= since &&
            (time - start) % ((Number(display.seconds) || 10) * 1000 + 3000) >=
              3000
              ? d
              : null
          }
          money={money}
        />
      ) : (
        <Lobby m={mock} />
      )}
      <div className="actions">
        <button type="button" onClick={() => choose("entry")}>
          {tr("Einlass")}
        </button>
        <button type="button" onClick={() => choose("crash")}>
          Crash
        </button>
        <button type="button" onClick={() => choose("end")}>
          {tr("Ende")}
        </button>
        <button type="button" className="primary" onClick={stop}>
          {tr("Schließen")}
        </button>
      </div>
    </div>
  );
}
export function Appearance({ m, action, busy, money }) {
  const tr = useText();

  const [watch, W] = useState(false);
  const [v, set] = useState(m.display),
    [image, I] = useState(),
    [error, E] = useState("");
  const change = (key, val) => set((prev) => ({ ...prev, [key]: val }));
  function field(key, title, min, max) {
    return (
      <label>
        {title}
        <input
          type={min == null ? "text" : "number"}
          min={min}
          max={max}
          maxLength={140}
          required
          value={["welcome", "bye"].includes(key) ? tr(v[key]) : v[key]}
          onChange={(e) =>
            change(
              key,
              min == null
                ? e.target.value
                : e.target.value === ""
                  ? ""
                  : +e.target.value,
            )
          }
        />
      </label>
    );
  }
  function toggle(key, title) {
    return (
      <label className="switch">
        <input
          type="checkbox"
          checked={v[key]}
          onChange={(e) => change(key, e.target.checked)}
        />
        {title}
      </label>
    );
  }
  async function upload(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 8000000) throw Error();
      const bitmap = await createImageBitmap(file);
      const ratio = Math.min(1, 640 / bitmap.width, 360 / bitmap.height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, bitmap.width * ratio);
      canvas.height = Math.max(1, bitmap.height * ratio);
      canvas
        .getContext("2d")
        .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const url = canvas.toDataURL("image/webp", 0.9);
      if (!url.startsWith("data:image/webp") || url.length > 360000)
        throw Error();
      I(url);
      E("");
    } catch {
      E(tr("Bitte ein kleineres PNG-, WebP- oder JPEG-Logo bis 8 MB wählen."));
    }
  }
  const preview = image ?? (m.logo ? "/api/market?logo=" + m.logo : "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        action("appearance", { display: v, image });
      }}
    >
      <section className="panel">
        <div className="line">
          <h2>{tr("Show & Spannung")}</h2>
          <button type="button" onClick={() => W(true)}>
            {tr("Vorschau")}
          </button>
        </div>
        {watch && (
          <Preview {...{ m, money }} display={v} stop={() => W(false)} />
        )}
        <div className="toggles">
          {toggle("show", tr("Market-Crash-Animation"))}
          {toggle("countdown", tr("Vollbild ab 10 Sekunden"))}
        </div>
        <div className="fields">
          {field("seconds", tr("Animation (Sek.)"), 3, 15)}
          {field("secret", tr("Geheimmodus (Min.)"), 0, 15)}
        </div>
        <p>
          {tr(
            "Bei 0 Minuten bleiben die Indikatoren sichtbar. Der Geheimmodus verdeckt die letzten Minuten vor der Auswertung.",
          )}
        </p>
        {field("welcome", tr("Begrüßung"))}
        {field("bye", tr("Abschied"))}
        {toggle(
          "explain",
          tr("Crash-Regeln und aktuellen Indikator im Lauftext erklären"),
        )}
        <label>
          {tr("Laufschrift · eine Nachricht pro Zeile")}
          <textarea
            rows="4"
            maxLength={1200}
            placeholder={tr("Eigene Hinweise ergänzen")}
            value={v.ticker}
            onChange={(e) => change("ticker", e.target.value)}
          />
        </label>
      </section>
      <section className="panel">
        <h2>{tr("Getränkeliste")}</h2>
        <div className="toggles">
          {toggle("scroll", tr("Automatisch scrollen"))}
          {toggle("fade", tr("Weiche Ränder"))}
          {toggle("hold", tr("Bei Angebot anhalten"))}
        </div>
        <div className="fields">
          {field("rows", tr("Sichtbare Zeilen"), 3, 10)}
          {field("speed", tr("Sekunden pro Zeile"), 2, 20)}
          <label>
            {tr("Richtung")}
            <select
              value={v.direction}
              onChange={(e) => change("direction", e.target.value)}
            >
              <option value="up">{tr("Nach oben")}</option>
              <option value="down">{tr("Nach unten")}</option>
            </select>
          </label>
        </div>
      </section>
      <section className="panel">
        <h2>{tr("Logo & Vollbildtitel")}</h2>
        {toggle("brand", tr("DrinkXchange anzeigen"))}
        <label>
          {tr("Vereinslogo")}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={upload}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {preview && (
          <div className="actions">
            <img
              src={preview}
              alt={tr("Logo-Vorschau")}
              style={{
                height: v.logosize,
                maxWidth: "60%",
                objectFit: "contain",
              }}
            />
            <button
              type="button"
              onClick={() => {
                I("");
                E("");
              }}
            >
              {tr("Logo entfernen")}
            </button>
          </div>
        )}
        <div className="fields">
          <label>
            {tr("Logo-Position")}
            <select
              value={v.position}
              onChange={(e) => change("position", e.target.value)}
            >
              <option value="left">{tr("Links")}</option>
              <option value="right">{tr("Rechts")}</option>
            </select>
          </label>
          {field("logosize", tr("Logohöhe (px)"), 28, 100)}
          {field("font", tr("Titelgröße (%)"), 70, 150)}
          <label>
            {tr("Titelfarbe")}
            <input
              type="color"
              value={v.titleColor || "#ffffff"}
              onChange={(e) => change("titleColor", e.target.value)}
            />
          </label>
          <button type="button" onClick={() => change("titleColor", "")}>
            {tr("Standardfarbe")}
          </button>
        </div>
      </section>
      <div className="save actions">
        <button className="primary" disabled={busy || !!error}>
          <Check />
          {tr("Anzeige speichern")}
        </button>
      </div>
    </form>
  );
}
