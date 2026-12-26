// Anzahlung über Stripe: Bezahlt ist erst, was Stripe meldet.
import * as D from '../dienste.js';
import { json, MIN } from './hilfen.js';
import { melde } from './nachrichten.js';

export async function checkPay(salon, b) {
  await settle(
    salon,
    await D.stripe(salon.env, await salon.speicher.secret('stripe'), 'GET', '/checkout/sessions/' + b.sid),
  );
}

export async function expirePay(salon, b) {
  if (!b.sid) {
    // Absturz zwischen Eintragen und Zahlungsseite: ohne Seite kann niemand zahlen
    if (Date.now() - b.created > 2 * MIN) {
      salon.speicher.drop(b.id);
      salon.push();
    }
    return;
  }
  const key = await salon.speicher.secret('stripe');
  const s = await D.stripe(salon.env, key, 'POST', `/checkout/sessions/${b.sid}/expire`, {}).catch(() =>
    D.stripe(salon.env, key, 'GET', '/checkout/sessions/' + b.sid),
  );
  await settle(salon, s);
}

export async function settle(salon, s) {
  const b = salon.speicher.byId(s.metadata?.termin || s.client_reference_id);
  if (s.payment_status === 'paid') {
    const neu = salon.speicher.zahlung(s.id, Math.round(s.amount_total / 100), 'anzahlung', b?.id || null);
    if (b?.st === 'pay') {
      const x = salon.speicher.save({ ...b, st: 'ok', until: null, pay: 'card', pi: s.payment_intent, url: '' });
      melde(salon, x, 'steht');
      await salon.changed();
    } else if (neu) {
      salon.speicher.queue('refund', b?.id || null, {
        pi: s.payment_intent,
        amount: Math.round(s.amount_total / 100),
      });
      await salon.changed();
    } // Termin gibt es nicht mehr: Geld zurück
  } else if (b?.st === 'pay') {
    if (s.status === 'expired') {
      salon.speicher.drop(b.id);
      await salon.changed();
    } else if (s.status === 'complete') {
      salon.speicher.save({ ...b, until: Date.now() + 30 * MIN });
      await salon.wake();
    } // Überweisung läuft noch
  }
}

export async function stripeHook(salon, req) {
  const secret = await salon.speicher.secret('stripeHook'),
    raw = await req.text();
  salon.begin();
  const ev = secret && raw.length < 200000 && (await D.stripeEvent(secret, req.headers.get('Stripe-Signature'), raw));
  if (!ev) return json({ error: 'Ungültige Signatur.' }, 400);
  const s = ev.data?.object;
  if (ev.type === 'checkout.session.async_payment_failed') {
    const b = salon.speicher.byId(s.metadata?.termin);
    if (b?.st === 'pay') {
      salon.speicher.drop(b.id);
      await salon.changed();
    }
  } else if (ev.type.startsWith('checkout.session.')) await settle(salon, s);
  return json({ ok: true });
}
