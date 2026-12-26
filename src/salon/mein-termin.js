// Der eigene Termin über den persönlichen Link: ansehen, bestätigen, verschieben, absagen und auf einen Vorschlag antworten.
import { KOMMEND } from '../../gemeinsam/zustand.js';
import { terminDatei } from '../kalender.js';
import { kennung } from '../kennung.js';
import { checkPay, expirePay } from './anzahlung.js';
import { machFest, sageAb } from './folgetermin.js';
import { T } from './gemeinsam.js';
import { DAY, HOUR, isMail, json, kunde, must, str } from './hilfen.js';
import { mailAn } from './kanaele.js';
import { melde } from './nachrichten.js';
import { gesperrt, pruefeZeit, regel, sicht, titelVon, verschiebe, zuSpaet } from './termin.js';
import { kannErinnern } from './wiederkommen.js';

export function ansicht(salon, b, c) {
  const { von, bis, pause } = regel(b);
  // Was der Kunde nach dem Buchen noch dazunehmen kann, siehe „wunsch“
  const mehr =
    b.src === 'web' && ['ok', 'req'].includes(b.st) && T.toMs(b.d, b.s) > Date.now()
      ? {
          frueher: b.d > salon.speicher.now().d,
          erinnern: !b.wieder && kannErinnern(salon, T.svc(b.svc), c),
          mail: !!b.email,
        }
      : undefined;
  return {
    mehr,
    wait: !!b.wait,
    wieder: !!b.wieder || salon.speicher.vorgemerkt().some(w => w.termin === b.id),
    regel: { von, bis, pause },
    d: b.d,
    s: b.s,
    dur: b.dur,
    plan: T.span(b),
    ab: b.ab,
    ort: b.ort,
    adr: sicht(b, c).b.adr,
    prod: b.prod,
    svc: b.svc,
    sname: b.sname,
    price: b.price,
    st: b.st,
    name: b.name.split(' ')[0],
    lang: b.lang,
    via: b.via,
    mail: mailAn(salon, b, c),
    pay: b.pay,
    amount: b.pay || b.st === 'pay' ? b.amount : 0,
    halb: T.haelften(c, salon.speicher.active(), b.d, b.id),
    until: b.until,
    alt: b.alt || undefined,
    wahl: b.st === 'off' && !!b.end?.wahl,
    gut: b.gut,
    url: b.st === 'pay' ? b.url : undefined,
    late: zuSpaet(b, c),
    past: T.toMs(b.d, b.s) < Date.now(),
    revoke: b.src === 'web' && !!b.pay && Date.now() - b.created < 14 * DAY,
    end: b.end || null,
    token: b.token,
  };
}

export async function meinTermin(salon, token, what, x, post) {
  let c = salon.speicher.cfg(),
    b = salon.speicher.byToken(token);
  kunde(b, 'fehler.weg', 404);
  if (b.st === 'pay' && b.sid && !what) {
    await checkPay(salon, b).catch(() => {});
    b = salon.speicher.byId(b.id) || b;
  }
  if (what === 'termin.ics')
    return new Response(
      terminDatei(
        kennung(salon.env),
        sicht(b, c).b,
        sicht(b, c).salon,
        `${c.base}/#t=${b.token}`,
        titelVon(salon, b, c),
      ),
      {
        headers: {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': 'inline; filename="termin.ics"',
          'Cache-Control': 'no-store',
        },
      },
    );
  if (!what) return json(ansicht(salon, b, c));
  must(post, 'Nicht erlaubt.', 405);
  if (what === 'vergessen') {
    // Erinnerung an den nächsten Termin abbestellen, auch nach dem Termin. Übliche Zeiten gehören dazu.
    const wer = await salon.speicher.wer(b.phone),
      g = salon.speicher.gewohntVon(wer, b.svc);
    if (g) salon.speicher.ungewohnt(g.id);
    b = salon.speicher.byId(b.id);
    kunde(b, 'fehler.weg', 404);
    if (b.wieder) {
      const { wieder, ...r } = b;
      b = salon.speicher.save(r);
      salon.vergiss(b.id);
    }
    for (const w of salon.speicher.vorgemerkt()) if (w.termin === b.id) salon.speicher.wiederLoeschen(w.id);
    await salon.changed();
    return json(ansicht(salon, b, c));
  }
  kunde(!['move', 'waehlen'].includes(what) || !gesperrt(b.phone, c), 'fehler.gesperrt', 403);
  if (what === 'zusagen' || what === 'waehlen') {
    b = antwort(salon, b, x, what, c);
    salon.vergiss(b.id);
    await salon.changed();
    return json(ansicht(salon, b, c));
  }
  kunde(T.toMs(b.d, b.s) > Date.now(), 'fehler.vorbei', 409);
  if (what === 'wunsch') {
    // Freiwilliges, das die Seite erst nach dem Buchen anbietet: früher kommen, an den nächsten Termin erinnern
    const { mehr } = ansicht(salon, b, c);
    kunde(mehr, 'fehler.geaendert', 409);
    kunde(salon.speicher.limit('wunsch:' + b.id, 20, HOUR), 'fehler.versuche', 429);
    const email = b.email || str(x.wmail, 120).toLowerCase();
    kunde(x.wieder !== true || isMail(email), 'fehler.email', 400, { field: 'wmail' });
    b = salon.speicher.save({
      ...b,
      ...(typeof x.wait === 'boolean' && mehr.frueher ? { wait: x.wait } : {}),
      ...(x.wieder === true && mehr.erinnern ? { wieder: { email, seit: Date.now() } } : {}),
    });
    salon.vergiss(b.id);
    await salon.changed();
    return json(ansicht(salon, b, c));
  }
  if (what === 'confirm') {
    if (b.st === 'verify') {
      b = salon.speicher.save({ ...b, st: 'ok', until: null });
      melde(salon, b, 'steht');
      await salon.changed();
    }
    kunde(b.st === 'ok', 'fehler.geaendert', 409);
  } else if (what === 'cancel') {
    kunde(KOMMEND.includes(b.st), 'fehler.geaendert', 409);
    if (b.st === 'pay') {
      await expirePay(salon, b);
      b = salon.speicher.byId(b.id);
      if (!b) {
        await salon.changed();
        return json({ st: 'off', gone: true });
      }
      kunde(b.st !== 'pay', 'fehler.zahlung', 409);
    }
    if (b.st === 'verify') {
      salon.speicher.drop(b.id);
      await salon.changed();
      return json({ st: 'off', gone: true });
    }
    const how =
      x.how === 'revoke' && ansicht(salon, b, c).revoke
        ? 'revoke'
        : zuSpaet(b, c)
          ? 'late'
          : x.how === 'voucher'
            ? 'voucher'
            : 'money';
    b = sageAb(salon, b, how, 'kunde');
    await salon.changed();
  } else if (what === 'move') {
    kunde(b.st === 'ok', 'fehler.geaendert', 409);
    kunde(!zuSpaet(b, c), 'fehler.geaendert', 409);
    pruefeZeit(x, T.span(b), c, salon.speicher.now(), salon.speicher.active(), b.id, regel(b));
    b = verschiebe(salon, b, x.d, x.s);
    b.news = 'verschoben';
    salon.speicher.save(b);
    melde(salon, b, 'verschoben', { nurAuto: true });
    await salon.changed();
  }
  salon.vergiss(b.id);
  return json(ansicht(salon, b, c));
}

// Zustand „vor“: d und s sind schon die neue, reservierte Zeit, alt ist die abgesagte. Ohne Ja des Kunden wird daraus nie ein Termin.
export function antwort(salon, b, x, what, c) {
  const gleich = x.d === b.d && x.s === b.s;
  if (what === 'zusagen' && gleich && b.st === 'ok') return b; // zweimal getippt
  if (what === 'zusagen' && b.st === 'vor') {
    kunde(gleich, 'fehler.vorschlag', 409);
    return machFest(salon, b, b.d, b.s, 'zugesagt');
  }
  // Andere Zeit, auch noch nach der Frist. Die Wochengrenze für Online-Buchungen zählt hier nicht, denn abgesagt hat der Betrieb. Das Buchungsprofil des Tages gilt.
  kunde(b.st === 'vor' || (b.st === 'off' && b.end?.wahl), 'fehler.geaendert', 409);
  kunde(salon.speicher.limit('wahl:' + b.id, 20, DAY), 'fehler.versuche', 429);
  pruefeZeit(x, T.span(b), { ...c, prof: { max: 0 } }, salon.speicher.now(), salon.speicher.active(), b.id, regel(b));
  return machFest(salon, b, x.d, x.s, 'gewaehlt');
}
