# Mitwirken

Danke für dein Interesse an Termin-Concierge! Projektsprache im Code, in Kommentaren, Commits und in der Dokumentation ist **Deutsch**.

## Ausrichtung

Neue Funktionen und Änderungen messen wir an vier Grundsätzen (siehe auch [Wofür die App da ist](docs-site/src/content/docs/erste-schritte/idee.md)):

1. **Kein zentraler Dienst.** Jeder Betrieb hat seine eigene Installation im eigenen Cloudflare-Konto (ein Worker + ein Durable Object mit SQLite im kostenlosen Tarif).
2. **Kein CRM.** Gespeichert wird nur, was für den Termin nötig ist, mit festen Löschfristen ([Datenschutz](docs-site/src/content/docs/betrieb/datenschutz.md)).
3. **Keine Pflicht zu Drittdiensten.** Kein Kundenkonto, kein Pflicht-Zahlungsdienst, kein Pflicht-Nachrichtendienst.
4. **Ruhige, verständliche Oberfläche.** Jede Ansicht beantwortet eine klare Frage auf einen Blick, für Inhaber ohne technischen Hintergrund ebenso wie für Kunden am Handy.

Wenn du unsicher bist, ob eine größere Änderung dazu passt, eröffne gern zuerst ein kurzes Issue.

## Drei feste Regeln im Server (`src/salon/`)

Den Überblick über alle Module findest du unter [Architektur](docs-site/src/content/docs/betrieb/architektur.md). Überall im Durable Object gelten:

1. **Zwischen dem letzten Prüfen und dem Eintragen steht kein `await`.** Nur so sind Doppelbuchungen ausgeschlossen.
2. **In die Datenbank geht es nur über `salon.speicher`.** Er ver- und entschlüsselt Kundendaten über `src/tresor.js`. SQL kann nicht in verschlüsselte Felder schauen.
3. **Nach einer Änderung folgt `salon.changed()`.** Bei Aktionen unter `src/salon/aktionen/` passiert das automatisch.

Außerdem:
- **Nie ändern:** `migrations`, `class_name` und `idFromName('salon')` in `wrangler.jsonc` / `src/worker.js` — sonst verliert eine bestehende Installation alle Daten.
- **Neue Tabellen** gehören in `src/salon/tabellen.js` (daraus entstehen Anlegen, Sicherung, Wiederherstellung und Schlüsselwechsel) und zum Löschen auf Wunsch zusätzlich in `spurenVon()` sowie `kundeLoeschen()` in `src/salon/loeschen.js`.
- **Alte Bestände:** `test/bestand/` prüft, dass aktuelle Versionen bestehende Datenbanken unverändert lesen können. Dateien dort nie abändern.
- **Terminzustände:** Gruppen wie `IM_KALENDER` oder `BELEGT` aus `gemeinsam/zustand.js` verwenden statt eigene Listen zu schreiben.

## Bauen, Formatieren und Testen

Voraussetzung ist **Node.js 22** oder neuer (sowie Google Chrome oder einmalig `npx playwright install chromium` für den Browsertest).

```sh
npm ci
npm run bauen         # baut oberflaeche/ nach public/
npm run doku          # baut docs-site/ nach public/docs/
npm run formatieren   # formatiert den gesamten Code mit Prettier
npm test              # prüft Format, oxlint, Logik, Altbestand, Doku, Server und Oberfläche
```

**Warum ist `public/` eingecheckt?** Betriebe installieren und aktualisieren die App direkt aus dem Repository bzw. ZIP ohne eigenen Build-Schritt (`npm ci --omit=dev`). Deshalb:

- Nach Änderungen an `oberflaeche/` oder `gemeinsam/` immer `npm run bauen` ausführen und `public/` mit einchecken.
- Nach Änderungen an `docs-site/` (auch bei Textkorrekturen) immer `npm run doku` ausführen und `public/docs/` mit einchecken.
- In React-Komponenten stehen alle Hooks vor dem ersten `return` (`test/code.test.mjs` prüft das zusammen mit Zyklen und unbenutzten Namen über `oxlint`).

## Pull Requests

- Keine echten Namen, Domains, Telefonnummern oder Schlüssel in Code, Tests, Screenshots oder Dokumentation aufnehmen.
- Ändert sich Verhalten für Betriebe oder Kunden, im selben Pull Request die passende Seite unter `docs-site/src/content/docs/` anpassen.
- Vor dem Einreichen `npm run formatieren` und `npm test` durchlaufen lassen; GitHub Actions führt dieselben Prüfungen aus.
