---
title: Sichern und wiederherstellen
description: Eine Sicherung herunterladen, nach einem Verlust weiterarbeiten und den laufenden Betrieb prüfen.
---

Deine Termine liegen nur bei Cloudflare. Der [Schlüssel für die Kundendaten](/docs/betrieb/sicherheit/#schlüssel-sichern) allein bringt sie nicht zurück. Dafür brauchst du beides: den Schlüssel und eine Sicherung.

## Sicherung herunterladen

1. In der Verwaltung „Einstellungen“, „Sicherung“ öffnen.
2. Auf „Sicherung herunterladen“ tippen.
3. Die Datei an einem anderen Ort ablegen als den Schlüssel.

Mach das am besten einmal in der Woche und vor jedem Update. Von selbst passiert es nicht. Die Seite zeigt, wann du zuletzt gesichert hast.

| In der Sicherung | Nicht dabei |
| --- | --- |
| Termine, Anfragen, eigene Zeiten und Notizen | dein Passwort und Anmeldungen |
| gemerkte Zeiten und Erinnerungen | Schlüssel von Resend, Stripe, Meta und Turnstile |
| gesperrte Kunden und Concierge | alles, was nach dem Herunterladen dazukam |
| Einstellungen, Texte, Logo und Bilder | |
| Gutscheine und Zahlungsbelege | |

Die Datei ist mit deinem Schlüssel verschlüsselt. Nur Logo und Bilder der Angebote liegen lesbar darin, die sind ohnehin öffentlich.

:::caution
Eine alte Sicherung enthält auch Kunden, deren Daten in der App längst gelöscht sind. Lösch sie, sobald du eine neue hast. Verlangt ein Kunde die Löschung, lade danach eine neue Sicherung herunter und lösch die alten.
:::

## Nach einem Verlust

Das hilft, wenn die Installation oder das ganze Cloudflare-Konto weg ist.

1. Die App [neu installieren](/docs/betrieb/installation/), wenn möglich unter derselben Adresse. Nur dann öffnen sich die Links, die deine Kunden schon haben.
2. Den neuen Schlüssel sichern. Er gilt ab jetzt.
3. Einrichtungslink öffnen und ein Passwort festlegen.
4. Beim ersten Schritt auf „Ich habe eine Sicherung“ tippen. Datei wählen, den **alten** Schlüssel eintragen und einspielen.
5. Termine nachtragen, die nach der Sicherung dazukamen. Sieh dafür in WhatsApp, SMS und E-Mails nach.
6. „Zu erledigen“ durchgehen. Was beim Sichern noch nicht verschickt war, wartet dort auf dich.
7. Schlüssel für E-Mail, WhatsApp, Anzahlung und Roboterschutz neu eintragen, falls du sie nutzt.
8. Die Online-Buchung einschalten. Bis dahin bleibt sie aus, damit niemand eine Zeit bucht, die schon vergeben war.
9. Eine neue Sicherung herunterladen.

Offene Anfragen bekommen beim Einspielen eine neue Frist. Einspielen geht nur, solange es noch keine Kundendaten gibt. Eine Sicherung kann also nie etwas überschreiben.

## Was Cloudflare kann und was nicht

- **Zurücksetzen:** Cloudflare kann einen Speicher bis zu 30 Tage zurückdrehen, aber nur denselben Speicher. Ist er gelöscht, hilft das nicht. Alles nach dem gewählten Zeitpunkt geht dabei verloren. In der App gibt es dafür keinen Knopf.
- **Export:** Mit dem Werkzeug `cf` lässt sich der Speicher als Datei ansehen. Die letzten Änderungen können fehlen, und die Datei lässt sich nicht wieder einspielen. Eine Sicherung ersetzt sie nicht.

## Kurzer Betriebscheck

In den ersten Wochen einmal pro Woche:

1. **Verbrauch:** Im Cloudflare-Dashboard bei deinem Worker und unter „Durable Objects“ die Zahlen ansehen. Kostenlos sind am Tag 100.000 Anfragen, 5 Millionen gelesene und 100.000 geschriebene Zeilen. Ist eine Grenze erreicht, kann die App bis Mitternacht UTC ausfallen. Bist du regelmäßig über der Hälfte, denk an den bezahlten Tarif.
2. **Handy:** Mit deiner eigenen Nummer einen Termin anfragen, unter „Zu erledigen“ auf WhatsApp tippen und den Text ansehen. Ohne „Senden“ geht nichts raus. Danach den Termin absagen.
3. **Sicherung:** Herunterladen und die alte Datei löschen.
4. **Diskretion:** Nutzt du sie, prüf das [Impressum](/docs/einstellungen/online-buchung/#adresse-erst-zeigen-wenn-der-termin-steht) und die [neutralen Einträge](/docs/verbindungen/apple-kalender/#neutrale-einträge) im Kalender.
