---
title: Architektur
description: Aufbau der App, warum sie so gebaut ist, und Ordner im Repository.
---

Jeder Betrieb hat seine eigene Installation in seinem eigenen Cloudflare-Konto.

<ol class="flow-diagram">
  <li>Browser</li>
  <li>Cloudflare Worker</li>
  <li>Durable Object mit SQLite</li>
</ol>

| Teil | Aufgabe |
| --- | --- |
| Statische Dateien (`public/`) | Kundenseite, Verwaltung und diese Dokumentation. Cloudflare liefert sie direkt aus. |
| Worker (`src/worker.js`) | Nimmt `/api/*` und `/kalender/*` an und reicht sie weiter. |
| Durable Object (`src/salon.js`, `src/salon/`) | Genau eine Instanz mit allen Regeln und Daten, Speicherort EU. |

## Warum so

Die Entscheidung: ein eigenes Cloudflare-Konto je Betrieb, darin ein Worker und ein Durable Object mit SQLite.

| Dafür spricht | Was es dich kostet |
| --- | --- |
| **Getrennte Daten.** Kein Betrieb liegt mit einem anderen in derselben Datenbank. | **Updates je Installation.** Jeder Betrieb spielt [neue Versionen](/docs/betrieb/aktualisieren/) selbst ein. |
| **Keine Doppelbuchung.** Prüfen und Eintragen passieren an einer Stelle. | **Wiederherstellung je Installation.** Niemand sichert zentral mit. Den [Schlüssel](/docs/betrieb/sicherheit/#schlüssel-sichern) hebst du selbst auf, und die [Sicherung](/docs/betrieb/wiederherstellen/) lädst du selbst herunter. |
| **Wenig Betrieb.** Kein Server, keine eigene Datenbank, nichts zu warten. | **Abhängig von Cloudflare.** Fällt Cloudflare aus, geht die App nicht. Ein Wechsel zu einem anderen Anbieter wäre ein Umbau. |
| **Günstig.** Ausgelegt auf den kostenlosen Tarif. | **Feste Grenzen.** Sie stehen unter [Kosten und Grenzen](/docs/betrieb/kosten/). |

Für viele Standorte oder ein großes Team mit eigenen Kalendern ist dieser Aufbau nicht gedacht.

## Warum ein einziges Objekt

Es arbeitet Änderungen nacheinander ab. Zwischen Prüfen und Eintragen liegt keine Pause, deshalb kann dieselbe Zeit nie zweimal vergeben werden. Offene Seiten bekommen jede Änderung sofort über eine WebSocket-Verbindung.

`src/tresor.js` ver- und entschlüsselt die Kundendaten (AES-256-GCM). Gesucht wird über Kennungen mit geheimem Schlüssel (HMAC). Das läuft über `node:crypto` ohne Wartezeit, sonst entstünde beim Buchen doch eine Pause.

Ein Wecker im Objekt räumt abgelaufene Reservierungen auf, verschickt Nachrichten und erledigt täglich um 10 Uhr Erinnerungen und Löschung.

## Aufbau des Servers

`src/salon.js` enthält nur das Objekt selbst: starten, Anfragen annehmen, Wecker, offene Seiten auffrischen. Alles andere steht in `src/salon/`.

| Du suchst | Datei |
| --- | --- |
| Welche Adresse was beantwortet | `adressen.js` |
| Datenbank, Tabellen | `speicher.js`, `tabellen.js` |
| Buchen und der eigene Termin des Kunden | `buchen.js`, `mein-termin.js`, `kundenseite.js` |
| Regeln für jeden Termin, Absagen und Folgetermin, Anzahlung | `termin.js`, `folgetermin.js`, `anzahlung.js` |
| Was der Betrieb tun kann | `aktionen/`, je Thema eine Datei |
| Einstellungen prüfen, Startwerte und Grenzen | `einstellungen.js`, `vorgaben.js` |
| Nachrichten, Versand, Zustellung | `nachrichten.js`, `versand.js`, `zustellung.js`, `kanaele.js` |
| Erinnerungen und tägliches Aufräumen | `wiederkommen.js`, `pflege.js` |
| Texte und Übersetzung | `sprachen.js`, `uebersetzung.js` |
| Anmeldung, Schlüssel, Sicherung, Löschen auf Wunsch | `zugang.js`, `schluessel.js`, `sicherung.js`, `loeschen.js` |

Die Funktionen bekommen das Objekt als ersten Wert, zum Beispiel `buche(salon, …)`. Funktionen ohne diesen Wert rechnen nur.

Drei Regeln gelten überall:

1. **Zwischen dem letzten Prüfen und dem Eintragen steht kein `await`.** Sonst könnte dieselbe Zeit zweimal vergeben werden.
2. **In die Datenbank geht es nur über `salon.speicher`.** Er verschlüsselt Kundendaten beim Schreiben und entschlüsselt sie beim Lesen.
3. **Nach einer Änderung folgt `salon.changed()`.** Das frischt offene Seiten auf, schickt Nachrichten los und stellt den Wecker. Bei Aktionen des Betriebs passiert es von selbst.

## Ordner

| Ordner | Inhalt |
| --- | --- |
| `src/` | Server, E-Mail, WhatsApp, Stripe |
| `src/salon/` | Regeln des Servers, je Thema eine Datei |
| `gemeinsam/` | Zeitlogik (`zeit.js`, `stand.js`, `verfuegbarkeit.js`, `vorschlaege.js`, `eingabe.js`, `kalender-links.js`), Zustände, Kundensuche, Branchenvorlagen und Texte für Browser und Server |
| `oberflaeche/` | Kundenseite (`kunde/`), Verwaltung (`verwaltung/`) und Designs (`designs/`) in React und Tailwind |
| `sprachen/` | Sprachpakete als Markdown |
| `docs-site/` | diese Dokumentation (Astro, Starlight) |
| `public/` | fertig gebautes Ergebnis, nicht von Hand ändern |
| `test/` | Tests mit nachgestellten Diensten (freie lokale Ports) |

## Bauen und testen

```sh
npm ci
npm run bauen     # Oberfläche nach public/
npm run doku      # Dokumentation nach public/docs/
npm run formatieren   # einheitliche Form für den Code
npx playwright install chromium   # einmal, Browser für die Tests
npm test          # Format, Code, Zeitlogik, Dokumentation, Server und Oberfläche
```

`npm run bauen` lässt `public/docs/` stehen. Beide Ergebnisse sind eingecheckt, damit sich die App ohne Bauen installieren lässt.

## Was nie geändert werden darf

`migrations`, `class_name` und der Name des Objekts in `src/worker.js`. Sonst findet die App ihre Daten nicht mehr, und alle Termine sind weg.
