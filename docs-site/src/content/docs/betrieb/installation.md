---
title: Installation auf Cloudflare
description: Termin-Concierge im eigenen Cloudflare-Konto einrichten, mit einem KI-Agenten oder von Hand.
---

Die App läuft in deinem eigenen Cloudflare-Konto. Am einfachsten richtet sie ein KI-Agent wie Claude Code auf deinem Computer ein. Du meldest dich an, entscheidest und bestätigst, er macht den Rest.

## Was du brauchst

- einen Computer mit [Node.js](https://nodejs.org) 22 oder neuer
- ein [Cloudflare-Konto](https://dash.cloudflare.com/sign-up), der kostenlose Tarif reicht meist. Mehr unter [Kosten und Grenzen](/docs/betrieb/kosten/).
- am besten eine eigene Domain, die in diesem Konto liegt und aktiv ist. Ohne Domain bekommst du eine kostenlose workers.dev-Adresse.
- einen Passwortmanager für den [Schlüssel der Kundendaten](/docs/betrieb/sicherheit/#schlüssel-sichern)

## Mit einem KI-Agenten

Der Agent muss auf deinem Computer laufen und dort Befehle ausführen dürfen. Ein Chat im Browser reicht nicht, weil sich zum Anmelden ein Fenster auf deinem Computer öffnet.

1. Leg einen leeren Ordner an und öffne den Agenten darin.
2. Kopier diesen Auftrag und schick ihn ab:

```text title="Auftrag für den KI-Agenten" wrap
Richte die Termin-App „Termin-Concierge“ in meinem eigenen Cloudflare-Konto ein.
Ich bin kein Entwickler. Sprich Deutsch, in kurzen Sätzen, immer nur ein Schritt auf einmal.

Quelle: https://github.com/WalBeh/termin-concierge
Lade den aktuellen Stand von main in diesen Ordner, mit git oder als ZIP.
Lies danach zuerst CLAUDE.md ganz. Das gilt auch, wenn du nicht Claude bist.
Halte dich genau an die Regeln dort und an den Abschnitt „Erstinstallation“.

So gehst du vor:
1. Prüfe, ob Node.js 22 oder neuer da ist. Führe dann „npm ci --omit=dev“ aus.
2. Starte „npx wrangler login“. Ich melde mich im Browser selbst an und stimme selbst zu.
3. Führe „node einrichten.mjs pruefen“ aus. Frag mich, welches Konto es sein soll
   und unter welcher Adresse Kunden buchen. Ohne eigene Domain nimm „--domain keine“.
4. Zeig mir den Plan mit
   „node einrichten.mjs installieren --konto <ID> --domain <Adresse>“.
   Warte auf mein Ja. Erst dann wiederhol denselben Befehl mit „--ja“.
5. Gib mir den Einrichtungslink. Mein Passwort lege ich dort selbst fest.
6. Nenn mir die Datei mit dem Schlüssel für die Kundendaten. Öffne sie nicht.
   Frag nach, ob ich den Schlüssel an zwei Orten gesichert und die Datei gelöscht habe.
7. Führe „node einrichten.mjs status“ aus. Dort muss „Speicher antwortet“ stehen.
   Nenn mir zum Schluss die Kundenseite und die Adresse mit /admin.

Das darfst du nicht:
- Vorhandene DNS-Einträge, Worker oder Einstellungen in meinem Konto ändern oder löschen.
- „wrangler deploy“ oder „wrangler delete“ ausführen. Hochgeladen wird nur mit einrichten.mjs.
- Eine Prüfung umgehen, wenn das Skript anhält. Erklär mir dann, was dort steht, und frag mich.
- Nach Passwörtern oder Schlüsseln fragen oder sie in den Chat, in Dateien oder Befehle schreiben.
```

3. Lies den Plan, bevor du Ja sagst. Stimmen Konto und Adresse?
4. Öffne den Einrichtungslink. Weiter geht es mit [Einrichten](/docs/erste-schritte/einrichten/).

Heb den Ordner auf. Du brauchst ihn für [neue Versionen](/docs/betrieb/aktualisieren/).

## Von Hand

Lade die App von [GitHub](https://github.com/WalBeh/termin-concierge) herunter, entpack sie und öffne ein Terminal in dem Ordner.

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

Dort muss „Speicher antwortet“ stehen. Klappt etwas nicht, hilft die [Fehlersuche](/docs/betrieb/fehlersuche/). Danach geht es mit [Einrichten](/docs/erste-schritte/einrichten/) weiter.
