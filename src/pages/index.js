import { useText, translate, Language } from "../lib/i18n";
import { watchDisplay } from "../lib/wakeLock.cjs";
import { watchLive } from "../lib/watchLive.cjs";
import { Appearance, Stage, Lobby, Marquee, Logo } from "../components/Show";
import { Counters, Receipts } from "../components/Counters";
import {
  KeyRound,
  Sun,
  Moon,
  SunDim,
  Store,
  Palette,
  CalendarClock,
  SlidersHorizontal,
  Database,
  MonitorPlay,
  BarChart3,
} from "lucide-react";
import { Backups, GuestCode, SystemSettings } from "../components/Operations";
import {
  EventControls,
  ThemeControls,
  startLabel,
} from "../components/EventControls";
import {
  CrashIndicator,
  IndicatorControls,
  hints,
} from "../components/CrashIndicator";
import Head from "next/head";
import { memo, useEffect, useState, useRef } from "react";
import {
  Zap,
  Beer,
  Wine,
  Martini,
  GlassWater,
  CupSoda,
  Milk,
  Maximize,
  Minimize,
  Settings2,
  Monitor,
  ShoppingBasket,
  LogOut,
  LockKeyhole,
  Clock3,
  Minus,
  Plus,
  Undo2,
  Check,
  Trash2,
  ArrowRight,
  ChartNoAxesColumn,
  Radio,
  Pause,
  Play,
  Download,
  ChevronUp,
  ChevronDown,
  TriangleAlert,
} from "lucide-react";

const icons = [Beer, Wine, GlassWater, Martini, Milk, CupSoda];
const money = (n, m) =>
  (n / 10 ** m.digits).toLocaleString(translate(m.language, "de-DE"), {
    minimumFractionDigits: m.digits,
  }) +
  " " +
  (m.unit === "Marke" && m.plural === "Marken"
    ? translate(m.language, n === 10 ** m.digits ? m.unit : m.plural)
    : n === 10 ** m.digits
      ? m.unit
      : m.plural);
const clock = (t, m) =>
  new Date(t).toLocaleTimeString(translate(m.language, "de-DE"), {
    hour: "2-digit",
    minute: "2-digit",
  });
const timer = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(s / 60), s % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
};
const uuid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
function SymbolIcon({ d }) {
  const Icon = icons[d.icon];
  return (
    <span className={"symbol i" + d.icon}>
      <Icon />
    </span>
  );
}
function Bolt() {
  return <Zap fill="currentColor" />;
}
const Chart = memo(function Chart({ activity }) {
  const y = 170 - activity.at(-1) * 12;
  const line = activity
    .map((n, i) => (i ? "L" : "M") + (i * 550) / 29 + " " + (170 - n * 12))
    .join(" ");
  return (
    <svg
      className="graph"
      viewBox="0 0 570 190"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="fade" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".45" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={line + " V190 H0 Z"} fill="url(#fade)" />
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="550" cy={y} r="13" fill="currentColor" opacity=".22" />
      <circle cx="550" cy={y} r="5" fill="currentColor" />
    </svg>
  );
});
const DrinkRows = memo(function DrinkRows({ m, deal, scrolling }) {
  const tr = useText();
  return (
    <div className="belt">
      {Array.from({ length: scrolling ? 2 : 1 }, (_, copy) => (
        <div className="drink-list" key={copy} aria-hidden={copy === 1}>
          {m.drinks.map((x) => {
            const active = deal?.id === x.id,
              leader = x.level === 100 && !active;
            return (
              <div
                key={x.id}
                className={
                  "row " +
                  (x.soldOut
                    ? "sold-out"
                    : active
                      ? "active"
                      : leader
                        ? "leader"
                        : "")
                }
              >
                <div className="drink">
                  <SymbolIcon d={x} />
                  <b>{x.name}</b>
                </div>
                <b className="price">
                  {x.soldOut ? "–" : money(active ? deal.price : x.price, m)}
                </b>
                <div className="meter">
                  {x.soldOut ? (
                    <span className="stock-tag">{tr("Ausverkauft")}</span>
                  ) : active ? (
                    <strong>
                      <Bolt /> {tr("Angebot aktiv")}
                    </strong>
                  ) : m.secret ? (
                    <b className="mystery">? ? ?</b>
                  ) : x.level == null ? (
                    "–"
                  ) : (
                    <>
                      <CrashIndicator
                        trace={x.trace}
                        mode={m.indicator}
                        level={x.level}
                      />
                      {leader && <Bolt />}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
});
function Board({ m, time }) {
  const tr = useText();

  const deal = m.deal && m.deal.until > time ? m.deal : null;
  const d = m.drinks.find((x) => x.id === deal?.id);
  const farewell = m.ended || (m.noMore && !d && !m.setup);
  const opts = m.display;
  const visibleRows = Math.max(1, Math.min(m.drinks.length, opts.rows));
  const ticker = useRef(null);
  useEffect(() => {
    const node = ticker.current;
    if (!node) return;
    const measure = () =>
      node.style.setProperty(
        "--row-size",
        node.clientHeight / visibleRows + "px",
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [visibleRows, m.setup, m.waiting, farewell]);
  const scrolling = opts.scroll && m.drinks.length > opts.rows;
  const urgent = !m.noMore && m.upcoming && m.next - time <= 60000;
  const lastChance = d && deal.until - time <= 60000;
  if (m.waiting || farewell) return <Lobby m={m} />;
  if (m.setup)
    return (
      <main className="lobby">
        <div>
          <Zap fill="currentColor" />
          <p>{tr(m.display.welcome)}</p>
          <h1>{m.title}</h1>
          <p>{tr("Die Börse öffnet bald.")}</p>
        </div>
        <Marquee m={m} />
      </main>
    );
  const top = m.drinks.some((x) => x.level === 100);
  const soldOut = m.drinks.length > 0 && m.drinks.every((x) => x.soldOut);
  return (
    <main
      className={
        "board" +
        (urgent || lastChance ? " urgent" : "") +
        (m.next - time < 300000 && m.upcoming ? " soon" : "")
      }
    >
      {" "}
      <Stage {...{ m, time, d, money }} />
      <section className={"hero " + (d ? "deal" : "")}>
        {d && (
          <div
            className="offer-time"
            aria-hidden="true"
            style={{
              transform:
                "scaleX(" +
                Math.min(1, (deal.until - time) / (m.duration * 60000)) +
                ")",
            }}
          />
        )}
        <Chart activity={m.activity} />
        {!d && (
          <span className="activity-label">
            {tr("Verkaufsaktivität · 30 Min.")}
          </span>
        )}
        <div className="heroText">
          <div className="kicker">
            <Bolt />
            {soldOut
              ? tr("Verfügbarkeit")
              : m.paused
                ? tr("Börse pausiert")
                : d
                  ? lastChance
                    ? tr("Letzte Chance")
                    : tr("Market Crash · Jetzt günstiger")
                  : tr("Nächster Market Crash")}
          </div>
          {soldOut ? (
            <h1>{tr("Alles ausverkauft")}</h1>
          ) : d ? (
            <>
              <h1>{d.name}</h1>
              <div className="special">
                <s>{money(d.price, m)}</s>
                <ArrowRight />
                {money(deal.price, m)}
              </div>
            </>
          ) : (
            <div className="digits">{timer(m.next - time)}</div>
          )}
        </div>
        {!soldOut && (
          <div className="heroRight">
            {d ? (
              <>
                <span>{tr("Endet in")}</span>
                <strong>{timer(deal.until - time)}</strong>
              </>
            ) : (
              <>
                <Clock3 />
                {m.paused
                  ? tr("Pause")
                  : tr("Um") + " " + clock(m.next, m) + " " + tr("Uhr")}
              </>
            )}
          </div>
        )}
      </section>
      <div className="table">
        <div className="row labels">
          <span>{tr("Getränk")}</span>
          <span>{tr("Preis")}</span>
          <span>{tr("Crash-Indikator")}</span>
        </div>
        <div
          className={
            "ticker" +
            (scrolling ? " moving" : "") +
            (scrolling && opts.fade ? " faded" : "") +
            (scrolling && opts.direction === "down" ? " reverse" : "") +
            (opts.hold && d ? " held" : "") +
            (m.drinks.length > opts.rows ? " many" : "")
          }
          ref={ticker}
          data-sparse={m.drinks.length < opts.rows ? "yes" : undefined}
          style={{ "--cycle": m.drinks.length * opts.speed + "s" }}
        >
          <DrinkRows m={m} deal={deal} scrolling={scrolling} />
        </div>
      </div>
      <footer>
        <span>
          <ChartNoAxesColumn />
          {m.secret
            ? tr("Welches Getränk wird es?")
            : m.noMore
              ? tr("Heute keine weitere Runde.")
              : top
                ? tr(hints[m.indicator])
                : tr("Noch kein Favorit in dieser Runde.")}
        </span>
        <span>
          {m.plan
            ? m.plan.title + " · Start " + startLabel(m.plan.at, m.language)
            : m.title}{" "}
          {tr("· Alle")} {m.interval} {tr("Min. ·")} {m.duration}{" "}
          {tr("Min. Angebot")}
        </span>
      </footer>
      <Marquee m={m} />
    </main>
  );
}
function DisplayPower({ notify }) {
  const tr = useText();
  const [status, setStatus] = useState("paused");
  const [attempt, retry] = useState(1);
  useEffect(() => {
    if (attempt) return watchDisplay(window, setStatus);
  }, [attempt]);
  const [Icon, label] = {
    on: [Sun, "Bildschirm bleibt wach · Zum Ausschalten tippen"],
    off: [Moon, "Bildschirm wach halten"],
    paused: [SunDim, "Wachhalten pausiert · Erneut versuchen"],
    http: [TriangleAlert, "Wachhalten erfordert HTTPS oder localhost."],
    unsupported: [
      TriangleAlert,
      "Dieser Browser unterstützt das Wachhalten nicht.",
    ],
  }[status];
  return (
    <button
      title={tr(label)}
      aria-label={tr(label)}
      onClick={() => {
        if (Icon === TriangleAlert) return notify(label);
        if (status === "on") {
          retry(0);
          setStatus("off");
        } else {
          setStatus("paused");
          retry((n) => n + 1);
        }
      }}
    >
      <Icon
        size={19}
        color={status === "on" ? "var(--green)" : "currentColor"}
      />
    </button>
  );
}

function LiveBrand({ showName, open }) {
  const tr = useText();
  const lastTap = useRef(null);
  return (
    <div className="brand live-brand">
      <button
        type="button"
        className="admin-shortcut"
        aria-label={tr("Doppelklick für Admin-Anmeldung")}
        onDoubleClick={open}
        onClick={(e) => {
          if (e.detail === 0) return open();
          const now = e.timeStamp;
          if (lastTap.current !== null && now - lastTap.current <= 420) {
            lastTap.current = null;
            open();
          } else lastTap.current = now;
        }}
      >
        <span>
          <Bolt />
        </span>
      </button>
      {showName && (
        <b>
          Drink<em>Xchange</em>
        </b>
      )}
    </div>
  );
}
function Login({ page, send, busy, cancel }) {
  const tr = useText();

  return (
    <form
      className="panel login"
      onSubmit={async (e) => {
        e.preventDefault();
        await send({ action: "login", pin: e.target.pin.value });
      }}
    >
      <LockKeyhole />
      <h1>{page === "admin" ? tr("Einstellungen") : tr("Verkauf")}</h1>
      <label>
        {page === "admin" ? tr("Admin-PIN") : tr("Theken- oder Admin-PIN")}
        <input
          name="pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          required
          autoFocus
        />
      </label>
      <button className="primary" disabled={busy}>
        {tr("Anmelden")} <ArrowRight />
      </button>
      {cancel && (
        <button type="button" disabled={busy} onClick={cancel}>
          {tr("Zurück")}
        </button>
      )}
    </form>
  );
}
function Seller({ m, send, busy, time, online }) {
  const tr = useText();

  const [cart, set] = useState({}),
    [quick, Q] = useState(false),
    [pending, P] = useState(null);
  useEffect(() => {
    const stored = localStorage.getItem("dx-" + m.event + "-" + m.counterId);
    if (stored) P(JSON.parse(stored));
  }, [m.event]);
  const deal = m.deal && m.deal.until > time ? m.deal : null;
  const price = (d) => (deal?.id === d.id ? deal.price : d.price);
  const unavailable = m.drinks.some((d) => d.soldOut && cart[d.id]);
  const items = m.drinks
    .filter((d) => cart[d.id])
    .map((d) => ({ id: d.id, n: cart[d.id] }));
  const total = m.drinks.reduce(
    (sum, d) => sum + (cart[d.id] || 0) * price(d),
    0,
  );
  const disabled = busy || !online || m.paused || m.ended || m.setup;
  async function buy(order) {
    const b = pending || {
      action: "buy",
      id: uuid(),
      items: order,
      counterId: m.counterId,
      rev: m.rev,
      deal: deal?.id || null,
      event: m.event,
    };
    const key = "dx-" + m.event + "-" + m.counterId;
    P(b);
    localStorage.setItem(key, JSON.stringify(b));
    const r = await send(b, tr("Verkauf gebucht"));
    if (r !== null) {
      localStorage.removeItem(key);
      P(null);
    }
    if (r) {
      navigator.vibrate?.(30);
      set({});
    }
  }
  function change(d, n) {
    if (quick) return buy([{ id: d.id, n: 1 }]);
    set({ ...cart, [d.id]: Math.max(0, Math.min(999, (cart[d.id] || 0) + n)) });
  }
  return (
    <main className="seller">
      <div className="pos-head">
        <strong>
          <Store />
          {m.bar}
        </strong>
        <div>
          {m.isAdmin && (
            <a href="/admin" title={tr("Einstellungen")}>
              <Settings2 />
            </a>
          )}
          <button
            title={tr("Schnellmodus")}
            aria-pressed={quick}
            className={quick ? "selected" : ""}
            disabled={!!items.length || !!pending}
            onClick={() => {
              if (
                quick ||
                confirm(tr("Schnellmodus aktivieren? Jeder Tipp bucht sofort."))
              )
                Q(!quick);
            }}
          >
            <Zap />
            {quick && tr("Direkt")}
          </button>
          <button
            title={tr("Abmelden")}
            disabled={busy}
            onClick={() => send({ action: "logout" })}
          >
            <LogOut />
          </button>
        </div>
      </div>
      {(m.setup || m.ended || m.paused) && (
        <div className="strip">
          {m.setup
            ? tr("Verkauf startet mit der Veranstaltung")
            : m.ended
              ? tr("Veranstaltung beendet")
              : tr("Pausiert")}
        </div>
      )}{" "}
      <div className="tiles">
        {m.drinks.map((d) => (
          <div
            key={d.id}
            className={
              "tile " +
              (d.soldOut ? "sold-out " : "") +
              (deal?.id === d.id ? "active" : "") +
              (cart[d.id] ? " picked" : "")
            }
          >
            <button
              disabled={disabled || !!pending || d.soldOut}
              onClick={() => change(d, 1)}
            >
              <SymbolIcon d={d} />
              <b>{d.name}</b>
              <span>
                {deal?.id === d.id && <Zap />}
                {d.soldOut ? tr("Ausverkauft") : money(price(d), m)}
              </span>
            </button>
            {!quick && (
              <div className="line">
                <button
                  aria-label={d.name + " " + tr("weniger")}
                  disabled={!cart[d.id] || !!pending || busy}
                  onClick={() => change(d, -1)}
                >
                  <Minus />
                </button>
                {cart[d.id] || 0}
                <button
                  aria-label={d.name + " " + tr("mehr")}
                  disabled={disabled || !!pending || d.soldOut}
                  onClick={() => change(d, 1)}
                >
                  <Plus />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="checkout">
        {pending ? (
          <button className="primary" disabled={disabled} onClick={() => buy()}>
            {busy ? tr("Wird gebucht …") : tr("Buchung erneut prüfen")}
          </button>
        ) : (
          !quick && (
            <div className="line">
              <button aria-label={tr("Leeren")} onClick={() => set({})}>
                <Trash2 />
              </button>
              {unavailable ? (
                <button
                  disabled={busy}
                  onClick={() => {
                    const next = { ...cart };
                    for (const drink of m.drinks)
                      if (drink.soldOut) delete next[drink.id];
                    set(next);
                  }}
                >
                  {tr("Ausverkaufte Artikel entfernen")}
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={disabled || !items.length}
                  onClick={() => buy(items)}
                >
                  <Check />
                  {tr("Buchen ·")} {money(total, m)}
                </button>
              )}
            </div>
          )
        )}
      </div>
      <section className="recent">
        <h2>{tr("Letzte Buchungen")}</h2>
        <Receipts rows={m.recent} {...{ send, m, money, disabled }} />
      </section>
    </main>
  );
}

function Stats({ m }) {
  const tr = useText();

  const a = m.admin;
  function download() {
    const data = [
      [tr("Getränk"), tr("Runde"), tr("Gesamt")],
      ...a.stats.map((r) => [r.name, r.current, r.total]),
    ];
    const csv = data
      .map((row) =>
        row
          .map(
            (x) =>
              '"' +
              String(x)
                .replace(/^[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(";"),
      )
      .join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(["\ufeff", csv], { type: "text/csv" }),
    );
    link.download = tr("Verkäufe.csv");
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <section className="panel">
      <div className="line">
        <h2>{tr("Statistik")}</h2>
        <button onClick={download}>
          <Download /> CSV
        </button>
      </div>
      <p>
        {a.qty} {tr("Getränke ·")} {money(a.income, m)} · {a.round}{" "}
        {tr("in dieser Runde")}
      </p>
      <table>
        <thead>
          <tr>
            <th>{tr("Getränk")}</th>
            <th>{tr("Runde")}</th>
            <th>{tr("Gesamt")}</th>
          </tr>
        </thead>
        <tbody>
          {a.stats.map((r, i) => (
            <tr key={i}>
              <td>{r.name}</td>
              <td>{r.current}</td>
              <td>{r.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>{tr("Theken")}</h2>
      {a.byBar.map((r) => (
        <p key={r.bar}>
          {r.bar} · {r.qty} {tr("Getränke ·")} {money(r.income, m)}
        </p>
      ))}
      <h2>{tr("Angebotsverlauf")}</h2>
      {a.history.length
        ? a.history.map((r, i) => (
            <p key={i}>
              {clock(r.t, m)} – {clock(r.until, m)} · {r.name}
            </p>
          ))
        : tr("Noch keine Angebote.")}
    </section>
  );
}
const menu = [
  ["Steuerung", SlidersHorizontal],
  ["Getränke & Preise", Beer],
  ["Statistik", BarChart3],
  ["Zeitplan", CalendarClock],
  ["Design", Palette],
  ["Show", MonitorPlay],
  ["Theken", Store],
  ["Sicherungen", Database],
  ["System", KeyRound],
];
function Admin({ m, send, busy }) {
  const tr = useText();

  const [tab, T] = useState(0),
    [c, C] = useState(m.admin.c),
    [revision, R] = useState(m.rev);
  useEffect(() => {
    C(m.admin.c);
    R(m.rev);
  }, [m.rev]);
  const update = (patch) => C({ ...c, ...patch });
  const drink = (i, patch) =>
    update({
      drinks: c.drinks.map((d, k) => (k === i ? { ...d, ...patch } : d)),
    });
  function move(i, n) {
    const list = [...c.drinks];
    list.splice(i + n, 0, ...list.splice(i, 1));
    update({ drinks: list });
  }
  function field(label, key, type = "text") {
    return (
      <label>
        {tr(label)}
        <input
          type={type}
          required
          maxLength={32}
          value={c[key]}
          onChange={(e) =>
            update({
              [key]:
                type === "number" ? Number(e.target.value) : e.target.value,
            })
          }
        />
      </label>
    );
  }
  function digits(n) {
    const convert = (x) => Math.round(x * 10 ** (n - c.digits));
    update({
      digits: n,
      drinks: c.drinks.map((d) => ({
        ...d,
        price: convert(d.price),
        offer: convert(d.offer),
      })),
    });
  }
  const action = (a, extra = {}) =>
    send({ action: a, ...extra }, tr("Gespeichert"));
  return (
    <main className="admin">
      <div className="admin-nav">
        <h1>{tr("Einstellungen")}</h1>
        <div className="actions">
          {menu.map(([label, Icon], i) => (
            <button
              key={tr(label)}
              aria-current={tab === i ? "page" : undefined}
              className={tab === i ? "selected" : ""}
              onClick={() => T(i)}
            >
              <Icon />
              {tr(label)}
            </button>
          ))}
        </div>
        <label className="mobile-menu">
          {tr("Bereich")}
          <select value={tab} onChange={(e) => T(+e.target.value)}>
            {menu.map(([label], i) => (
              <option key={tr(label)} value={i}>
                {tr(label)}
              </option>
            ))}
          </select>
        </label>
      </div>{" "}
      <div className="admin-main">
        {tab === 0 ? (
          <>
            <section className="panel">
              <h2>
                {m.title} ·{" "}
                {m.setup
                  ? tr("Einrichtung")
                  : m.demo
                    ? tr("Testbetrieb")
                    : tr("Veranstaltung")}
              </h2>
              <p>
                {m.setup
                  ? tr(
                      "Getränke und Theken einrichten, dann im Zeitplan starten.",
                    )
                  : m.ended
                    ? tr("Beendet")
                    : m.normalOnly
                      ? tr("Nur Normalpreise")
                      : m.paused
                        ? tr("Pausiert")
                        : tr("Nächste Runde um") +
                          " " +
                          clock(m.next, m) +
                          " " +
                          tr("Uhr")}
                {m.deal
                  ? " " +
                    tr("· Angebot läuft bis") +
                    " " +
                    clock(m.deal.until, m)
                  : ""}
              </p>
              {m.plan && (
                <p>
                  {tr("Geplant ·")} {m.plan.title} ·{" "}
                  {startLabel(m.plan.at, m.language)}
                </p>
              )}
              {m.admin.defaultPin && (
                <button className="pin-warning" onClick={() => T(8)}>
                  {tr("Standard-PIN aktiv · Jetzt ändern")}
                </button>
              )}
              <div className="actions">
                {m.setup && (
                  <button className="primary" onClick={() => T(1)}>
                    {tr("Getränke & Preise")}
                  </button>
                )}
                <button onClick={() => T(3)}>
                  {tr("Veranstaltung planen")}
                </button>
                <button onClick={() => T(6)}>
                  <Store />
                  {tr("Theken verwalten")}
                </button>
                <button onClick={() => T(4)}>
                  {tr("Design & Indikatoren")}
                </button>
              </div>
              {!m.setup && (
                <>
                  <div className="actions">
                    <button
                      disabled={busy || m.ended}
                      onClick={() => action("pause")}
                    >
                      {m.paused ? <Play /> : <Pause />}
                      {m.paused ? tr("Fortsetzen") : tr("Pausieren")}
                    </button>
                    <button
                      disabled={busy || m.noMore}
                      onClick={() =>
                        confirm(
                          tr(
                            "Aktuelle Runde jetzt auswerten und neue Runde beginnen?",
                          ),
                        ) && action("round")
                      }
                    >
                      {tr("Jetzt auswerten")}
                    </button>
                    {m.deal && (
                      <button disabled={busy} onClick={() => action("stop")}>
                        {tr("Angebot beenden")}
                      </button>
                    )}
                  </div>
                  <h2>{tr("Manuelles Angebot")}</h2>
                  <div className="actions">
                    {m.admin.c.drinks
                      .filter(
                        (d) =>
                          d.active &&
                          d.eligible &&
                          !m.drinks.find((x) => x.id === d.id)?.soldOut,
                      )
                      .map((d) => (
                        <button
                          disabled={busy || m.normalOnly}
                          key={d.id}
                          onClick={() =>
                            confirm(
                              tr("{name} jetzt für {price} anbieten?", {
                                name: d.name,
                                price: money(d.offer, m),
                              }),
                            ) && action("offer", { id: d.id })
                          }
                        >
                          <Zap />
                          {d.name}
                        </button>
                      ))}
                  </div>
                </>
              )}
            </section>
            {!m.setup && !m.ended && (
              <section className="panel">
                <h2>{tr("Verfügbarkeit")}</h2>
                <p>
                  {tr("Gilt für alle Theken bis zur nächsten Veranstaltung.")}
                </p>
                <div className="stock-list">
                  {m.drinks.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      disabled={busy}
                      role="switch"
                      aria-checked={!d.soldOut}
                      aria-label={d.name + " · " + tr("Verfügbar")}
                      onClick={() => {
                        if (
                          m.deal?.id === d.id &&
                          !confirm(
                            tr(
                              "Angebot beenden und {name} als ausverkauft markieren?",
                              { name: d.name },
                            ),
                          )
                        )
                          return;
                        action("stock", { id: d.id, soldOut: !d.soldOut });
                      }}
                    >
                      <SymbolIcon d={d} />
                      <b>{d.name}</b>
                      <span>
                        {d.soldOut ? tr("Ausverkauft") : tr("Verfügbar")}
                      </span>
                      <i aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </section>
            )}
            <section className="panel">
              <GuestCode m={m} />
            </section>
            <section className="panel">
              <h2>{tr("Testbetrieb")}</h2>
              <button
                disabled={busy}
                onClick={() =>
                  confirm(
                    tr(
                      "Aktuelle Veranstaltung archivieren und Test mit Beispieldaten starten? Ein geplanter Start bleibt erhalten.",
                    ),
                  ) && action("reset", { demo: true })
                }
              >
                {tr("Test neu starten")}
              </button>
            </section>
          </>
        ) : tab === 3 ? (
          <>
            {" "}
            <EventControls
              key={JSON.stringify(m.plan)}
              {...{ m, busy, action }}
            />
          </>
        ) : tab === 4 ? (
          <>
            <ThemeControls {...{ m, busy, action }} />
            <IndicatorControls {...{ m, busy, action }} />
            <section className="panel">
              <form
                key={m.banner}
                onSubmit={(e) => {
                  e.preventDefault();
                  action("banner", {
                    text: e.currentTarget.elements.banner.value,
                  });
                }}
              >
                <h2>{tr("Live-Börse im Vollbild")}</h2>
                <label>
                  {tr("Schriftzug oben im Bild")}
                  <input
                    name="banner"
                    maxLength={64}
                    defaultValue={m.banner}
                    placeholder={m.title}
                  />
                </label>
                <p>
                  {tr(
                    "Leer lassen, um den Veranstaltungsnamen zu zeigen. Änderungen erscheinen direkt, auch während eines Angebots.",
                  )}
                </p>
                <button className="primary" disabled={busy}>
                  <Check />
                  {tr("Schriftzug speichern")}
                </button>
              </form>
            </section>
          </>
        ) : tab === 5 ? (
          <Appearance {...{ m, busy, action, money }} />
        ) : tab === 6 ? (
          <Counters {...{ m, busy, send, money }} />
        ) : tab === 8 ? (
          <SystemSettings {...{ m, busy, action }} />
        ) : tab === 7 ? (
          <Backups {...{ m, busy, action }} />
        ) : tab === 2 ? (
          <Stats m={m} />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (
                c.digits !== m.digits &&
                m.demo &&
                !confirm(
                  tr(
                    "Änderung der Nachkommastellen startet den Test neu. Weiter?",
                  ),
                )
              )
                return;
              if (
                !m.deal ||
                confirm(
                  tr("Speichern beendet das laufende Angebot. Fortfahren?"),
                )
              )
                action("config", { c, rev: revision });
            }}
          >
            <section className="panel fields">
              {field(tr("Veranstaltung"), "title")}
              {field(tr("Runde (Min.)"), "interval", "number")}
              {field(tr("Angebot (Min.)"), "duration", "number")}
              <label>
                {tr("Preiseinheit")}
                <select
                  value=""
                  onChange={(e) => {
                    const [unit, plural, n] = e.target.value.split("|");
                    const f = 10 ** (Number(n) - c.digits);
                    update({
                      unit,
                      plural,
                      digits: Number(n),
                      drinks: c.drinks.map((d) => ({
                        ...d,
                        price: Math.round(d.price * f),
                        offer: Math.round(d.offer * f),
                      })),
                    });
                  }}
                >
                  <option value="" disabled>
                    {tr("Vorlage wählen")}
                  </option>
                  {[
                    "Marke|Marken|0",
                    "Token|Tokens|0",
                    "€|€|2",
                    "CHF|CHF|2",
                    "$|$|2",
                  ].map((x) => (
                    <option key={x} value={x}>
                      {tr(x.split("|")[1])}
                    </option>
                  ))}
                </select>
              </label>
              {field(tr("Einzahl"), "unit")}
              {field(tr("Mehrzahl"), "plural")}
              <label>
                {tr("Nachkommastellen")}
                <select
                  value={c.digits}
                  onChange={(e) => digits(+e.target.value)}
                >
                  <option>0</option>
                  <option>2</option>
                </select>
              </label>
            </section>
            {c.drinks.map((d, i) => (
              <section className="panel editor" key={d.id}>
                <label>
                  Name
                  <input
                    required
                    maxLength={32}
                    value={d.name}
                    onChange={(e) => drink(i, { name: e.target.value })}
                  />
                </label>
                {["price", "offer"].map((k, j) => (
                  <label key={k}>
                    {j ? tr("Angebot") : tr("Normal")}
                    <input
                      type="number"
                      key={m.rev + c.digits + "-" + k}
                      required
                      step={1 / 10 ** c.digits}
                      min={j ? 0 : 1 / 10 ** c.digits}
                      defaultValue={d[k] / 10 ** c.digits}
                      onChange={(e) =>
                        drink(i, {
                          [k]: Math.round(+e.target.value * 10 ** c.digits),
                        })
                      }
                    />
                  </label>
                ))}
                <div className="actions">
                  <button
                    type="button"
                    title={tr("Symbol wechseln")}
                    onClick={() => drink(i, { icon: (d.icon + 1) % 6 })}
                  >
                    <SymbolIcon d={d} />
                  </button>
                  {["active", "eligible"].map((k, j) => (
                    <label key={k}>
                      <input
                        type="checkbox"
                        checked={d[k]}
                        onChange={() => drink(i, { [k]: !d[k] })}
                      />
                      {j ? "Crash" : tr("Aktiv")}
                    </label>
                  ))}
                  <button
                    type="button"
                    aria-label={tr("Nach oben")}
                    disabled={!i}
                    onClick={() => move(i, -1)}
                  >
                    <ChevronUp />
                  </button>
                  <button
                    type="button"
                    aria-label={tr("Nach unten")}
                    disabled={i === c.drinks.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ChevronDown />
                  </button>
                  <button
                    type="button"
                    className="remove-data"
                    aria-label={(d.name || tr("Getränk")) + " " + tr("löschen")}
                    onClick={() => {
                      if (
                        !d.name ||
                        confirm(
                          tr(
                            "„{name}“ aus der Liste entfernen? Änderung anschließend speichern.",
                            { name: d.name },
                          ),
                        )
                      )
                        update({
                          drinks: c.drinks.filter((x) => x.id !== d.id),
                        });
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              </section>
            ))}
            <div className="actions save">
              <button
                type="button"
                onClick={() =>
                  update({
                    drinks: [
                      ...c.drinks,
                      {
                        icon: 0,
                        eligible: true,
                        price: 2 * 10 ** c.digits,
                        offer: 10 ** c.digits,
                        ...c.drinks[0],
                        name: "",
                        id: uuid(),
                        active: true,
                      },
                    ],
                  })
                }
              >
                <Plus />
                {tr("Getränk")}
              </button>
              <button disabled={busy} className="primary">
                <Check />
                {tr("Speichern")}
              </button>
            </div>
          </form>
        )}
      </div>{" "}
    </main>
  );
}
export default function App() {
  const [page, setPage] = useState("live"),
    [m, M] = useState(null),
    [online, O] = useState(true),
    [busy, B] = useState(false),
    [note, N] = useState(""),
    [time, H] = useState(0),
    [unlock, setUnlock] = useState(false),
    [full, F] = useState(false);
  const msg = useRef(),
    lock = useRef(false),
    seq = useRef(0);
  const language = m?.language || "de";
  const tr = (value) => translate(language, value);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  function notify(s) {
    clearTimeout(msg.current);
    N(s);
    msg.current = setTimeout(() => N(""), 4000);
  }
  function receive(v) {
    if (v.language === "en" && v.title === "Getränkebörse")
      v.title = translate("en", v.title);
    M(v);
    H(v.now);
    O(true);
  }
  async function request(p, b) {
    const nr = ++seq.current;
    try {
      const r = await fetch("/api/market?page=" + p, {
        cache: "no-store",
        signal: AbortSignal.timeout?.(6000),
        ...(b
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-DX": "1" },
              body: JSON.stringify(b),
            }
          : {}),
      });
      const v = await r.json();
      if (v.error) {
        notify(v.error);
        return false;
      }
      if (v.ticket) return v;
      if (v.ok && b?.action === "login" && p === "admin" && page === "live") {
        location.assign("/admin");
        return true;
      }
      if (v.ok) return request(p);
      if (nr === seq.current) receive(v);
      return true;
    } catch {
      if (nr === seq.current) O(false);
      return null;
    }
  }
  async function send(b, message) {
    if (lock.current) return false;
    lock.current = true;
    B(true);
    const target =
      page === "live" && unlock && b.action === "login" ? "admin" : page;
    const result = await request(target, { event: m.event, rev: m.rev, ...b });
    if (result && message) notify(message);
    B(false);
    lock.current = false;
    return result;
  }
  useEffect(() => {
    const p =
      { "/verkauf": "verkauf", "/admin": "admin", "/debug": "admin" }[
        location.pathname
      ] || "live";
    const code =
      p === "verkauf"
        ? new URLSearchParams(location.hash.slice(1)).get("login")
        : null;
    if (code) history.replaceState(null, "", "/verkauf");
    setPage(p);
    let alive = true,
      job;
    async function poll() {
      if (!lock.current) await request(p);
      if (alive) job = setTimeout(poll, 1500);
    }
    let stopLive;
    if (p === "live") stopLive = watchLive(window, receive, O);
    else if (code) {
      lock.current = true;
      request(p, { action: "login", code }).finally(() => {
        lock.current = false;
        if (alive) poll();
      });
    } else poll();
    const fullscreen = () => F(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", fullscreen);
    return () => {
      alive = false;
      stopLive?.();
      clearTimeout(job);
      document.removeEventListener("fullscreenchange", fullscreen);
    };
  }, []);
  useEffect(() => {
    if (!m || m.paused) return;
    const start = Date.now();
    const id = setInterval(() => H(m.now + Date.now() - start), 250);
    return () => clearInterval(id);
  }, [m]);
  return (
    <Language.Provider value={language}>
      <div
        data-theme={m?.theme}
        className={
          "shell " +
          (page === "admin" ? "management" : page) +
          (full ? " full" : "")
        }
      >
        <Head>
          <title>{tr("DrinkXchange · Getränkebörse")}</title>
          <meta
            name="viewport"
            content="width=device-width, initial-scale=1, viewport-fit=cover"
          />
        </Head>
        {!(page === "verkauf" && m?.role === "seller") && (
          <header>
            <div className="identity">
              {page === "live" && m && <Logo m={m} side="left" />}
              {page === "live" ? (
                <LiveBrand
                  showName={m?.display?.brand !== false}
                  open={() => setUnlock(true)}
                />
              ) : (
                <a
                  className="brand"
                  href={m?.role === "seller" ? "/verkauf" : "/live"}
                >
                  <span>
                    <Bolt />
                  </span>
                  Drink<em>Xchange</em>
                </a>
              )}
            </div>
            {page === "live" && m && (
              <div
                className="event-name"
                style={{
                  color: m.display.titleColor || undefined,
                  "--title-scale": m.display.font / 100,
                }}
              >
                {m.waiting ? m.plan.title : m.banner || m.title}
              </div>
            )}
            {page !== "live" && (
              <nav>
                {[
                  ["live", Monitor, tr("Live-Börse")],
                  ["verkauf", ShoppingBasket, tr("Verkauf")],
                  ["admin", Settings2, tr("Einstellungen")],
                ]
                  .filter(([key]) => m?.role !== "seller" || key === "verkauf")
                  .map(([key, I, label]) => (
                    <a
                      key={key}
                      href={"/" + key}
                      title={tr(label)}
                      className={page === key ? "selected" : ""}
                    >
                      <I />
                      <span>{tr(label)}</span>
                    </a>
                  ))}
              </nav>
            )}
            <div className="status">
              {page === "live" && m && <Logo m={m} side="right" />}
              {m?.demo && <small>Test</small>}
              <span className={online ? "dot" : "dot off"} />
              {online ? "Live" : "Offline"}
              <b>{time ? clock(time, m) : "–"}</b>
              {page === "live" && m && !unlock && (
                <DisplayPower notify={notify} />
              )}
              {page === "live" ? (
                <button
                  className="screen"
                  title={tr("Vollbild")}
                  onClick={() =>
                    document.fullscreenElement
                      ? document.exitFullscreen()
                      : document.documentElement.requestFullscreen?.()
                  }
                >
                  {full ? <Minimize /> : <Maximize />}
                </button>
              ) : (
                m?.role !== "guest" && (
                  <button
                    title={tr("Abmelden")}
                    onClick={() => send({ action: "logout" })}
                  >
                    <LogOut />
                  </button>
                )
              )}
            </div>
          </header>
        )}
        {!online && (
          <div className="warn">
            <TriangleAlert />{" "}
            {tr("Verbindung unterbrochen · Daten möglicherweise veraltet")}
          </div>
        )}
        {note && (
          <div role="status" className="toast">
            {tr(note)}
          </div>
        )}
        {m &&
          (page === "live" ? (
            unlock ? (
              <Login
                page="admin"
                send={send}
                busy={busy}
                cancel={() => {
                  setUnlock(false);
                  N("");
                }}
              />
            ) : (
              <Board {...{ m, time }} />
            )
          ) : m.role === "guest" ? (
            <Login {...{ page, send, busy }} />
          ) : page === "verkauf" ? (
            <Seller
              key={m.event + m.counterId}
              {...{ m, send, busy, time, online }}
            />
          ) : (
            <Admin key={m.event} {...{ m, send, busy }} />
          ))}
      </div>
    </Language.Provider>
  );
}
