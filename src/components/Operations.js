import { useText } from "../lib/i18n";
import { useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { QrCode, Trash2, Download, RotateCcw } from "lucide-react";
import { startLabel } from "./EventControls";
export function Backups({ m, busy, action }) {
  const tr = useText();

  return (
    <>
      <section className="panel">
        <h2>{tr("Veranstaltungsarchiv")}</h2>
        {!m.admin.archive.length && (
          <p>{tr("Noch keine abgeschlossenen Veranstaltungen.")}</p>
        )}
        {m.admin.archive.map((a) => (
          <div key={a.id} className="device line">
            <span>
              {a.title} · {new Date(a.started).toLocaleString(tr("de-DE"))}
            </span>
            <button
              className="remove-data"
              disabled={busy}
              onClick={() =>
                confirm(
                  tr(
                    "„{name}“ vom {date} mit allen zugehörigen Buchungen und Angeboten endgültig löschen?",
                    {
                      name: a.title,
                      date: new Date(a.started).toLocaleString(tr("de-DE")),
                    },
                  ),
                ) && action("deleteArchive", { id: a.id })
              }
            >
              <Trash2 />
              {tr("Löschen")}
            </button>
          </div>
        ))}
        <details className="clear-market">
          <summary>{tr("Auf leere Grundversion zurücksetzen")}</summary>
          <p>
            {tr(
              "Entfernt alle Veranstaltungen, Buchungen, Theken samt Zugängen, Getränke, Zeitpläne und Designs. Die Admin-PIN und vorhandene Sicherungen bleiben erhalten. Sicherungen enthalten keine Thekenzugänge.",
            )}
          </p>
          <form
            className="actions"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              if (
                await action("clearMarket", {
                  confirm:
                    form.elements.confirm.value === tr("LEEREN")
                      ? "LEEREN"
                      : "",
                })
              )
                form.reset();
            }}
          >
            <label>
              {tr("Zur Bestätigung LEEREN eingeben")}
              <input
                required
                name="confirm"
                pattern={tr("LEEREN")}
                autoComplete="off"
              />
            </label>
            <button className="remove-data" disabled={busy}>
              <Trash2 />
              {tr("Grundversion herstellen")}
            </button>
          </form>
        </details>
      </section>
      <section className="panel">
        <h2>{tr("Datensicherung")}</h2>
        <p>
          {tr(
            "Alle 15 Minuten sichert der Server die Veranstaltungsdaten, Preise und Einstellungen. Die letzten 96 automatischen Sicherungen bleiben erhalten. Manuelle Sicherungen bleiben bis zum Löschen gespeichert.",
          )}
        </p>
        <p>
          {tr(
            "Vor dem Wiederherstellen wird der aktuelle Stand gesichert. Eine Wiederherstellung ersetzt alle Veranstaltungsdaten. PINs und Anmeldungen bleiben unverändert.",
          )}
        </p>
        {m.admin.backupError && <p role="alert">{tr(m.admin.backupError)}</p>}
        <button
          className="primary"
          disabled={busy}
          onClick={() => action("backup")}
        >
          {tr("Jetzt sichern")}
        </button>
        {m.admin.backups.map((file) => (
          <div key={file} className="device line">
            <span>
              {new Date(+file.slice(0, 13)).toLocaleString(tr("de-DE"))} ·{" "}
              {file.includes("auto")
                ? tr("Automatisch")
                : file.includes("manual")
                  ? tr("Manuell")
                  : tr("Vor Wiederherstellung")}
            </span>
            <div className="actions">
              <a
                href={"/api/market?page=admin&backup=" + file}
                title={tr("Herunterladen")}
              >
                <Download />
              </a>
              <button
                disabled={busy}
                onClick={() =>
                  confirm(
                    tr(
                      "Alle Veranstaltungen durch die Sicherung vom {date} ersetzen?",
                      {
                        date: new Date(+file.slice(0, 13)).toLocaleString(
                          tr("de-DE"),
                        ),
                      },
                    ),
                  ) && action("restore", { file })
                }
              >
                <RotateCcw />
                {tr("Wiederherstellen")}
              </button>
              <button
                disabled={busy}
                className="remove-data"
                onClick={() =>
                  confirm(
                    tr("Sicherung vom") +
                      " " +
                      new Date(+file.slice(0, 13)).toLocaleString(tr("de-DE")) +
                      " " +
                      tr("endgültig löschen?"),
                  ) && action("deleteBackup", { file })
                }
              >
                <Trash2 />
                {tr("Löschen")}
              </button>
            </div>
          </div>
        ))}
      </section>
    </>
  );
}

export function GuestCode({ m }) {
  const tr = useText();

  const ref = useRef(null);
  const [address, setAddress] = useState(() =>
    ["localhost", "127.0.0.1"].includes(location.hostname) &&
    m.admin.addresses.length
      ? "http://" + m.admin.addresses[0] + ":" + location.port
      : location.origin,
  );
  const url = /^https?:\/\/[a-zA-Z0-9.\-:]{1,200}\/?$/.test(address)
    ? address.replace(/\/$/, "") + "/live"
    : "";
  function save() {
    const a = document.createElement("a");
    a.download = tr("DrinkXchange-Gaeste.png");
    a.href = ref.current.toDataURL();
    a.click();
  }
  return (
    <details className="guest-code">
      <summary>
        <QrCode /> {tr("QR-Code für Gäste")}
      </summary>
      <div className="qr">
        <div>
          <p>
            {tr(
              "Öffnet nur die Live-Börse. Im Veranstaltungs-WLAN die erreichbare Adresse des Servers auswählen.",
            )}
          </p>
          <label>
            {tr("Serveradresse")}
            <input
              list="guest-addresses"
              type="url"
              value={address}
              onChange={(e) => setAddress(e.target.value.trim())}
            />
          </label>
          <datalist id="guest-addresses">
            {m.admin.addresses.map((ip) => (
              <option key={ip} value={"http://" + ip + ":" + location.port} />
            ))}
          </datalist>
          <p>{url || tr("Bitte eine gültige Serveradresse eintragen.")}</p>
          <button disabled={!url} onClick={save}>
            <Download /> {tr("Als PNG speichern")}
          </button>
        </div>
        {url && (
          <QRCodeCanvas
            ref={ref}
            value={url}
            size={768}
            style={{ width: 210, height: 210, maxWidth: "100%" }}
            marginSize={4}
            level="M"
            title={tr("Live-Börse für Gäste")}
          />
        )}
      </div>
    </details>
  );
}

export function SystemSettings({ m, busy, action }) {
  const tr = useText();

  const [error, setError] = useState("");
  const fields = [
    ["current", tr("Aktuelle Admin-PIN")],
    ["next", tr("Neue Admin-PIN")],
    ["repeat", tr("Neue PIN wiederholen")],
  ];
  async function change(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const { current, next, repeat } = Object.fromEntries(new FormData(form));
    if (next !== repeat)
      return setError(tr("Die neuen PINs stimmen nicht überein."));
    setError("");
    if (await action("adminPin", { current, next })) form.reset();
  }
  return (
    <>
      <section className="panel">
        <h2>Sprache / Language</h2>
        <p>
          {tr(
            "Die Auswahl gilt für alle Geräte. Eigene Texte bleiben erhalten.",
          )}
        </p>
        <div className="actions">
          {[
            ["de", "Deutsch"],
            ["en", "English"],
          ].map(([language, label]) => (
            <button
              key={language}
              disabled={busy}
              className={m.language === language ? "selected" : ""}
              aria-pressed={m.language === language}
              onClick={() => action("language", { language })}
            >
              {label}
            </button>
          ))}
        </div>
      </section>
      <form onSubmit={change} className="panel">
        <h2>{tr("Admin-PIN ändern")}</h2>
        {m.admin.defaultPin && (
          <p role="alert">
            {tr(
              "Die Standard-PIN ist aktiv. Bitte vor dem öffentlichen Betrieb ändern.",
            )}
          </p>
        )}
        <p>{tr("Sechs Ziffern. Andere Admin-Geräte werden abgemeldet.")}</p>
        <div className="plan-fields">
          {fields.map(([name, label]) => (
            <label key={name}>
              {label}
              <input
                type="password"
                name={name}
                required
                autoComplete={
                  name === "current" ? "current-password" : "new-password"
                }
                pattern="[0-9]{6}"
                inputMode="numeric"
                minLength={6}
                maxLength={6}
              />
            </label>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="primary">
          {tr("PIN speichern")}
        </button>
      </form>
    </>
  );
}
