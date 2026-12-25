---
title: Fehlersuche
description: Häufige Meldungen und was dagegen hilft.
---

## In der Verwaltung

| Meldung oder Problem | Was tun |
| --- | --- |
| Diese Zeit ist inzwischen belegt | Jemand war schneller. Andere Zeit wählen. |
| Diesen Termin gibt es so nicht mehr | Der Stand hat sich gerade geändert. Die Ansicht ist schon aktualisiert. |
| So kurzfristig geht das nur am Telefon | Die neue Zeit ist zu bald für einen Vorschlag. Anrufen. |
| Dafür ist es zu knapp. Ruf bitte an. | Der Vorschlag kann nicht mehr rechtzeitig beantwortet werden. |
| Das lässt sich nicht mehr rückgängig machen | Es kam schon ein anderer Schritt oder die Antwort des Kunden dazwischen. |
| Die Anzahlung ist höher als dein günstigstes Angebot | Betrag senken oder Preis prüfen. |
| Der Schlüssel für die Kundendaten fehlt oder passt nicht | Es ist nichts verloren. Siehe [Schlüssel fehlt oder passt nicht](/docs/betrieb/sicherheit/#schlüssel-fehlt-oder-passt-nicht). |
| Dieser Einrichtungslink gilt nicht mehr | Er gilt nur einmal. Mit `neuer-zugang` einen neuen erzeugen. |

## Kunden können nicht buchen

1. Ist die Online-Buchung an?
2. Ist an diesem Tag geöffnet, kein Urlaub und kein Feiertag?
3. Begrenzt ein [Buchungsprofil](/docs/verwaltung/buchungsprofile/) den Tag? Das steht im Kalender über dem Tagesplan. Dort steht auch, ob die Grenze pro Woche erreicht ist.
4. Passt das Angebot samt Pause noch in eine Lücke?
5. Warten schon 20 Anfragen auf dich?
6. Hat der Kunde schon zwei offene Termine?

## E-Mails kommen nicht an

1. Steht bei „E-Mail an Kunden“ das Schild „an“?
2. Testmail schicken. Kommt sie an, liegt es an der Adresse oder am Spam-Ordner des Kunden.
3. Ist die Domain bei Resend bestätigt?
4. Steht unter „Zu erledigen“ ein Grund? Dann die Nachricht selbst schicken.
5. Noch genauer weißt du es mit [Kam die E-Mail an?](/docs/verbindungen/email/#kam-die-e-mail-an)

## Bei Installation und Update

| Meldung | Was tun |
| --- | --- |
| Es fehlt eine workers.dev-Subdomain | Im Cloudflare-Dashboard einmal „Workers & Pages“ öffnen, dann `aktualisieren`. |
| Die Adresse wurde abgelehnt | Prüfen, ob die Domain in diesem Konto liegt und aktiv ist. |
| Unter der Adresse gibt es schon etwas | Eine andere, freie Adresse nehmen. Vorhandenes bleibt unangetastet. |
| Die Seite antwortet noch nicht | Ein paar Minuten warten, dann `node einrichten.mjs status`. |
| Die Dokumentation fehlt | Beim Entpacken fehlt `public/docs`. Neu entpacken oder `npm run doku` ausführen. |
