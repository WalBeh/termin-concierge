---
title: Daten und Löschfristen
description: Welche Daten die App speichert und wann sie verschwinden.
---

## Was gespeichert wird

Je Termin: Name, Handynummer, Angebot, Zeit und Sprache. Dazu, wenn angegeben, E-Mail, Adresse, Antworten auf deine Fragen, Artikel zum Mitnehmen und deine Notiz. Die Daten liegen in der EU und sind [verschlüsselt gespeichert](/docs/betrieb/sicherheit/#kundendaten).

Kreuzt ein Kunde die [Erinnerung an den nächsten Termin](/docs/einstellungen/angebot/#wiederkommen) an, merkt sich die App nach dem Termin getrennt davon: E-Mail-Adresse, Angebot, Tag und Uhrzeit des letzten Termins, Sprache und den Zeitpunkt der Zustimmung. Name und Handynummer sind nicht dabei, nur eine verschlüsselte Kennung der Nummer. Damit erkennt die App, ob es schon einen neuen Termin gibt.

Für passende Vorschläge merkt sie sich mit demselben Häkchen auch die üblichen Zeiten: Wochentag und Uhrzeit der letzten fünf Besuche für dieses Angebot. Ein Datum, die E-Mail-Adresse oder die Nummer stehen nicht dabei, nur verschlüsselte Kennungen. Du siehst sie nur, wenn du die Daten dieses Kunden löschst.

Rufen Kunden an, zeigt dir [„Termin eintragen“](/docs/verwaltung/eintragen/#für-kunden) den letzten Besuch und die üblichen Zeiten. Das rechnet die App aus Terminen aus, die noch gespeichert sind, also höchstens 30 Tage zurück.

Länger geht es nur mit Zustimmung des Kunden, über das Häkchen [Zeiten merken](/docs/verwaltung/eintragen/#zeiten-merken). Dann bleiben Name, Handynummer, Sprache, letzter Besuch je Angebot, der vereinbarte Rhythmus, Wochentag und Uhrzeit der letzten fünf Besuche und der Tag der Zustimmung.

Ist die [Zustellung](/docs/verbindungen/email/#kam-die-e-mail-an) eingerichtet, steht am Termin auch, was aus jeder E-Mail wurde: die Nummer der E-Mail bei Resend, der Stand mit Zeit und bei einem Fehler ein kurzer Grund. Das ist verschlüsselt und verschwindet mit dem Termin.

## Wann gelöscht wird

| Daten | Frist |
| --- | --- |
| nicht bestätigte Buchung | nach 30 Minuten |
| Termin mit Kundendaten | 30 Tage nach dem Termin |
| nicht gekommen, mit Anzahlung | 180 Tage nach dem Termin |
| Zahlungsbelege ohne Namen | nach etwa acht Jahren |
| Erinnerung an den nächsten Termin | nach dem Versand oder der Abmeldung, spätestens zwei Wochen nach dem passenden Tag |
| übliche Zeiten | bei der Abmeldung, sonst wenn der Kunde nicht mehr bucht: so lange nach dem passenden Tag wie der Rhythmus, mindestens 30 und höchstens 180 Tage |
| Zeiten merken | sofort beim Widerruf, sonst zwölf Monate nach dem letzten Besuch, bei langem Rhythmus drei Monate nach dem passenden Tag, höchstens 27 Monate |
| Anfrage ohne Antwort | die Zeit wird nach der [Frist](/docs/buchen/bestaetigung/#frist) frei, gelöscht wird wie bei Terminen |
| heruntergeladene [Sicherung](/docs/betrieb/wiederherstellen/) | liegt bei dir, die löschst du selbst |
| gesperrte Nummern mit Name und Grund | bis du die Sperre aufhebst |
| alles zu einem Kunden, der es verlangt | sofort, wenn du es löschst |
| Daten eines verlorenen Schlüssels | dieselben Fristen, spätestens nach 180 Tagen |
| gemerkte Termine im Browser des Kunden | nach 60 Tagen oder mit „Vergessen“ |

Die Löschung läuft täglich um 10 Uhr. Gelöschtes lässt sich nicht zurückholen. Schreib dir also heraus, was du länger brauchst.

## Auf Wunsch löschen

Verlangt ein Kunde die Löschung, machst du das in der Verwaltung, siehe [Kundendaten löschen](/docs/verwaltung/kontakt/#kundendaten-löschen). Einiges liegt außerhalb der App oder bleibt:

- Chats, SMS, Anrufe und Kontakte auf deinem Handy löschst du selbst.
- Eine vorgemerkte Erinnerung an den nächsten Termin löschst du dort mit, auch wenn der Termin selbst schon weg ist.
- Auch die üblichen Zeiten löschst du dort mit. Sind die Termine schon weg, brauchst du für die Suche die vollständige Nummer oder E-Mail.
- Mit Zustimmung gemerkte Zeiten löschst du dort ebenfalls mit. Die findest du auch nach dem Namen.
- Verschickte E-Mails stehen noch bei Resend, Zahlungen bei Stripe.
- Der abonnierte Apple-Kalender entfernt den Termin beim nächsten Abgleich.
- Eigene Zeiten und Urlaubsnotizen durchsucht die App nicht. Hast du dort einen Namen eingetragen, lösch ihn selbst.
- [Beiseitegelegte Daten](/docs/betrieb/sicherheit/#schlüssel-fehlt-oder-passt-nicht) eines verlorenen Schlüssels kann die App nicht durchsuchen. Im Zweifel löschst du den ganzen Bestand.
- Zahlungsbelege ohne Namen und offene Gutscheincodes bleiben.
- Cloudflare kann den Speicher technisch bis zu 30 Tage zurücksetzen. So lange gibt es dort noch einen älteren Stand. Die App selbst greift darauf nicht zu.

## Wer noch beteiligt ist

- **Cloudflare:** Betrieb und Speicher
- **KI-Übersetzung:** läuft bei Cloudflare. Sie bekommt nur deine eigenen öffentlichen Texte, zum Beispiel Namen von Angeboten, und deine Tätigkeit, nie Daten von Kunden. Wo Cloudflare sie ausführt, legt die App nicht fest, das kann auch außerhalb der EU sein.
- **Resend:** nur wenn E-Mail an ist. Meldet auf Wunsch, ob E-Mails zugestellt wurden.
- **Meta:** wenn du per WhatsApp schreibst
- **Dein Concierge:** nur wenn eingeschaltet. Er bekommt Beginn und Ende, auf Wunsch die Adresse des Termins.
- **Stripe:** nur mit Anzahlung. Kartendaten sieht die App nie.

Die IP-Adresse speichert die App nicht. Gegen Missbrauch zählt sie Anfragen mit einer verschlüsselten Kennung.

:::note
Diese Seite beschreibt die Technik und ist keine Rechtsberatung. Lass Impressum und Datenschutz vor dem Start prüfen.
:::
