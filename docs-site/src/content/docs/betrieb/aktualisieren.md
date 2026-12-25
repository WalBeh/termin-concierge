---
title: Aktualisieren und umziehen
description: Neue Version einspielen, Adresse wechseln, Passwort zurücksetzen.
---

## Neue Version

Lade vorher eine [Sicherung](/docs/betrieb/wiederherstellen/) herunter. Das geht ab Version 2.25.

1. Den Ordner `public` löschen. Darin liegt nur die alte fertige Oberfläche.
2. Die neue Version in denselben Ordner entpacken und Dateien ersetzen. `.installation.json` bleibt dabei erhalten.
3. Ausführen:

```sh
npm ci --omit=dev
node einrichten.mjs aktualisieren
```

Termine, Einstellungen, Passwort und Schlüssel bleiben erhalten.

:::caution[Einmalig beim Update auf 2.16 oder neuer]
Ab 2.16 sind die Kundendaten [verschlüsselt](/docs/betrieb/sicherheit/#kundendaten). Der erste Aufruf lädt noch nichts hoch. Er legt den Schlüssel in eine Datei in deinem Benutzerordner und nennt dir den Ort. Sichere ihn, dann wiederhol den Befehl mit `--ja`. Danach gibt es kein Zurück auf eine ältere Version.
:::

Welche Version läuft, steht danach in der Verwaltung unten unter „Einstellungen“. `node einrichten.mjs status` zeigt sie auch.

## Andere Adresse

```sh
node einrichten.mjs aktualisieren --domain neue.adresse.at
```

Das zeigt den Plan, mit `--ja` wird umgezogen. Die bisherige Adresse leitet weiter, verschickte Links gelten also weiter.

:::caution
Von der kostenlosen workers.dev-Adresse auf eine eigene Domain ist es anders: Der Befehl wirkt sofort, ohne Plan, und die alte Adresse hört auf. Schon verschickte Links gehen dann nicht mehr. Zieh am besten um, bevor Kunden buchen.
:::

Bei automatischem WhatsApp steht die Adresse in den freigegebenen Nachrichten. Reich sie nach einem Umzug neu ein. Kommst du von einer workers.dev-Adresse und nutzt die Anzahlung, trag auch den Stripe-Schlüssel noch einmal ein, damit Stripe Zahlungen an die neue Adresse meldet.

## Passwort vergessen

```sh
node einrichten.mjs neuer-zugang
```

Du bekommst einen neuen Einrichtungslink. Termine und Einstellungen bleiben, alle Geräte werden abgemeldet.
