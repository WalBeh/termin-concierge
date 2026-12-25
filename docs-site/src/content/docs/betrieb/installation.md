---
title: Installation
description: Die App in ein Cloudflare-Konto bringen.
---

Am einfachsten geht es mit Claude Code: Ordner öffnen und um die Installation bitten. Der genaue Ablauf steht in `CLAUDE.md`. Hier die Schritte von Hand.

## Voraussetzungen

- Node.js 22 oder neuer
- ein Cloudflare-Konto, der kostenlose Tarif reicht
- am besten eine eigene Domain in demselben Konto

## Schritte

```sh
npm ci --omit=dev
npx wrangler login
node einrichten.mjs pruefen
node einrichten.mjs installieren --konto <ID> --domain termine.beispiel.at
```

Der letzte Befehl zeigt nur den Plan. Stimmen Konto und Adresse, wiederhol ihn mit `--ja`. Am Ende steht der Einrichtungslink für `/admin` und wo die Datei mit dem Schlüssel für die Kundendaten liegt. [Sichere den Schlüssel](/docs/betrieb/sicherheit/#schlüssel-sichern) gleich, danach lösch die Datei.

Ohne eigene Domain geht `--domain keine`, dann gibt es eine kostenlose workers.dev-Adresse. Ein späterer Umzug ist möglich.

:::danger
Lad die App nur mit `einrichten.mjs` hoch, nie mit `wrangler deploy`. Das Skript prüft vorher, ob es unter der Adresse schon etwas gibt. Wrangler würde vorhandene DNS-Einträge ohne Rückfrage ersetzen.
:::

## Prüfen

```sh
node einrichten.mjs status
```

Dort muss „Speicher antwortet“ stehen. Weiter geht es mit [Einrichten](/docs/erste-schritte/einrichten/).
