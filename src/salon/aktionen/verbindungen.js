// Fremde Dienste: Schlüssel von Resend, Stripe, Meta und Turnstile, Testmail, WhatsApp-Vorlagen.
import * as D from '../../dienste.js';
import * as K from '../../krypto.js';
import { T } from '../gemeinsam.js';
import { HOUR, isMail, must, str } from '../hilfen.js';
import { vorlagen } from '../kanaele.js';
import { kundenbrief } from '../nachrichten.js';
import { texteIn } from '../sprachen.js';
import { ausAngebot } from '../termin.js';
import { HOOK } from '../vorgaben.js';
import { meldenAn, meldenAus, sende } from '../zustellung.js';

export const aktionen = {
  async secret(salon, x, { c }) {
    const out = {};

    must(['resend', 'stripe', 'wa', 'bot', 'resendHook'].includes(x.name), 'Unbekannter Schlüssel.');
    const v = str(x.value, 600),
      next = { ...c };
    if (x.name === 'resend') next.mail = { ...c.mail, ok: false };
    if (x.name === 'wa') next.wa = { ...c.wa, on: false };
    if (!v && ['resend', 'resendHook'].includes(x.name) && salon.speicher.has('resendHook')) {
      out.weg = await meldenAus(salon, c);
      if (x.name === 'resendHook') return out;
    }
    if (!v) {
      salon.speicher.del('geheim:' + x.name);
      if (x.name === 'stripe') {
        salon.speicher.del('geheim:stripeHook');
        next.dep = { ...c.dep, on: false };
      }
      salon.speicher.setCfg(next);
      return out;
    }
    must(!/\s/.test(v) && v.length >= 10, 'Das sieht nicht wie ein vollständiger Schlüssel aus.');
    if (x.name === 'resend') must(v.startsWith('re_'), 'Ein Resend-Schlüssel beginnt mit re_.');
    if (x.name === 'resendHook')
      must(HOOK.test(v), 'Dieser Schlüssel beginnt mit whsec_. Du findest ihn bei Resend unter „Webhooks“.');
    if (x.name === 'stripe') {
      must(/^(sk|rk)_(test|live)_/.test(v), 'Ein geheimer Stripe-Schlüssel beginnt mit sk_ oder rk_.');
      must(
        !salon.speicher.rows("st = 'pay'").length,
        'Gerade bezahlt jemand. Bitte versuch es in ein paar Minuten noch einmal.',
        409,
      );
      const h = await D.stripe(salon.env, v, 'POST', '/webhook_endpoints', {
        url: c.base + '/api/stripe',
        enabled_events: [
          'checkout.session.completed',
          'checkout.session.async_payment_succeeded',
          'checkout.session.async_payment_failed',
          'checkout.session.expired',
        ],
      });
      salon.speicher.set('geheim:stripeHook', await K.seal(salon.env.APP_SECRET, h.secret));
    }
    salon.speicher.set('geheim:' + x.name, await K.seal(salon.env.APP_SECRET, v));
    salon.speicher.setCfg({
      ...salon.speicher.cfg(),
      ...(x.name === 'resend' ? { mail: next.mail } : {}),
      ...(x.name === 'wa' ? { wa: next.wa } : {}),
    });
    return out;
  },
  async mailTest(salon, x, { c }) {
    const key = await salon.speicher.secret('resend');
    must(key, 'Trag zuerst den Resend-Schlüssel ein.');
    must(c.mail.from, 'Trag zuerst den Absender ein.');
    must(isMail(c.salon.email), 'Trag zuerst bei „Dein Betrieb“ deine eigene E-Mail-Adresse ein.');
    const titel = 'Testmail aus deiner Termin-App',
      text = `Wenn du das liest, funktionieren die E-Mails von ${c.salon.name} an deine Kunden. So sehen sie aus, der Termin unten ist nur ein Beispiel.`;
    must(salon.speicher.limit('mailtest', 10, HOUR), 'Zu viele Testmails. Bitte warte eine Stunde.', 429);
    const { grund } = await meldenAn(salon, key, c);
    const melden = !grund || salon.speicher.has('resendHook');
    salon.speicher.del('mailProbe'); // vor dem Verschicken, damit auch die Testmail gemeldet wird
    await sende(
      salon,
      key,
      {
        from: c.mail.from,
        to: c.salon.email,
        subject: titel,
        text,
        html: kundenbrief(
          c,
          { lang: 'de', titel, text, knopf: 'Zur Kundenseite', url: c.base + '/' },
          { d: T.add(salon.speicher.now().d, 1), s: 600, lang: 'de', ...ausAngebot(c.services[0]) },
          texteIn(salon, 'de', c),
        ),
      },
      undefined,
      id => salon.speicher.set('mailProbe', { id, st: 'raus', t: 0 }),
    );
    const eigene = !/@resend\.dev>?$/i.test(c.mail.from);
    const n = salon.speicher.cfg();
    salon.speicher.setCfg({ ...n, mail: { ...n.mail, ok: eigene } });
    return { melden, eigene };
  },
  async mailMelden(salon, x, { c }) {
    const key = await salon.speicher.secret('resend');
    must(key, 'Trag zuerst den Resend-Schlüssel ein.');
    must(salon.speicher.limit('melden', 20, HOUR), 'Zu viele Versuche. Bitte warte eine Stunde.', 429);
    return { melden: await meldenAn(salon, key, c) };
  },
  // Mit waTemplates reicht die App dabei ein, was Meta noch nicht kennt
  waTemplates: waVorlagen,
  waCheck: waVorlagen,
};

async function waVorlagen(salon, x, { c }) {
  const key = await salon.speicher.secret('wa');
  must(key && c.wa.phoneId && c.wa.wabaId, 'Trag zuerst alle drei Angaben von Meta ein.');
  const have = new Map(
    (await D.waStatus(salon.env, key, c.wa.wabaId)).data?.map(t => [t.name + ' ' + t.language, t.status]) || [],
  );
  const l = vorlagen(salon, c),
    frei = [];
  for (const v of l) {
    const st = have.get(`${v.name} ${v.language}`);
    if (st === 'APPROVED') frei.push(v.name);
    else if (x.op === 'waTemplates' && !st)
      await D.waTemplate(salon.env, key, c.wa.wabaId, {
        name: v.name,
        language: v.language,
        category: 'UTILITY',
        components: v.components,
      });
  }
  salon.speicher.set('waOk', frei);
  return { ok: frei.length, all: l.length };
}
