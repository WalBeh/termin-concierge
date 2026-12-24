---
title: Anzahlung
description: Kunden zahlen beim Buchen online einen Teil an.
---

Kunden zahlen beim Buchen über Stripe einen festen Betrag an. Den Rest zahlen sie bei dir.

:::caution
Die Anzahlung ist vorbereitet, aber noch nie mit einem echten Konto gelaufen. Probier sie zuerst mit einem Testschlüssel (`sk_test_`) aus.
:::

## Einrichten

1. Konto bei [stripe.com](https://stripe.com) anlegen.
2. Den geheimen Schlüssel unter „Anzahlung“ einfügen.
3. Die Höhe festlegen, 1 bis 200 Euro oder Franken in ganzen Beträgen, höchstens so viel wie deine günstigste Leistung mit Preis.
4. „Anzahlung verlangen“ einschalten.

## Ablauf

- Der Kunde bestätigt zwei Hinweise: zur Absage und zum Rücktrittsrecht.
- Die Zeit ist 10 Minuten reserviert. Zahlt er nicht, wird sie wieder frei.
- Nach der Zahlung steht der Termin sofort.
- Braucht eine Zahlungsart länger, bleibt die Zeit reserviert, bis Stripe das Ergebnis meldet.

Termine, die du selbst einträgst, haben keine Anzahlung.

## Gutscheine

Ein Gutschein entsteht, wenn der Kunde bei einer Absage Gutschein statt Geld wählt. Oder wenn ein Termin ausfällt, der mit Gutschein bezahlt war.

- Er ersetzt die nächste Anzahlung vollständig, auch wenn sich ihre Höhe geändert hat.
- Er gilt einmal, läuft nicht ab und darf weitergegeben werden.

Selbst Gutscheine ausstellen oder verkaufen kann die App nicht.

## Rückzahlung

Wann das Geld zurückgeht, steht unter [Der Kunde sagt ab](/docs/absagen/kunde/#was-mit-der-anzahlung-passiert) und [Du sagst ab](/docs/absagen/betrieb/#anzahlung). Klappt eine Rückzahlung nicht, versucht die App es weiter und zeigt dir einen Hinweis.
