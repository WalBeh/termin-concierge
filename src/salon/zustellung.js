// E-Mails übergeben und was Resend zur Zustellung zurückmeldet.
import * as D from '../dienste.js';
import * as K from '../krypto.js';
import { T } from './gemeinsam.js';
import { HOUR, json } from './hilfen.js';
import { anfrageBis } from './termin.js';
import { GEKLAERT, HOOK, MAX_REQ } from './vorgaben.js';

// Verschickt eine E-Mail und merkt sich mit merke(id) die Nummer, unter der Resend später meldet, was daraus wurde. Ohne eingerichtete Meldungen wird nichts gemerkt.
export function sende(salon, key, mail, id, merke) {
  const lauf = D.mail(salon.env, key, mail, id).then(r => {
      if (r.id && salon.speicher.has('resendHook')) merke(String(r.id));
    }),
    still = lauf.catch(() => {}).finally(() => salon.laeufe.delete(still));
  salon.laeufe.add(still);
  return lauf;
}

// Der Kunde rechnet inzwischen mit etwas anderem, oder die Nachricht hat sich erledigt
export function istUeberholt(b, { kind, dur = b.dur }) {
  return (
    (kind === 'bestaetigen' && b.st !== 'verify') ||
    (['steht', 'erinnerung', 'verschoben', 'laenger'].includes(kind) && b.st !== 'ok') ||
    (kind === 'laenger' && dur !== b.dur) ||
    (kind === 'vorschlag' && b.st !== 'vor') ||
    (kind === 'absage' && b.st !== 'off')
  );
}

export async function resendHook(salon, req) {
  const secret = await salon.speicher.secret('resendHook'),
    raw = await req.text(),
    ev = secret && raw.length < 200000 && (await D.resendEvent(secret, req.headers, raw));
  if (!ev) return json({ error: 'Ungültige Signatur.' }, 400);
  salon.begin();
  const z = D.zustellung(ev),
    id = z && String(ev.data?.email_id || ''),
    t = Date.parse(ev.created_at) || Date.now();
  // Resend meldet alle E-Mails des Kontos, auch die anderer Programme. Unbekanntes wird bestätigt und vergessen, sonst schaltet Resend den Eintrag ab.
  // Die Meldung kann schneller sein als die Antwort auf das Verschicken, dann kurz auf die warten.
  if (id && !gemeldet(salon, id, z, t) && salon.laeufe.size) {
    await Promise.all(salon.laeufe);
    gemeldet(salon, id, z, t);
  }
  await salon.wake();
  return json({ ok: true });
}

// Meldungen kommen doppelt oder in falscher Reihenfolge. Ein Endstand schlägt „verzögert“, von zwei Endständen gilt der jüngere.
export function gemeldet(salon, id, { st, grund, tot }, t) {
  const fest = p => ['da', 'nicht'].includes(p.st),
    neu = p => (fest(p) ? fest({ st }) && t > p.t : fest({ st }) || p.st !== st),
    stand = { id, st, t, ...(grund ? { grund } : {}) };
  const probe = salon.speicher.get('mailProbe');
  if (probe?.id === id) {
    if (neu(probe)) {
      salon.speicher.set('mailProbe', stand);
      salon.push();
    }
    return true;
  }
  let b = salon.speicher.rows().find(b => b.post && Object.values(b.post).some(p => p.id === id));
  if (!b) return false;
  const kind = Object.keys(b.post).find(k => b.post[k].id === id);
  if (!neu(b.post[kind])) return true;
  const { mailTot, ...r } = b;
  b = { ...r, post: { ...b.post, [kind]: stand }, ...(tot || (mailTot && st !== 'da') ? { mailTot: true } : {}) };
  if (st === 'nicht' && !istUeberholt(b, { kind })) {
    const k = Object.keys(b.msg || {}),
      spaeter = k.slice(k.indexOf(kind) + 1).some(x => GEKLAERT.includes(x)); // eine jüngere Nachricht nennt schon alles
    // Ohne den Link kann der Kunde nicht bestätigen. Statt nach 30 Minuten zu verfallen, wird die Buchung eine Anfrage, und der Betrieb meldet sich.
    if (kind === 'bestaetigen') {
      if (salon.speicher.rows("st = 'req'").length < MAX_REQ)
        b = { ...b, st: 'req', until: anfrageBis(salon, b), news: '' };
    } else if (kind !== 'abgesagt' && b.msg?.[kind] === 'auto' && !spaeter)
      b = {
        ...b,
        ...(b.phone ? { msg: { ...b.msg, [kind]: 'offen' } } : { err: 'Die E-Mail kam nicht an.' }),
        ...(kind === 'vorschlag' ? { until: T.toMs(b.d, b.s) - 3 * HOUR } : {}),
      };
  }
  salon.speicher.save(b);
  salon.vergiss(b.id);
  salon.push();
  return true; // „Rückgängig“ würde den Stand sonst wieder überschreiben
}

// Bei Resend eintragen. Geht das nicht, erfährt der Betrieb, woran es liegt: recht (der Schlüssel darf nur senden), voll (kein weiterer Eintrag möglich) oder sonst
export async function meldenAn(salon, key, c) {
  try {
    const s = await D.meldenAn(salon.env, key, c.base + '/api/resend');
    if (!HOOK.test(s || ''))
      return { grund: 'sonst', text: 'Resend hat keinen Schlüssel für die Meldungen geschickt.' };
    salon.speicher.set('geheim:resendHook', await K.seal(salon.env.APP_SECRET, s));
    return { grund: '' };
  } catch (e) {
    if (!(e instanceof D.DienstFehler)) throw e;
    return { grund: e.code === 'restricted_api_key' ? 'recht' : e.voll ? 'voll' : 'sonst', text: e.message };
  }
}

// Nur der eigene Eintrag verschwindet. Darf der Schlüssel das nicht, löscht ihn der Betrieb bei Resend.
export async function meldenAus(salon, c) {
  const key = await salon.speicher.secret('resend'),
    weg =
      !!key &&
      (await D.meldenAus(salon.env, key, c.base + '/api/resend').then(
        () => true,
        () => false,
      ));
  salon.speicher.del('geheim:resendHook');
  salon.speicher.del('mailProbe');
  return weg;
}
