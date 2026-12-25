---
title: Zugang und Sicherheit
description: Anmeldung, Schlüssel und was öffentlich sichtbar ist.
---

## Anmeldung

- Ein Passwort für die Verwaltung, mindestens 10 Zeichen. Mehrere Benutzer gibt es nicht.
- Eine Anmeldung gilt 90 Tage. „Abmelden“ steht unten in den Einstellungen.
- Ein neues Passwort meldet alle anderen Geräte ab.
- Nach 8 Versuchen ist für eine Viertelstunde Pause.

## Schlüssel

Schlüssel von Resend, Stripe, Meta und Turnstile liegen verschlüsselt im Speicher. Die App zeigt sie nie wieder an, du kannst sie nur ersetzen oder entfernen. Sie gehören nur in die Einstellungen, nie in eine Datei oder einen Chat.

Verschlüsselt wird mit `APP_SECRET`. Dieser Wert darf nie neu gesetzt werden, sonst sind Passwort und Schlüssel unlesbar.

## Kundendaten

Die Daten deiner Kunden haben einen eigenen Schlüssel, `KUNDEN_SCHLUESSEL`. Er entsteht beim Installieren oder beim ersten Update auf Version 2.16 und hat mit `APP_SECRET` nichts zu tun. Das Einrichtungsskript erzeugt ihn zufällig und legt ihn bei Cloudflare als Secret ab.

| Verschlüsselt | Lesbar in der Datenbank |
| --- | --- |
| Name, Handynummer, E-Mail und Adresse | Tag, Uhrzeit, Dauer und Stand des Termins |
| Angebot, Antworten, Artikel und Notizen | ob mit Anzahlung |
| vorgemerkte Erinnerungen, übliche und mit Zustimmung gemerkte Zeiten | Gutscheincodes und Zahlungsbelege, beide ohne Namen |
| gesperrte Kunden und Concierge | deine Einstellungen, auch Notizen zum Urlaub |
| persönliche Links und Kalender-Abo | |

### Schlüssel sichern

Der Schlüssel steht einmal in einer Datei in deinem Benutzerordner, `termin-schluessel-….txt`. Das Skript nennt nur den Ort, damit der Schlüssel in keinem Chat landet.

1. Öffne die Datei selbst und speichere den Schlüssel in deinem Passwortmanager.
2. Heb eine zweite Kopie an einem anderen Ort auf, zum Beispiel ausgedruckt.
3. Lösch die Datei, sobald die App läuft.

Danach zeigt ihn niemand mehr an, auch Cloudflare und die Verwaltung nicht.

Der Schlüssel öffnet die Daten, er ersetzt sie nicht. Lade deshalb auch regelmäßig eine [Sicherung](/docs/betrieb/wiederherstellen/) herunter. In ihr steckt verschlüsselt auch das alte `APP_SECRET`, damit übliche Zeiten und Abmeldelinks nach dem Einspielen weiter passen.

:::danger
Ohne Schlüssel sind die Kundendaten verloren. Niemand kann sie wiederherstellen.
:::

### Schlüssel fehlt oder passt nicht

Die App prüft den Schlüssel bei jedem Start. Passt er nicht, hält sie an: Kunden können nicht buchen und sehen nur deine Telefonnummer. Es wird nichts gespeichert, gelöscht oder verschickt. Nach dem Anmelden steht in der Verwaltung, was zu tun ist.

**Du hast den Schlüssel noch:** Trag ihn bei Cloudflare wieder ein, die Verwaltung zeigt den Weg. Oder leg ihn in eine Textdatei und führ aus:

```sh
node einrichten.mjs schluessel --datei <Pfad>
```

Danach läuft alles weiter wie vorher. **Findest du den Schlüssel nicht mehr**, hilft die Danger Zone.

### Danger Zone: Schlüssel verloren

Ohne den alten Schlüssel kann niemand die bisherigen Kundendaten lesen. Du kannst aber mit einem neuen Schlüssel weiterarbeiten. Such trotzdem zuerst gründlich, im Passwortmanager und bei deiner zweiten Kopie.

1. Die Verwaltung erzeugt dir einen neuen Schlüssel. Er entsteht nur in deinem Browser. Sichere ihn an zwei Orten.
2. Trag ihn bei Cloudflare ein. Bis hierhin ist noch nichts verändert, und du kannst jederzeit zum alten zurück.
3. Wähl, was mit den alten Daten passiert, und bestätige mit dem neuen Schlüssel und einem Wort. Erst dann ändert sich etwas.

| | Alte Daten beiseitelegen | Alte Daten endgültig löschen |
| --- | --- | --- |
| Namen, Kontakte, Notizen | bleiben verschlüsselt liegen | sind weg |
| Alten Schlüssel später gefunden | Daten kommen zurück | nichts kommt zurück |
| Wie lange | übliche [Löschfristen](/docs/betrieb/datenschutz/#wann-gelöscht-wird), höchstens 180 Tage | sofort |

In beiden Fällen gilt:

- **Bleibt:** Angebote, Preise, Öffnungszeiten, Urlaub, Aussehen, dein Passwort, Gutscheine und Zahlungsbelege.
- **Kommende Termine** bleiben als belegte Zeit im Kalender, aber ohne Namen. Diese Kunden kommen trotzdem.
- **Leer:** gesperrte Kunden, Concierge, vorgemerkte Erinnerungen und gemerkte Zeiten.
- **Geht nicht mehr:** die persönlichen Links dieser Kunden und dein Apple-Kalender. Den Kalender abonnierst du neu.
- **Nachrichten,** die noch nicht verschickt waren, gehen nicht mehr raus.

Bist du unsicher, leg die Daten beiseite. Löschen kannst du sie später immer noch.

### Alte Daten zurückholen

Den alten Schlüssel trägst du unter „Einstellungen“, „Alte Kundendaten“ ein. Den Punkt gibt es nur, solange etwas beiseiteliegt.

- Die App holt Termine, gesperrte Kunden, Concierge und Erinnerungen zurück und verschlüsselt sie mit dem heutigen Schlüssel. Den alten brauchst du dann nicht mehr.
- Was du inzwischen neu eingetragen hast, bleibt. Die persönlichen Links der Kunden gehen wieder.
- Überschneidet sich ein alter Termin mit einem neuen, bleiben beide stehen, und die App zeigt sie dir.

### Was die Verschlüsselung nicht kann

- Sie schützt, wenn jemand nur an die Datenbank oder eine Kopie davon kommt.
- Wer Datenbank und Schlüssel hat, kann alles lesen. Das gilt auch für jemanden mit vollem Zugang zu deinem Cloudflare-Konto, denn er kann das Programm austauschen. Sichere das Konto mit einem zweiten Faktor.
- Wer dein Passwort für die Verwaltung kennt, sieht dort alles.
- E-Mails, WhatsApp und SMS liegen bei den jeweiligen Diensten und auf den Handys.
- Nach dem Update auf 2.16 kann Cloudflare technisch noch bis zu 30 Tage auf den alten, lesbaren Stand zurück.

## Was öffentlich ist

| Adresse | Wer sie sieht |
| --- | --- |
| `/` | alle, ohne Daten anderer Kunden |
| `/docs/` | alle, die die Adresse kennen. Sie steht nicht auf der Kundenseite und nicht in Suchmaschinen. |
| `/admin` | nur mit Passwort |
| persönlicher Link | wer den Link hat |
| Kalender-Abo | wer den geheimen Link hat |

Diese Dokumentation enthält keine Angaben zu deinem Betrieb.
