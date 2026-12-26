// Online buchen: Zeit reservieren, Angaben prüfen, eintragen. Zwischen dem letzten Prüfen und dem Eintragen steht kein await.
import * as D from '../dienste.js';
import * as K from '../krypto.js';
import { fremd } from '../pakete.js';
import { N, T } from './gemeinsam.js';
import { DAY, HOUR, isMail, kunde, must, str } from './hilfen.js';
import { depOn, mailOn, waOn } from './kanaele.js';
import { ansicht } from './mein-termin.js';
import { melde } from './nachrichten.js';
import { texteIn, waehleSprache } from './sprachen.js';
import { anfrageBis, ausAngebot, gesperrt, pruefeZeit } from './termin.js';
import { HOLD, MAX_HOLDS, MAX_OPEN, MAX_REQ, MAX_VERIFY, VERIFY } from './vorgaben.js';
import { kannErinnern } from './wiederkommen.js';
import { absender, sitzungVon } from './zugang.js';

export async function reserviere(salon, x, req) {
  const probe = await istProbe(salon, x, req),
    c = salon.speicher.cfg(),
    ip = await absender(salon, req);
  kunde(c.web || probe, 'fehler.aus', 403);
  gibFrei(salon, x.hid);
  const now = salon.speicher.now(),
    rows = salon.speicher.active(now),
    holds = rows.filter(b => b.st === 'hold');
  const svc = T.svc(x.svc);
  kunde(svc && T.angeboten(svc, now), 'fehler.leistung', 409);
  pruefeZeit(x, T.span(svc), c, now, rows, null, svc);
  if (probe) return { hid: null, until: Date.now() + HOLD };
  // Wer zu viel reserviert, darf weiter buchen, blockiert aber niemanden mehr
  if (
    holds.length >= MAX_HOLDS ||
    holds.filter(b => b.ip === ip).length >= 3 ||
    !salon.speicher.limit('hold:' + ip, 60, HOUR)
  )
    return { hid: null, until: null };
  const b = salon.speicher.save({
    id: 'h' + K.random(),
    d: x.d,
    s: x.s,
    dur: svc.dur,
    puf: svc.puf,
    plan: svc.plan,
    st: 'hold',
    src: 'web',
    ip,
    until: Date.now() + HOLD,
  });
  await salon.changed();
  return { hid: b.id, until: b.until };
}

export function gibFrei(salon, hid) {
  if (typeof hid === 'string') {
    const b = salon.speicher.byId(hid);
    if (b?.st === 'hold') {
      salon.speicher.drop(b.id);
      salon.push();
    }
  }
}

export async function buche(salon, x, req) {
  const probe = await istProbe(salon, x, req);
  let c = salon.speicher.cfg();
  const ip = await absender(salon, req),
    lang = waehleSprache(String(x.lang), req, c);
  kunde(c.web || probe, 'fehler.aus', 403);
  const name = str(x.name, 60),
    phone = str(x.phone, 30),
    email = str(x.email, 120).toLowerCase(),
    via = x.via === 'mail' ? 'mail' : 'wa';
  kunde(name.length >= 2 && !/https?:|www\./i.test(name), 'fehler.name', 400, { field: 'name' });
  kunde(T.phoneOk(phone), 'fehler.telefon', 400, { field: 'phone' });
  kunde(!email || isMail(email), 'fehler.email', 400, { field: 'email' });
  kunde(via === 'wa' || (email && mailOn(salon, c)), 'fehler.email', 400, { field: 'email' });
  const wmail = via === 'mail' ? email : str(x.wmail, 120).toLowerCase();
  kunde(x.wieder !== true || isMail(wmail), 'fehler.email', 400, { field: via === 'mail' ? 'email' : 'wmail' });
  kunde(!gesperrt(phone, c), 'fehler.gesperrt', 403);
  if (salon.speicher.has('bot') && c.bot.site)
    kunde(
      await D.turnstile(
        salon.env,
        await salon.speicher.secret('bot'),
        str(x.bot, 3000),
        req.headers.get('CF-Connecting-IP'),
      ).catch(() => false),
      'fehler.roboter',
      403,
      { bot: true },
    );
  // Ab hier bis zum Eintragen ohne Wartezeit
  c = salon.begin();
  const svc = T.svc(x.svc),
    now = salon.speicher.now(),
    rows = salon.speicher.active(now),
    held = rows.find(b => b.id === x.hid && b.st === 'hold');
  kunde(svc && T.angeboten(svc, now), 'fehler.leistung', 409);
  const more = angaben(x, svc, c);
  pruefeZeit(x, T.span(svc), c, now, rows, held?.id, svc);
  const open = rows.filter(
    b =>
      b.src === 'web' &&
      b.st !== 'hold' &&
      b.st !== 'done' &&
      (b.d > now.d || b.s > now.m) &&
      (T.phoneKey(b.phone) === T.phoneKey(phone) || (email && b.email === email)),
  );
  kunde(open.length < MAX_OPEN, 'fehler.zuviele', 409, { field: 'phone', n: MAX_OPEN });
  const dep = depOn(salon, c),
    voucher = dep && x.pay === 'voucher';
  if (dep) kunde(x.ok1 === true && x.ok2 === true, 'fehler.hinweise', 400, { field: 'ok1' });
  const st = voucher ? 'ok' : dep ? 'pay' : via === 'mail' || waOn(salon, c) ? 'verify' : 'req';
  // Nur mit Häkchen des Kunden. Die Adresse steht getrennt von email, damit alle anderen Nachrichten bei WhatsApp bleiben.
  const wieder = x.wieder === true && kannErinnern(salon, svc, c) ? { wieder: { email: wmail, seit: Date.now() } } : {};
  const neu = () => ({
    id: 'b' + K.random(9),
    token: K.random(),
    d: x.d,
    s: x.s,
    ...ausAngebot(svc),
    ...more,
    ...wieder,
    name,
    phone,
    email,
    lang,
    via,
    src: 'web',
    st,
    wait: x.wait === true,
    created: Date.now(),
    until:
      st === 'verify'
        ? Date.now() + VERIFY
        : st === 'pay'
          ? Date.now() + HOLD
          : st === 'req'
            ? anfrageBis(salon, x, c)
            : null,
    msg: {},
    pay: voucher ? 'voucher' : null,
    amount: dep ? c.dep.amount : 0,
    ...(dep ? { consent: { at: Date.now(), cancel: c.cancel, amount: c.dep.amount } } : {}),
    news: st === 'req' ? '' : 'neu',
  });
  // Was der Kunde danach sieht. Bei einer Anzahlung so, als wäre sie bezahlt, einen Gutschein löst die Probe nicht ein.
  if (probe)
    return {
      probe: ansicht(
        salon,
        {
          ...neu(),
          ...(['pay', 'verify'].includes(st) ? { st: 'ok', until: null } : {}),
          ...(st === 'pay' ? { pay: 'card' } : {}),
        },
        c,
      ),
      st,
    };
  const busy = 'fehler.andrang';
  if (st === 'req') kunde(rows.filter(b => b.st === 'req').length < MAX_REQ, busy, 429);
  if (st === 'verify' || st === 'pay') kunde(rows.filter(b => b.st === st).length < MAX_VERIFY, busy, 429);
  if (st === 'verify') kunde(salon.speicher.limit('verify:alle', 50, DAY), busy, 429);
  kunde(salon.speicher.limit('book:' + ip, 15, DAY), busy, 429);
  let code = null;
  if (voucher) {
    kunde(salon.speicher.limit('code:' + ip, 10, HOUR), 'fehler.versuche', 429, { field: 'code' });
    code = str(x.code, 20).toUpperCase();
    kunde(salon.speicher.gutscheinEinloesen(code), 'fehler.code', 400, { field: 'code' });
  }
  if (held) salon.speicher.drop(held.id);
  const b = salon.speicher.save(neu());
  let url = null;
  if (st === 'verify') melde(salon, b, 'bestaetigen');
  if (st === 'ok') melde(salon, b, 'steht');
  if (st === 'pay') {
    try {
      const tx = texteIn(salon, lang, c),
        back = `${c.base || new URL(req.url).origin}/#t=${b.token}`;
      const s = await D.stripe(
        salon.env,
        await salon.speicher.secret('stripe'),
        'POST',
        '/checkout/sessions',
        {
          mode: 'payment',
          success_url: back,
          cancel_url: back,
          locale: ['de', 'tr', 'en', 'it', 'fr', 'es', 'nl', 'pl', 'hu', 'hr', 'ro', 'cs', 'sk', 'sl', 'pt'].includes(
            fremd(lang),
          )
            ? fremd(lang)
            : 'auto',
          expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
          client_reference_id: b.id,
          metadata: { termin: b.id },
          ...(email ? { customer_email: email } : {}),
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: c.land === 'CH' ? 'chf' : 'eur',
                unit_amount: c.dep.amount * 100,
                product_data: {
                  name: `${tx['buchung.anzahlung']}: ${tx['inhalt.leistung.' + svc.id]}, ${N.when(b, tx)}`,
                },
              },
            },
          ],
        },
        'co-' + b.id,
      );
      salon.speicher.save({ ...b, sid: s.id, url: s.url });
      url = s.url;
    } catch (e) {
      salon.speicher.drop(b.id);
      await salon.changed();
      throw e;
    }
  }
  await salon.changed();
  // Bis zur Bestätigung geht der geheime Link nur per Nachricht raus. Sonst könnte ein Roboter selbst bestätigen.
  return { token: st === 'verify' ? null : b.token, st, url };
}

// Probebuchung des Betriebs: prüft alles wie bei einem Kunden, trägt aber nichts ein und schickt nichts. Geht nur angemeldet, auch bei ausgeschalteter Online-Buchung.
export async function istProbe(salon, x, req) {
  return x.probe === true && !must(await sitzungVon(salon, req), 'login', 401);
}

// Eigene Felder, Adresse und Produkte des Betriebs prüfen
export function angaben(x, svc, c) {
  const felder = [],
    prod = [],
    adr = svc.ort === 'kunde' ? str(x.adr, 160) : '';
  kunde(svc.ort !== 'kunde' || adr.length >= 5, 'fehler.adresse', 400, { field: 'adr' });
  for (const f of c.felder) {
    const v = x.felder?.[f.id],
      wert =
        f.typ === 'janein'
          ? v === true
            ? 'Ja'
            : ''
          : f.typ === 'auswahl'
            ? f.optionen[Number.isInteger(v) ? v : -1] || ''
            : str(v, f.typ === 'lang' ? 500 : 80);
    kunde(!f.pflicht || wert, 'fehler.feld', 400, { field: 'f_' + f.id });
    if (wert) felder.push({ label: f.label, wert });
  }
  if (c.produkte.an)
    for (const p of c.produkte.liste) {
      const n = Math.min(9, Math.max(0, x.prod?.[p.id] | 0));
      if (n) prod.push({ id: p.id, name: p.name, price: p.price, n });
    }
  return { ...(adr ? { adr } : {}), ...(felder.length ? { felder } : {}), ...(prod.length ? { prod } : {}) };
}
