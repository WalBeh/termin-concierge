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

## Was öffentlich ist

| Adresse | Wer sie sieht |
| --- | --- |
| `/` | alle, ohne Daten anderer Kunden |
| `/docs/` | alle, die die Adresse kennen. Sie steht nicht auf der Kundenseite und nicht in Suchmaschinen. |
| `/admin` | nur mit Passwort |
| persönlicher Link | wer den Link hat |
| Kalender-Abo | wer den geheimen Link hat |

Diese Dokumentation enthält keine Angaben zu deinem Betrieb.
