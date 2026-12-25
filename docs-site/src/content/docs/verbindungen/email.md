---
title: E-Mail
description: E-Mails an Kunden einrichten, ausschalten und was dann passiert.
---

Mit E-Mail gehen Bestätigung, Erinnerung und Absage von selbst raus. Dafür brauchst du ein Konto bei [resend.com](https://resend.com) und eine eigene Domain.

## Einrichten

1. Bei Resend anmelden und unter „Domains“ deine Domain bestätigen.
2. Unter „API Keys“ einen Schlüssel erstellen und in der App unter „E-Mail an Kunden“ einfügen. Welche Berechtigung passt, steht unter [Kam die E-Mail an?](#kam-die-e-mail-an)
3. Den Absender eintragen, zum Beispiel `termine@deine-domain.at`.
4. **Testmail an mich schicken.** Erst danach ist E-Mail an.

:::caution
Resend zeigt DNS-Einträge an, die du **zusätzlich** einträgst. Hat deine Domain schon E-Mail, ersetz die vorhandenen MX- und SPF-Einträge nicht. Nimm bei Resend lieber eine Unterdomain wie `mail.deine-domain.at`.
:::

Änderst du Schlüssel oder Absender, musst du wieder eine Testmail schicken. Bis dahin gehen keine E-Mails an Kunden.

## Kam die E-Mail an?

Resend kann der App melden, was aus jeder E-Mail geworden ist. Dafür muss bei Resend unter „Webhooks“ die Adresse deiner App stehen.

- **Mit einem Tipp:** Hat dein Schlüssel die Berechtigung „Full access“, trägt sich die App bei der nächsten Testmail selbst ein, oder über „Zustellung einrichten“.
- **Von Hand:** Ein Schlüssel mit „Sending access“ darf nur E-Mails verschicken. Das ist sicherer. Unter „Selbst eintragen“ steht dann, was du bei Resend einmal eintippst.

Eine Testmail zeigt gleich darunter, ob es klappt.

| Im Termin steht | Das heißt |
| --- | --- |
| E-Mail verschickt | Resend hat sie übernommen, eine Meldung fehlt noch. |
| E-Mail zugestellt | Der Mailserver des Kunden hat sie angenommen. Sie kann trotzdem im Spam liegen oder ungelesen sein. |
| E-Mail verzögert | Das Postfach nimmt gerade nichts an. Resend versucht es weiter. |
| E-Mail kam nicht an | Du musst dich selbst melden, der Kunde steht unter [Zu erledigen](/docs/verwaltung/erledigen/#bestätigung-erinnerung-neue-zeit). |

- Ob jemand eine E-Mail öffnet oder etwas antippt, erfasst die App nicht. Lass „Open tracking“ und „Click tracking“ bei Resend ausgeschaltet.
- Der kostenlose Tarif von Resend erlaubt nur einen Eintrag unter „Webhooks“. Ist er schon vergeben, lässt die App ihn, wie er ist, und die Zustellung bleibt aus.
- Resend meldet alle E-Mails deines Kontos, auch die aus anderen Programmen. Was nicht zu einem Termin gehört, vergisst die App sofort.
- Die Erinnerung an den nächsten Termin hat keinen Stand, weil die App die Adresse nach dem Versand löscht.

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
