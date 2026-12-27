# DrinkXchange

**[English guide](README.en.md) · [Versionsbeschreibung](RELEASE.md) · [GitHub](https://github.com/SawellD/DrinkXchange)**

DrinkXchange ist eine Getränkebörse für Veranstaltungen. Gäste verfolgen Preise auf einem Bildschirm oder ihrem Handy. Die Theken buchen Verkäufe im Browser. Alle Geräte verwenden denselben Server und dieselbe SQLite-Datenbank.

## Live-Anzeige wach halten

Über HTTPS oder localhost fordert die sichtbare Live-Seite automatisch eine Bildschirmsperre gegen Standby an. Die grüne Sonne bestätigt, dass sie aktiv ist. Antippen schaltet sie für diese Ansicht aus oder wieder ein. Beim Tabwechsel gibt die Seite die Sperre frei und fordert sie bei Rückkehr erneut an. Eine blasse Sonne erlaubt einen neuen Versuch, etwa nach dem Energiesparmodus. Beim Warndreieck zeigt ein Klick den Grund an. Bei einer öffentlichen HTTP-Adresse kannst du am Windows-PC alternativ [PowerToys Awake](https://learn.microsoft.com/de-de/windows/powertoys/awake) mit eingeschaltetem Bildschirm nutzen. Prüfe den Abschalttimer des Beamers separat.

## In wenigen Minuten starten

Für den lokalen Betrieb brauchst du **Node.js 24** mit npm. Unter Windows kannst du **DrinkXchange-Start.cmd** doppelt anklicken. Beim ersten Start lädt das Skript die Abhängigkeiten und baut die App. Lass das Fenster während der Veranstaltung offen.

Alternativ im Projektordner ausführen.

```sh
npm ci --ignore-scripts
npm run build
npm start
```

| Seite | Lokaler Aufruf | Zugang |
| --- | --- | --- |
| Verwaltung | [Einstellungen](http://localhost:3070/admin) | Admin-PIN |
| Kasse | [Verkauf](http://localhost:3070/verkauf) | Theken-PIN, persönlicher QR-Code oder Admin-PIN |
| Beamer und Gäste | [Live-Börse](http://localhost:3070/live) | Öffentlich, ohne Menü oder Verkaufszahlen |

Auf der Live-Seite öffnet ein Doppelklick oder Doppeltipp auf den Blitz oben links die Admin-PIN-Eingabe. Ein einzelner Klick öffnet kein Menü. Mit „Zurück“ kehrst du zur Börse zurück.

**Die Standard-Admin-PIN ist `333333`.** Ändere sie vor der Freigabe unter **Einstellungen → System → Admin-PIN ändern**. Gib die aktuelle und zweimal die neue sechsstellige PIN ein. Die neue PIN darf keiner Theke gehören. Andere Admin-Geräte werden abgemeldet. Die PIN bleibt bei Neustart, Wiederherstellung und Zurücksetzen erhalten.

Unter **System → Sprache / Language** wählst du Deutsch oder Englisch für alle Geräte. Eigene Getränkenamen und Veranstaltungstexte bleiben erhalten.

## Erste Veranstaltung

1. **Getränke & Preise** öffnen, Getränke anlegen und speichern. „Aktiv“ schaltet den Verkauf frei. „Crash“ aktiviert die Teilnahme an Angeboten. Für ganze Marken oder Tokens null Nachkommastellen wählen.
2. Unter **Theken** je Zugang einen Namen und eine eindeutige PIN mit 4 bis 8 Ziffern vergeben. Eine Theke entspricht einem Verkäufer. PIN und QR-Code erlauben parallele Anmeldungen. Deaktivieren meldet alle Geräte der Theke ab und entwertet den QR-Code. Nach dem Reaktivieren gilt die alte PIN, der QR-Code wird neu erzeugt. Eine Sitzung dauert maximal zwölf Stunden.
3. **Design** und **Show** für Farben, Indikator, Logo, Lauftext, Begrüßung und Abschied anpassen. Der Regeltext folgt der Rundenlänge und dem gewählten Indikator.
4. Unter **Zeitplan** Name, Einlass, Börsenstart und Börsenende eintragen. Das Datum bei einem Ende nach Mitternacht auf den Folgetag stellen. Die Uhrzeiten folgen der Zeitzone des Eingabegeräts. Ab Einlass läuft der Countdown. Beim Start wird die bisherige Veranstaltung archiviert und die erste Runde beginnt bei null. Alternativ „Sofortstart“ wählen.
5. Unter **Steuerung → QR-Code für Gäste** die vom Handy erreichbare Serveradresse wählen und den QR-Code als PNG speichern. Im lokalen WLAN beispielsweise `http://192.168.1.50:3070` durch die Adresse des eigenen Rechners ersetzen. Bei externer Bereitstellung die öffentliche HTTPS-Adresse eintragen. Nur den Gäste-Code aushängen. Der Theken-Code erlaubt Buchungen.

Eine neue Installation startet leer. **Steuerung → Test neu starten** lädt auf Wunsch Beispieldaten. Der Test archiviert eine laufende Veranstaltung.

## Ablauf und Korrekturen

Unter **Steuerung → Verfügbarkeit** kannst du während der Veranstaltung Getränke für alle Theken als ausverkauft markieren und wieder freigeben. Der Status sperrt neue Verkäufe und Angebote. Ein laufendes Angebot dieses Getränks endet sofort. Gebuchte Verkäufe bleiben erhalten. Beim nächsten Veranstaltungsstart sind alle aktiven Getränke wieder verfügbar.

Die Live-Seite nutzt Server-Sent Events. Ohne Streaming wechselt sie automatisch zu regelmäßigen Abfragen. Countdown und Preiswechsel kannst du unter **Show → Vorschau** testen.

Standardmäßig wird alle 30 Minuten das am seltensten verkaufte teilnehmende Getränk für 10 Minuten günstiger. Bei Gleichstand wird das Getränk bevorzugt, dessen letztes Angebot am längsten zurückliegt. Bei weiterem Gleichstand entscheidet das Los. Ohne Verkäufe gibt es kein Angebot. Automatische Angebote müssen bis zum Börsenende vollständig auslaufen können.

Bei einem Start um 20 Uhr und Ende um 2 Uhr ist die erste Auswertung um 20:30 Uhr und die letzte um 1:30 Uhr. Nach dem letzten Angebot erscheint der Abschiedstext. An den Theken kann weiter zu Normalpreisen verkauft werden.

Die Theke kann eigene Buchungen der aktuellen Runde korrigieren oder stornieren. Admins können unter **Theken → Buchungen** auch frühere Runden der aktuellen Veranstaltung bearbeiten. Der ursprüngliche Stückpreis bleibt erhalten. Unter **Statistik** stehen Verkaufszahlen und CSV-Export bereit.

## Docker Compose und Portainer

Für einen Linux-Server mit Docker Engine und Compose im ausgecheckten Projektordner ausführen.

```sh
docker compose up -d --build
docker compose ps
docker compose logs -f drinkxchange
```

Docker verwendet **Port 3000**. Die Verwaltung liegt unter `http://SERVER:3000/admin`. Der Container baut das Projekt aus dem Quellcode. Das benannte Volume `drinkxchange_data` hält die Daten über Neustarts und Containerwechsel hinweg. `docker compose down` stoppt den Stack. Die Option `-v` löscht auch das Volume.

### Portainer auf einem Docker-Standalone-Host

Sobald das Repository online ist, in **Stacks → Add stack → Repository** folgende Werte eintragen.

| Feld | Wert |
| --- | --- |
| Name | `drinkxchange` |
| Repository URL | `https://github.com/SawellD/DrinkXchange` |
| Repository reference | `refs/heads/main` bei Hauptbranch main |
| Compose path | `docker-compose.yml` |
| Umgebungsvariable | `DX_ADMIN_PIN` als eigene sechsstellige Start-PIN |

**Deploy the stack** wählen. Der Build benötigt den Inhalt des Repositorys. Bei einem privaten Repository muss Portainer dafür Leserechte haben. Der Stack setzt einen Host voraus, der lokale Compose-Builds unterstützt.

Für den Cloudbetrieb vor der ersten Freigabe eine eigene Start-PIN über `DX_ADMIN_PIN` setzen. Diese Variable gilt nur beim ersten Einrichten des Admin-Zugangs. Danach die PIN in der App ändern. Für Oracle Cloud den Zugriff auf Port 3000 zunächst auf die eigene IP beschränken und für den öffentlichen Betrieb HTTPS über einen Reverse Proxy verwenden. Der App-Server selbst spricht HTTP. Eine Instanz pro Datenbank betreiben.

## Sicherung und Updates

- **Sicherungen** enthält automatische Kopien im Abstand von 15 Minuten, maximal 96 automatische Stände. Manuelle Sicherungen bleiben bis zum Löschen. Wiederherstellen ersetzt die Veranstaltungsdaten und erstellt vorher eine zusätzliche Kopie.
- Sicherungen enthalten keine PINs, Thekenzugänge oder Sitzungen. Für einen vollständigen Umzug den Server stoppen und **den gesamten Ordner `database/v2/`** einschließlich `counter.key` bzw. das gesamte Docker-Volume sichern. Bewahre die Kopie geschützt auf.
- Das Löschen einer Theke entfernt den Zugang. Bereits gebuchte Umsätze bleiben erhalten. **Sicherungen → Auf leere Grundversion zurücksetzen** löscht Veranstaltungen, Buchungen, Theken und Einstellungen nach Eingabe von `LEEREN`. Admin-PIN und vorhandene Sicherungen bleiben erhalten.
- Vor Updates Daten sichern. Lokal den Server stoppen, den Code aktualisieren und die drei Befehle aus dem Schnellstart erneut ausführen. Docker mit demselben Stacknamen und Volume neu bauen. Lokale Daten werden nicht automatisch nach Docker übernommen.

## Projektstruktur

| Pfad | Inhalt |
| --- | --- |
| `src/pages/` | Seiten und API |
| `src/components/` | Bedienoberflächen und Anzeigen |
| `src/lib/` | Börsenlogik, Zugänge, Sicherungen und Übersetzungen |
| `src/styles/` | Layout und Farbdesigns |
| `tests/` | Automatisierte Tests |
| `database/v2/` | Lokale Laufzeitdaten, von Git und Docker-Build ausgeschlossen |

Für die Entwicklung `npm run dev` verwenden. `npm test` prüft die Anwendungslogik, `npm run build` erstellt die Produktionsversion. Entwicklung und Produktionsserver verwenden lokal denselben Port 3070.
