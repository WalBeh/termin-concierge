---
title: Grenzen und Schutz
description: Welche Grenzen die App setzt, damit niemand den Kalender füllt.
---

Diese Grenzen sind fest eingebaut. Sie gelten nur für Kunden, nie für das, was du selbst einträgst.

| Grenze | Wert |
| --- | --- |
| Offene Termine je Handynummer oder E-Mail | 2 |
| Offene Anfragen insgesamt | 20 |
| Buchungen, die auf Bestätigung warten | 10 gleichzeitig, 50 am Tag |
| Buchungen, die auf Zahlung warten | 10 gleichzeitig |
| Buchungen je Internetanschluss | 15 am Tag |
| Reservierte Zeiten beim Ausfüllen | 15 insgesamt, 3 je Anschluss |
| Versuche mit Gutscheincodes je Anschluss | 10 in der Stunde |

## Was der Kunde merkt

- **Zwei offene Termine:** Die Seite bittet, für weitere anzurufen. Du kannst sie dann selbst eintragen.
- **Zu viele Anfragen:** Die Seite bittet, es später zu versuchen oder anzurufen.
- **Zu viele Reservierungen:** Der Kunde kann weiter buchen, die Zeit ist nur nicht vorab reserviert. Wer zuerst abschickt, bekommt sie.

## Weniger online anbieten

Mit [Buchungsprofilen](/docs/verwaltung/buchungsprofile/) begrenzt du einzelne Tage oder Wochen, zum Beispiel auf höchstens 2 Termine am Nachmittag. Eine Grenze pro Woche gibt es unter [Online-Buchung](/docs/einstellungen/online-buchung/).

## Schutz vor Robotern

Kommen trotzdem Massenbuchungen, hilft Cloudflare Turnstile. Du findest es unter „Einstellungen“, „Schutz vor Robotern“. Es braucht zwei Schlüssel aus deinem Cloudflare-Konto und ist kostenlos.
