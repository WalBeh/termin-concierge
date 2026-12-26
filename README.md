# Termin-Concierge

Online-Terminbuchung für kleine Betriebe: Kunden buchen selbst, der Betrieb verwaltet alles unter `/admin`. Passt für Friseur, Arzt, Werkstatt, Handwerk, Beratung und andere.

Auch wechselnde Orte gehen: Ein Angebot kann eine eigene Adresse und einen Zeitraum haben, zum Beispiel Unterricht bei einem Musiker auf Tour ([Angebot nur in einem Zeitraum](docs-site/src/content/docs/einstellungen/angebot.md#nur-in-einem-zeitraum)).

## Ausrichtung

- **Weniger organisieren, nicht weniger Betreuung.** Kunden buchen online, oder der Betrieb trägt sie am Telefon und beim Bezahlen ein. Beides zählt gleich viel.
- **Eigener Betrieb statt zentraler Plattform.** Jede Installation läuft im eigenen Cloudflare-Konto des Betriebs: ein Worker und ein Durable Object (SQLite). Kein SaaS, kein gemeinsamer Kundenbestand.
- **Schlanke Daten.** Kein CRM. Für jede Datenart gibt es eine [eigene Löschfrist](docs-site/src/content/docs/betrieb/datenschutz.md).
- **Nichts Zusätzliches ist Pflicht.** Kein Kundenkonto, kein Zahlungsdienst, kein Nachrichtendienst. WhatsApp und SMS öffnen sich mit fertigem Text, gesendet wird von Hand. Optionale Anbindungen für Anzahlungen (Stripe) und automatisches WhatsApp (Meta) sind als experimentell vorbereitet und sollten vor dem Einsatz im Testmodus geprüft werden.

Mehr dazu: [Wofür die App da ist](docs-site/src/content/docs/erste-schritte/idee.md), [Architektur und Gründe](docs-site/src/content/docs/betrieb/architektur.md), [Kosten und Grenzen](docs-site/src/content/docs/betrieb/kosten.md).

Oberfläche in React, Tailwind und shadcn/ui. Projektsprache ist Deutsch.

## Installieren

Mit Claude Code geht es Schritt für Schritt, siehe [LIESMICH.md](LIESMICH.md). Der genaue Ablauf, die Regeln und Hilfe bei Fehlern stehen in [CLAUDE.md](CLAUDE.md).

## Entwickeln

Gebraucht wird Node.js 22 oder neuer.

```
npm ci
npm run bauen   # baut oberflaeche/ nach public/
npm run doku    # baut docs-site/ nach public/docs/
npm run seite   # baut webseite/ und die Dokumentation nach seite-fertig/, für GitHub Pages
npm run seite:ansehen   # zeigt sie unter http://localhost:8760
npm run formatieren   # bringt den Code in die einheitliche Form
npx playwright install chromium   # einmal, Browser für die Tests, sonst nimmt der Test Google Chrome
npm test        # Format, Codeprüfung, Zeitlogik, Dokumentation, Server und Oberfläche, mit nachgestellten Diensten
```

### Vorschau auf dem eigenen Rechner

```
npm run vorschau -- 13          # Pull Request 13, sonst Name eines Branches oder main
npm run vorschau -- 13 --neu    # dasselbe mit frischen Testdaten
npm run vorschau -- stopp
```

Danach http://localhost:8751 öffnen. Dort stehen die Links zu Kundenseite und Verwaltung, das Passwort und ein Postfach mit allen E-Mails der App. Gezeigt wird immer der auf GitHub hochgeladene Stand. Es läuft nur auf diesem Rechner, mit erfundenen Daten: Zu Cloudflare geht nichts, E-Mails und Zahlungen gehen nicht hinaus. WhatsApp und SMS öffnen sich wie in der echten App, die Nummern der Testkunden gehören niemandem. Alles liegt unter `.vorschau/`, je Stand getrennt.

`public/` ist mit eingecheckt, damit die App ohne Bauen installiert werden kann. Nach Änderungen an `oberflaeche/` oder `gemeinsam/` neu bauen und mit einchecken, nach Änderungen an `docs-site/` ebenso mit `npm run doku`.

| Ordner | Inhalt |
|---|---|
| `src/` | Server mit allen Regeln, E-Mail, WhatsApp und Anzahlung |
| `gemeinsam/` | Zeitlogik, Branchenvorlagen und Texte für beide Seiten |
| `oberflaeche/` | Kundenseite, Verwaltung und Designs |
| `sprachen/` | Sprachpakete |
| `docs-site/` | Dokumentation, in der App unter `/docs/` |
| `webseite/` | Öffentliche Produktseite, unter `demo/` die App zum Ausprobieren |
| `test/` | Tests |

## Lizenz

[MIT](LICENSE). Du darfst die App frei nutzen, ändern und weitergeben. Für mitgelieferte Schriften, Flaggen und Pakete gelten deren eigene Lizenzen, siehe [LIZENZEN-DRITTER.md](LIZENZEN-DRITTER.md).

Schlüssel, Passwörter und die Angaben zur Installation (`.installation.json`) gehören nicht ins Repo.
