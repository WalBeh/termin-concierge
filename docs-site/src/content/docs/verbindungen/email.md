---
title: E-Mail
description: E-Mails an Kunden einrichten, ausschalten und was dann passiert.
---

Mit E-Mail gehen Bestätigung, Erinnerung und Absage von selbst raus. Dafür brauchst du ein Konto bei [resend.com](https://resend.com) und eine eigene Domain.

## Einrichten

1. Bei Resend anmelden und unter „Domains“ deine Domain bestätigen.
2. Unter „API Keys“ einen Schlüssel erstellen und in der App unter „E-Mail an Kunden“ einfügen.
3. Den Absender eintragen, zum Beispiel `termine@deine-domain.at`.
4. **Testmail an mich schicken.** Erst danach ist E-Mail an.

:::caution
Resend zeigt DNS-Einträge an, die du **zusätzlich** einträgst. Hat deine Domain schon E-Mail, ersetz die vorhandenen MX- und SPF-Einträge nicht. Nimm bei Resend lieber eine Unterdomain wie `mail.deine-domain.at`.
:::

Änderst du Schlüssel oder Absender, musst du wieder eine Testmail schicken. Bis dahin gehen keine E-Mails an Kunden.

## Ausschalten

„E-Mails an Kunden schicken“ schaltet den Versand ab, ohne etwas zu löschen. Schlüssel und Absender bleiben gespeichert.

- Kunden können beim Buchen nur noch WhatsApp wählen.
- Nachrichten an Kunden, die mit E-Mail gebucht haben, stehen unter „Zu erledigen“ zum Selberschicken.
- Die Testmail an dich geht weiterhin.

## Gut zu wissen

- Auf Wunsch erinnert die App Kunden auch an den nächsten Termin. Das schaltest du [beim Angebot](/docs/einstellungen/angebot/#wiederkommen) ein.
- Auch mit E-Mail fragt die App nach der Handynummer.
- Bestätigung, neue Zeit und neue Dauer enthalten den Termin als Kalenderdatei.
- Antwortet ein Kunde auf die E-Mail, landet das bei deiner eigenen Adresse.
- Dunkle E-Mails gibt es nur in Mailprogrammen, die das unterstützen.
