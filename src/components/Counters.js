import { useText } from "../lib/i18n";
import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Trash2,
  Pencil,
  Plus,
  QrCode,
  ReceiptText,
  Check,
  Undo2,
  X,
  ChevronDown,
  Power,
  Store,
} from "lucide-react";

export function Receipts({ rows, send, m, money, disabled }) {
  const tr = useText();

  const [edit, E] = useState(null);
  return (
    <div className="receipts">
      {!rows.length && <p>{tr("Noch keine Buchungen.")}</p>}
      {rows.map((r) => (
        <article className="order" key={r.id}>
          <div className="order-head">
            <time>{new Date(r.t).toLocaleTimeString(tr("de-DE"))}</time>
            <b>
              {r.void
                ? tr("Storniert")
                : money(
                    r.items.reduce((s, d) => s + d.price * d.n, 0),
                    m,
                  )}
            </b>
          </div>
          {edit?.id === r.id ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const counts = Array.from(
                  new FormData(e.target).values(),
                  Number,
                );
                if (
                  await send(
                    {
                      action: "correct",
                      id: r.id,
                      counts,
                      previous: edit.previous,
                    },
                    tr("Buchung korrigiert"),
                  )
                )
                  E(null);
              }}
            >
              {r.items.map((d, i) => (
                <label className="order-edit" key={i}>
                  {d.name}
                  <input
                    type="number"
                    inputMode="numeric"
                    name={String(i)}
                    min={0}
                    max={999}
                    required
                    defaultValue={d.n}
                  />
                </label>
              ))}
              <div className="actions">
                <button
                  type="submit"
                  className="primary"
                  disabled={disabled || !r.allowed}
                >
                  {tr("Speichern")}
                </button>
                <button type="button" onClick={() => E(null)}>
                  {tr("Abbrechen")}
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="items">
                {r.items.map((d) => d.n + " × " + d.name).join(" · ")}
              </div>
              {r.allowed && !r.void ? (
                <div className="order-actions">
                  <button
                    disabled={disabled}
                    onClick={() =>
                      E({ id: r.id, previous: r.items.map((d) => d.n) })
                    }
                  >
                    <Pencil />
                    {tr("Korrigieren")}
                  </button>
                  <button
                    disabled={disabled}
                    onClick={() =>
                      confirm(tr("Diese Buchung vollständig stornieren?")) &&
                      send({ action: "undo", id: r.id }, tr("Storniert"))
                    }
                  >
                    <Undo2 />
                    {tr("Stornieren")}
                  </button>
                </div>
              ) : null}
            </>
          )}
        </article>
      ))}
    </div>
  );
}

function AccountForm({ counter, send, busy, close }) {
  const tr = useText();

  return (
    <form
      className="account-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        if (
          await send(
            {
              action: "counter",
              id: counter?.id,
              name: data.get("name"),
              pin: data.get("pin"),
            },
            tr("Theke gespeichert"),
          )
        )
          close();
      }}
    >
      <label>
        Name
        <input
          name="name"
          required
          maxLength={40}
          placeholder={tr("z. B. Verkäufer 1")}
          defaultValue={counter?.name}
        />
      </label>
      <label>
        {counter?.configured
          ? tr("Neue PIN (optional)")
          : tr("Persönliche PIN")}
        <input
          name="pin"
          type="password"
          autoComplete="new-password"
          pattern="[0-9]{4,8}"
          maxLength={8}
          inputMode="numeric"
          required={!counter?.configured}
          placeholder={tr("4–8 Ziffern")}
        />
      </label>
      <div className="actions">
        <button disabled={busy} className="primary">
          <Check />
          {tr("Speichern")}
        </button>
        <button type="button" onClick={close}>
          {tr("Abbrechen")}
        </button>
      </div>
    </form>
  );
}

export function Counters({ m, busy, send, money }) {
  const tr = useText();

  const [open, O] = useState(null),
    [ticket, T] = useState(null),
    [page, P] = useState(0);
  const [address, A] = useState(() =>
    ["localhost", "127.0.0.1"].includes(location.hostname) &&
    m.admin.addresses.length
      ? "http://" + m.admin.addresses[0] + ":" + location.port
      : location.origin,
  );
  const close = () => {
    O(null);
    T(null);
    P(0);
  };
  const toggle = (id, mode) => {
    close();
    if (open?.id !== id || open?.mode !== mode) O({ id, mode });
  };
  async function qr(c) {
    const result = await send({ action: "ticket", id: c.id });
    if (result?.ticket) {
      T(result.ticket);
      O({ id: c.id, mode: "code" });
    }
  }
  const active = m.admin.counters.filter((c) => !c.legacy);
  const past = m.admin.counters.filter((c) => c.legacy);
  return (
    <>
      <section className="panel counters">
        <div className="counter-heading">
          <div>
            <h2>{tr("Theken")}</h2>
            <p>
              {tr("Pro Theke ein Name, eine PIN und ein eigener QR-Zugang.")}
            </p>
          </div>
          <button className="primary" onClick={() => toggle("new", "form")}>
            <Plus />
            {tr("Theke anlegen")}
          </button>
        </div>
        {open?.id === "new" && <AccountForm {...{ busy, send, close }} />}
        {[...active, ...past].map((c) => {
          const mode = open?.id === c.id ? open.mode : null;
          const live = c.enabled && m.serverTime - c.seen < 20000;

          const pages = Math.max(1, Math.ceil(c.orders.length / 10)),
            idx = Math.min(page, pages - 1);
          return (
            <article className="counter" key={c.id}>
              <div className="counter-name">
                <span className="avatar">
                  <Store />
                </span>
                <div>
                  <h3>{c.name}</h3>
                  <span className={live ? "connected" : ""}>
                    {c.legacy
                      ? tr("Frühere Buchungen")
                      : !c.configured
                        ? tr("PIN fehlt")
                        : !c.enabled
                          ? tr("Deaktiviert")
                          : live
                            ? "● Online"
                            : c.seen
                              ? tr("Zuletzt") +
                                " " +
                                new Date(c.seen).toLocaleString(tr("de-DE"))
                              : tr("Bereit")}
                  </span>
                </div>
                <div className="counter-total">
                  <b>{money(c.income, m)}</b>
                  <span>
                    {c.qty} {tr("Getränke")}
                  </span>
                </div>
              </div>
              <div className="counter-buttons">
                <button
                  onClick={() => toggle(c.id, "orders")}
                  aria-expanded={mode === "orders"}
                >
                  <ReceiptText />
                  {tr("Buchungen (")}
                  {c.orders.length})
                </button>
                {!c.legacy && (
                  <>
                    <button onClick={() => toggle(c.id, "form")}>
                      <Pencil />
                      {c.configured ? tr("Bearbeiten") : tr("PIN setzen")}
                    </button>
                    {!!c.enabled && (
                      <button
                        disabled={busy}
                        onClick={() => (mode === "code" ? close() : qr(c))}
                      >
                        <QrCode />
                        {tr("QR-Code")}
                      </button>
                    )}
                    {!!c.configured && (
                      <button
                        disabled={busy}
                        onClick={async () => {
                          if (
                            (!c.enabled ||
                              confirm(
                                tr(
                                  "Theke deaktivieren und alle zugehörigen Geräte abmelden?",
                                ),
                              )) &&
                            (await send(
                              {
                                action: "toggleCounter",
                                id: c.id,
                                enabled: !c.enabled,
                              },
                              tr("Gespeichert"),
                            ))
                          )
                            close();
                        }}
                      >
                        <Power />
                        {c.enabled ? tr("Deaktivieren") : tr("Aktivieren")}
                      </button>
                    )}
                    <button
                      className="remove-data"
                      disabled={busy}
                      onClick={async () => {
                        if (
                          confirm(
                            tr("Theke „") +
                              c.name +
                              tr(
                                "“ löschen und alle Geräte abmelden? PIN und QR-Code verfallen. Bisherige Buchungen bleiben erhalten.",
                              ),
                          ) &&
                          (await send(
                            { action: "deleteCounter", id: c.id },
                            tr("Theke gelöscht"),
                          ))
                        )
                          close();
                      }}
                    >
                      <Trash2 />
                      {tr("Löschen")}
                    </button>
                  </>
                )}
              </div>
              {mode === "form" && (
                <AccountForm {...{ busy, send, close, counter: c }} />
              )}
              {mode === "code" && !!c.enabled && ticket && (
                <div className="qr qr-access">
                  <div>
                    <h3>{tr("Mit der Handykamera scannen")}</h3>
                    <p>
                      {tr(
                        "Für beliebig viele Anmeldungen bis zur Deaktivierung gültig. Nur an diese Theke weitergeben.",
                      )}
                    </p>
                    <label>
                      {tr("Server im WLAN")}
                      <input
                        value={address}
                        list="stations"
                        onChange={(e) => A(e.target.value)}
                      />
                    </label>
                    <datalist id="stations">
                      {m.admin.addresses.map((ip) => (
                        <option
                          key={ip}
                          value={"http://" + ip + ":" + location.port}
                        />
                      ))}
                    </datalist>
                    <div className="actions">
                      <button onClick={close}>{tr("Schließen")}</button>
                    </div>
                  </div>
                  {c.enabled === 1 &&
                    /^https?:\/\/[a-zA-Z0-9.\-:]{1,200}\/?$/.test(address) && (
                      <div>
                        <QRCodeSVG
                          marginSize={4}
                          size={210}
                          value={
                            address.replace(/\/$/, "") +
                            "/verkauf#login=" +
                            ticket.code
                          }
                        />
                      </div>
                    )}
                </div>
              )}
              {mode === "orders" && (
                <>
                  <Receipts
                    rows={c.orders
                      .slice(idx * 10, idx * 10 + 10)
                      .map((r) => ({ ...r, allowed: !r.void }))}
                    {...{ send, m, money }}
                    disabled={busy}
                  />
                  {pages > 1 && (
                    <div className="actions">
                      <button disabled={!idx} onClick={() => P(idx - 1)}>
                        {tr("Zurück")}
                      </button>
                      {idx + 1} / {pages}
                      <button
                        disabled={idx + 1 >= pages}
                        onClick={() => P(idx + 1)}
                      >
                        {tr("Weiter")}
                      </button>
                    </div>
                  )}
                </>
              )}
            </article>
          );
        })}
      </section>
    </>
  );
}
