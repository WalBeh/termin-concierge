# Termin-Concierge

Online-Terminbuchung für kleine Betriebe: Kunden buchen selbst, der Betrieb verwaltet alles unter `/admin`. Passt für Friseur, Arzt, Werkstatt, Handwerk, Beratung und andere.

Jeder Betrieb hat seine eigene Installation: ein Cloudflare Worker mit einem Durable Object (SQLite). Oberfläche in React, Tailwind und shadcn/ui. Projektsprache ist Deutsch.

## Installieren

Mit Claude Code geht es Schritt für Schritt, siehe [LIESMICH.md](LIESMICH.md). Der genaue Ablauf, die Regeln und Hilfe bei Fehlern stehen in [CLAUDE.md](CLAUDE.md).

## Entwickeln

Gebraucht wird Node.js 22 oder neuer.

```
npm ci
npm run bauen   # baut oberflaeche/ nach public/
npm run doku    # baut docs-site/ nach public/docs/
npm test        # Zeitlogik, Dokumentation und Server, mit nachgestellten Diensten
```

`public/` ist mit eingecheckt, damit die App ohne Bauen installiert werden kann. Nach Änderungen an `oberflaeche/` oder `gemeinsam/` neu bauen und mit einchecken, nach Änderungen an `docs-site/` ebenso mit `npm run doku`.

| Ordner | Inhalt |
|---|---|
| `src/` | Server mit allen Regeln, E-Mail, WhatsApp und Anzahlung |
| `gemeinsam/` | Zeitlogik, Branchenvorlagen und Texte für beide Seiten |
| `oberflaeche/` | Kundenseite, Verwaltung und Designs |
| `sprachen/` | Sprachpakete |
| `docs-site/` | Dokumentation, in der App unter `/docs/` |
| `test/` | Tests |

Schlüssel, Passwörter und die Angaben zur Installation (`.installation.json`) gehören nicht ins Repo.
