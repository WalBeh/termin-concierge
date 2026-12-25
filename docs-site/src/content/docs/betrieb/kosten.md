---
title: Kosten und Grenzen
description: Was nichts kostet, was etwas kosten kann und wo der kostenlose Tarif von Cloudflare endet.
---

Die App ist so gebaut, dass ein kleiner Betrieb mit dem kostenlosen Tarif von Cloudflare auskommt. Das ist das Ziel, keine Garantie: Es hängt davon ab, wie viel auf deiner Seite los ist und was sonst in deinem Cloudflare-Konto läuft.

## Was etwas kosten kann

| Was | Wann |
| --- | --- |
| Cloudflare | nur wenn der kostenlose Tarif nicht reicht: ab 5 US-Dollar im Monat, bei viel Verbrauch mehr |
| eigene Domain | jährlich. Ohne eigene Domain gibt es eine kostenlose workers.dev-Adresse. |
| WhatsApp und SMS von Hand | nichts an die App. SMS rechnet dein Mobilfunkanbieter ab. |
| E-Mail über Resend | nach dem Tarif von Resend |
| automatisches WhatsApp | nach den Preisen von Meta |
| Anzahlung | Gebühren von Stripe je Zahlung |

## Grenzen im kostenlosen Tarif

Stand 25. Dezember 2026. Cloudflare kann das ändern, es gelten die Seiten dort: [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) und [Limits](https://developers.cloudflare.com/durable-objects/platform/limits/).

| Grenze | Kostenlos |
| --- | --- |
| Anfragen an Worker | 100.000 am Tag |
| Anfragen an Durable Objects | 100.000 am Tag, eigens gezählt |
| Laufzeit der Durable Objects | 13.000 GB-Sekunden am Tag |
| gelesene Zeilen | 5 Millionen am Tag |
| geschriebene Zeilen | 100.000 am Tag |
| Speicher | 5 GB im ganzen Konto, 1 GB je Durable Object |

- Die Grenzen gelten für dein **ganzes Konto**, also zusammen mit allem anderen, was dort läuft.
- Die Tagesgrenzen beginnen um 00:00 UTC neu. In Wien ist das 1 Uhr, im Sommer 2 Uhr.
- Seiten, Bilder und Schriften liefert Cloudflare direkt aus. Sie zählen nicht mit. Ausnahme: Nach einem [Umzug auf eine andere Adresse](/docs/betrieb/aktualisieren/#andere-adresse) läuft auch jede Seite durch den Worker und zählt.

## Übersetzung

Die [Übersetzung deiner Angebote](/docs/einstellungen/sprachen/#angebote-automatisch-übersetzen) läuft über Workers AI bei Cloudflare. Kostenlos sind [10.000 „Neurons“ am Tag](https://developers.cloudflare.com/workers-ai/platform/pricing/) für das ganze Konto. Zwölf kurze Texte brauchen je Sprache rund 110 davon, gemessen in vier Sprachen. In acht Sprachen wären das knapp 900.

Kosten entstehen nur, wenn du Texte änderst oder eine Sprache einschaltest, nie durch Besucher. Im kostenlosen Tarif hört die Übersetzung an der Grenze einfach auf, alles andere läuft weiter. Im bezahlten Tarif kostet mehr Verbrauch 0,011 US-Dollar je 1.000 Neurons. Die App fragt höchstens 300-mal am Tag an.

## Was passiert, wenn eine Grenze erreicht ist

Anfragen können dann fehlschlagen. Kunden können in dieser Zeit nicht buchen, und auch die Verwaltung kann ausfallen, bis die Grenze neu beginnt. Gespeicherte Termine bleiben erhalten. Bei den Zeilen startet der Speicher bis dahin gar nicht.

Im bezahlten Tarif fallen die Tagesgrenzen weg. Dafür zahlst du, was über den enthaltenen Verbrauch hinausgeht.

## Deinen Verbrauch ansehen

Wie viel ein Betrieb wirklich braucht, ist noch nicht gemessen. Sieh in den ersten Wochen ab und zu im Cloudflare-Dashboard unter „Workers & Pages“ und „Durable Objects“ nach. Kommst du regelmäßig in die Nähe einer Grenze, wechsle in den bezahlten Tarif.
