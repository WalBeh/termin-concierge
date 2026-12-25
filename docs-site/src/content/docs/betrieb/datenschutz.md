---
title: Daten und Löschfristen
description: Welche Daten die App speichert und wann sie verschwinden.
---

## Was gespeichert wird

Je Termin: Name, Handynummer, Angebot, Zeit und Sprache. Dazu, wenn angegeben, E-Mail, Adresse, Antworten auf deine Fragen, Artikel zum Mitnehmen und deine Notiz. Die Daten liegen in der EU.

Kreuzt ein Kunde die [Erinnerung an den nächsten Termin](/docs/einstellungen/angebot/#wiederkommen) an, merkt sich die App nach dem Termin getrennt davon: E-Mail-Adresse, Angebot, Tag und Uhrzeit des letzten Termins, Sprache und den Zeitpunkt der Zustimmung. Name und Handynummer sind nicht dabei, nur eine verschlüsselte Kennung der Nummer. Damit erkennt die App, ob es schon einen neuen Termin gibt.

## Wann gelöscht wird

| Daten | Frist |
| --- | --- |
| nicht bestätigte Buchung | nach 30 Minuten |
| Termin mit Kundendaten | 30 Tage nach dem Termin |
| nicht gekommen, mit Anzahlung | 180 Tage nach dem Termin |
| Zahlungsbelege ohne Namen | nach etwa acht Jahren |
| Erinnerung an den nächsten Termin | nach dem Versand oder der Abmeldung, spätestens zwei Wochen nach dem passenden Tag |
| gesperrte Nummern mit Name und Grund | bis du die Sperre aufhebst |
| gemerkte Termine im Browser des Kunden | nach 60 Tagen oder mit „Vergessen“ |

Die Löschung läuft täglich um 10 Uhr. Gelöschtes lässt sich nicht zurückholen. Schreib dir also heraus, was du länger brauchst.

## Wer noch beteiligt ist

- **Cloudflare:** Betrieb und Speicher
- **Resend:** nur wenn E-Mail an ist
- **Meta:** wenn du per WhatsApp schreibst
- **Dein Concierge:** nur wenn eingeschaltet. Er bekommt Beginn und Ende, auf Wunsch die Adresse des Termins.
- **Stripe:** nur mit Anzahlung. Kartendaten sieht die App nie.

Die IP-Adresse speichert die App nicht. Gegen Missbrauch zählt sie Anfragen mit einer verschlüsselten Kennung.

:::note
Diese Seite beschreibt die Technik und ist keine Rechtsberatung. Lass Impressum und Datenschutz vor dem Start prüfen.
:::
