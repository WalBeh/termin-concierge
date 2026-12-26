# Termin-Concierge

**Kunden buchen selbst, du behältst deinen Kalender.**
Kostenlose Open-Source-Terminbuchung für kleine Betriebe — ohne Provision, ohne Kundenkonto, im eigenen Cloudflare-Konto.

[**Webseite**](https://walbeh.github.io/termin-concierge/) · [**Live-Demo ausprobieren**](https://walbeh.github.io/termin-concierge/demo/) · [**Dokumentation**](https://walbeh.github.io/termin-concierge/docs/) · [**Installationsanleitung**](https://walbeh.github.io/termin-concierge/docs/betrieb/installation/)

---

Kunden buchen rund um die Uhr im Browser, der Betrieb verwaltet alles unter `/admin`. Vorlagen gibt es für Friseur und Barbier, Arzt und Therapie, Autowerkstatt, Handwerk und Beratung — oder leer zum Selbstaufbauen. Auch wechselnde Orte und Zeiträume gehen, etwa Unterricht auf Tour ([Angebot nur in einem Zeitraum](https://walbeh.github.io/termin-concierge/docs/einstellungen/angebot/#nur-in-einem-zeitraum)).

| Kundenseite am Handy | Verwaltung unter `/admin` |
| :---: | :---: |
| <img src="webseite/bilder/kunde-termin-waehlen.webp" width="200" alt="Kundenseite am Handy: Terminvorschlag und Kalender mit freien Tagen"> | <img src="webseite/bilder/verwaltung-kalender.webp" width="624" alt="Verwaltung: Tageskalender, offene Aufgaben und Schnelleingabe"> |

*(Alle Bilder und die [Live-Demo](https://walbeh.github.io/termin-concierge/demo/) zeigen erfundene Testdaten.)*

## Ausrichtung

- **Weniger organisieren, nicht weniger Betreuung.** Kunden buchen online, oder der Betrieb trägt sie am Telefon und beim Bezahlen ein. Beides zählt gleich viel.
- **Eigener Betrieb statt zentraler Plattform.** Jede Installation läuft im eigenen Cloudflare-Konto des Betriebs: ein Worker und ein Durable Object mit SQLite (Speicherort EU, ausgelegt auf den kostenlosen Tarif). Kein SaaS, kein gemeinsamer Kundenbestand.
- **Schlanke, verschlüsselte Daten.** Kein CRM. Kundendaten werden mit `AES-256-GCM` verschlüsselt gespeichert (`src/tresor.js`), und für jede Datenart gilt eine feste [Löschfrist](https://walbeh.github.io/termin-concierge/docs/betrieb/datenschutz/).
- **Nichts Zusätzliches ist Pflicht.** Kein Kundenkonto, kein Pflicht-Zahlungsdienst, kein Pflicht-Nachrichtendienst. WhatsApp und SMS öffnen sich mit fertigem Text, gesendet wird von Hand.

Mehr dazu: [Wofür die App da ist](https://walbeh.github.io/termin-concierge/docs/erste-schritte/idee/) · [Architektur und Gründe](https://walbeh.github.io/termin-concierge/docs/betrieb/architektur/) · [Kosten und Grenzen](https://walbeh.github.io/termin-concierge/docs/betrieb/kosten/)

## Was drin ist

- **Telefon-Schnelleingabe:** Ein paar Buchstaben vom Namen oder ein Satz wie *„Anna morgen halb vier“* zeigen letzten Besuch, gewohnte Zeiten und passende Vorschläge.
- **Absagen mit Folgetermin:** Schlägt drei freie Ausweichzeiten vor, hält die gewählte Zeit reserviert und öffnet WhatsApp oder SMS mit persönlichem Zusagelink.
- **Wiederkomm-Rhythmus:** Pro Angebot (und auf Wunsch pro Stammkunde) mit optionaler einmaliger E-Mail-Erinnerung samt freien Zeiten.
- **Buchungsprofile & Zeitplanung:** Vormittag und Nachmittag getrennt steuern (offen, zu oder Höchstzahl), Pufferzeiten, Sicherheitszuschlag (−50 bis +100 %) und mehrere gleichzeitige Plätze.
- **Mehrsprachig & eigenes Aussehen:** Neun Sprachen (Deutsch als Du und Sie, Englisch, Türkisch, Italienisch, Spanisch, Französisch, Bosnisch/Kroatisch/Serbisch, Rumänisch, Ungarisch), automatische KI-Übersetzung eigener Angebote und vier eigenständige Designs.
- **Optionale Verbindungen:** Automatischer E-Mail-Versand mit Zustellmeldung über [Resend](https://walbeh.github.io/termin-concierge/docs/verbindungen/email/) sowie schreibgeschütztes [Apple-Kalender-Abo](https://walbeh.github.io/termin-concierge/docs/verbindungen/apple-kalender/). Anzahlungen über Stripe und automatisches WhatsApp über Meta sind als **experimentell** vorbereitet und sollten vor dem Alltagseinsatz im Testmodus geprüft werden.

## Installieren

Voraussetzung sind **Node.js 22+** und ein eigenes **Cloudflare-Konto** (mit eigener Domain oder kostenloser `workers.dev`-Adresse).

- **Mit einem lokalen KI-Agenten (empfohlen für Nicht-Entwickler):** Schritt für Schritt geführt — siehe den fertigen Auftrag unter [Installation mit einem KI-Agenten](https://walbeh.github.io/termin-concierge/docs/betrieb/installation/#mit-einem-ki-agenten) sowie [LIESMICH.md](LIESMICH.md) und die Sicherheitsregeln in [CLAUDE.md](CLAUDE.md).
- **Von Hand im Terminal:** `npm ci --omit=dev`, `npx wrangler login` und anschließend über `node einrichten.mjs` prüfen und installieren — alle Befehle stehen unter [Installation von Hand](https://walbeh.github.io/termin-concierge/docs/betrieb/installation/#von-hand).

> **Wichtig:** Nie `wrangler deploy` direkt ausführen. `einrichten.mjs` prüft bestehende DNS-Einträge und Einstellungen vorab und bricht im Zweifel sicher ab.

## Entwickeln

Oberfläche in React 19, Tailwind CSS 4 und shadcn/ui, Server als Cloudflare Worker mit Durable Object (SQLite). Projektsprache in Code, Kommentaren und Dokumentation ist Deutsch.

```sh
npm ci
npm run bauen           # baut oberflaeche/ nach public/
npm run doku            # baut docs-site/ nach public/docs/
npm run seite           # baut webseite/ + Doku nach seite-fertig/ (für GitHub Pages)
npm run seite:ansehen   # zeigt seite-fertig/ unter http://localhost:8760
npm run formatieren     # formatiert den gesamten Code mit Prettier
npx playwright install chromium   # einmalig, falls kein Google Chrome installiert ist
npm test                # Format, oxlint, Zeitlogik, Altbestand, Doku, Server & Browser
```

`public/` und `public/docs/` sind mit eingecheckt, damit Betriebe die App ohne eigenen Build-Schritt installieren und aktualisieren können.

### Lokale Vorschau eines Stands

```sh
npm run vorschau -- 47          # Pull Request 47, sonst Branch-Name oder main
npm run vorschau -- 47 --neu    # dasselbe mit frischen Testdaten
npm run vorschau -- stopp
```

Öffnet unter `http://localhost:8751` Kundenseite, Verwaltung, Zugangsdaten und ein lokales Test-Postfach — komplett offline mit erfundenen Daten unter `.vorschau/`.

### Ordner im Repository

| Ordner | Inhalt |
| --- | --- |
| `src/` | Worker, Durable Object (`src/salon/`), Verschlüsselung (`tresor.js`), E-Mail, WhatsApp, Stripe |
| `gemeinsam/` | Zeitlogik, Verfügbarkeit, Vorschläge, Spracheingabe, Kundensuche und Branchenvorlagen |
| `oberflaeche/` | Kundenseite (`kunde/`), Verwaltung (`verwaltung/`) und Designs (`designs/`) |
| `sprachen/` | Mitgelieferte Sprachpakete als Markdown |
| `docs-site/` | Dokumentation (Astro / Starlight), in der App unter `/docs/` |
| `webseite/` | Öffentliche Produktseite samt interaktiver Browser-Demo (`webseite/demo/`) |
| `test/` | Automatisierte Tests mit nachgestellten Diensten auf freien lokalen Ports |

## Mitwirken, Sicherheit & Lizenz

- **Mitwirken:** Hinweise zu Architekturregeln, Datenschutz und Tests stehen in [CONTRIBUTING.md](CONTRIBUTING.md).
- **Sicherheit:** Sicherheitslücken bitte vertraulich melden — siehe [SECURITY.md](SECURITY.md). Schlüssel, Passwörter, Sicherungsdateien und `.installation.json` gehören nie ins Repository.
- **Lizenz:** [MIT](LICENSE) — frei nutzbar, änderbar und weitergebbar. Für enthaltene Schriften, Flaggen und Drittpakete gelten deren jeweilige Lizenzen in [LIZENZEN-DRITTER.md](LIZENZEN-DRITTER.md).
