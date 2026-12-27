# DrinkXchange 2.1.0

Die Live-Börse verteilt Änderungen über einen gemeinsamen Datenstrom. Der neue Countdown zeigt die letzten zehn Sekunden als Ring. Beim Crash erscheinen Getränk und Preiswechsel, danach zeigt ein Balken die verbleibende Angebotszeit. Unter **Steuerung → Verfügbarkeit** können Admins Getränke für alle Theken als ausverkauft markieren. Der Status endet mit der Veranstaltung. Die Live-Seite hält unterstützte Bildschirme über HTTPS oder localhost wach.

Für das Update den bestehenden Git-Stack in Portainer über **Pull and redeploy** aktualisieren. Compose baut das Image neu. Das bisherige Volume und Port 3000 bleiben erhalten. Geöffnete Seiten einmal neu laden.

## English

The live board now streams shared updates. A ten-second countdown ring leads into the drink and price reveal, followed by a time bar. Admins can mark drinks sold out across all counters for the current event. The live page requests a screen wake lock over HTTPS or localhost.

Use **Pull and redeploy** on the existing Portainer Git stack. Compose rebuilds the image with the same volume and port 3000. Reload open pages once.

# DrinkXchange 2.0.1

Dieses Wartungsupdate aktualisiert die Pakete zu allen 20 gemeldeten Dependabot-Hinweisen. Next.js 16.5.3, React und React DOM 19.3.1, sharp 0.35.6, source-map-js 1.3.0 und semver 7.8.6 sind im Lockfile festgelegt. Die lokale Installation verwendet die mitgelieferten SQLite-Binärdateien. Ein Doppelklick oder Doppeltipp auf den Blitz der Live-Seite öffnet die Admin-PIN-Eingabe.

Nach dem Update die Abhängigkeiten installieren, die App neu bauen und den Server neu starten. Für Docker das Image neu bauen und den Container mit dem bisherigen Volume ersetzen.

## English

This maintenance release updates the dependencies covered by all 20 reported Dependabot alerts. The lockfile pins Next.js 16.5.3, React and React DOM 19.3.1, sharp 0.35.6, source-map-js 1.3.0 and semver 7.8.6. Local installations use the bundled SQLite binaries. Double-click or double-tap the lightning bolt on the live board to open the admin PIN prompt.

Reinstall dependencies, rebuild the app and restart the server. For Docker, rebuild the image and replace the container using the existing volume.

# DrinkXchange 2.0

DrinkXchange 2.0 bringt die Getränkebörse auf Beamer und Smartphones. Die Live-Ansicht erklärt den Preissturz, passt sich der Getränkeliste an und ist per Gäste-QR-Code erreichbar. Veranstalter planen Einlass, Börsenstart und Ende. Die App berechnet die Runden automatisch. Neu sind außerdem individuelle Thekenzugänge, Buchungskorrekturen, Statistiken, Sicherungen und eine deutsch-englische Oberfläche. Die Admin-PIN lässt sich in den Einstellungen ändern.

## English

DrinkXchange 2.0 brings the drinks exchange to projectors and phones. Guests scan a QR code to follow prices and learn how offers work. The app fits the drink list to the screen and calculates rounds from the event schedule. This release adds individual counter logins, sales corrections, statistics, backups, German and English interfaces and an editable admin PIN.
