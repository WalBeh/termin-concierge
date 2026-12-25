---
title: Überblick
description: Die zwei Seiten der App, der Weg einer Buchung und die Zustände eines Termins.
---

Die App hat zwei Seiten:

- **Kundenseite** (`/`): Kunden wählen Angebot und Zeit und buchen ohne Konto.
- **Verwaltung** (`/admin`): Du siehst den Kalender, trägst Termine ein und stellst alles ein. Sie ist mit deinem Passwort geschützt.

Beide Seiten zeigen immer denselben Stand. Bucht jemand, während du zuschaust, erscheint der Termin von selbst.

## Der Weg einer Buchung

<ol class="flow-diagram">
  <li>Angebot wählen</li>
  <li>Zeit wählen, 10 Minuten reserviert</li>
  <li>Angaben ausfüllen</li>
  <li>Bestätigen</li>
  <li>Termin steht</li>
</ol>

Wer bestätigt, hängt davon ab, was du eingerichtet hast:

| Eingerichtet | Ergebnis der Buchung |
| --- | --- |
| nichts weiter | Der Kunde stellt eine **Anfrage**. Du bestätigst sie. |
| E-Mail, und der Kunde wählt E-Mail | Der Kunde bestätigt selbst über einen Link, 30 Minuten Zeit. |
| automatisches WhatsApp | Der Kunde bestätigt selbst über einen Link, 30 Minuten Zeit. |
| Anzahlung | Der Termin steht, sobald bezahlt oder ein Gutschein eingelöst ist. |

Mehr dazu unter [Bestätigung](/docs/buchen/bestaetigung/).

## Zustände eines Termins

| Im Kalender | Bedeutung | Zeit belegt? |
| --- | --- | --- |
| Jemand bucht gerade online | Zeit ist gewählt, das Formular ist offen. Höchstens 10 Minuten. | ja |
| Anfrage | Wartet auf dich. Ohne Antwort wird die Zeit nach 2 Tagen wieder frei. | ja |
| wartet auf Kunde | Der Kunde muss den Link antippen. Höchstens 30 Minuten. | ja |
| Zahlung läuft | Der Kunde ist auf der Zahlungsseite. | ja |
| online, von dir | Der Termin steht. | ja |
| Nachricht offen | Der Termin steht. Du kannst dem Kunden noch schreiben oder auf „Am Telefon geklärt“ tippen. | ja |
| noch schreiben | Du hast eine neue Zeit vorgeschlagen, der Kunde weiß aber noch nichts davon. | ja |
| Vorschlag offen | Du hast abgesagt und eine neue Zeit vorgeschlagen. Die neue Zeit ist reserviert. | ja |
| erledigt | Der Kunde war da. | ja |
| nicht gekommen | Vermerkt, die restliche Zeit ist wieder buchbar. | nein |

Abgesagte Termine verschwinden aus dem Kalender.

## Gut zu wissen

- Alle Uhrzeiten gelten in der Zeitzone Wien, egal wo dein Gerät oder der Kunde ist. In Deutschland und der Schweiz ist es dieselbe Zeit.
- Dieselbe Zeit kann nie doppelt vergeben werden, auch wenn zwei Kunden gleichzeitig tippen.
- Es gibt [keine Kundenkartei](/docs/erste-schritte/idee/#was-die-app-bewusst-nicht-ist). Stammkunden erkennt die App an den Terminen der letzten 30 Tage, länger nur mit [Zeiten merken](/docs/verwaltung/eintragen/#zeiten-merken).
