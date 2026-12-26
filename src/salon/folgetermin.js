// Absagen, auch mit neuer Zeit. Zustand „vor“: d und s sind schon die neue, reservierte Zeit, alt ist die abgesagte. Ohne Ja des Kunden wird daraus nie ein Termin.
import { VEREINBART } from '../../gemeinsam/zustand.js';
import * as K from '../krypto.js';
import { S } from './gemeinsam.js';
import { melde } from './nachrichten.js';
import { preisText, texteIn } from './sprachen.js';
import { knapp } from './termin.js';

// how: money, voucher, late (keine Rückgabe), revoke (Widerruf). by: kunde, betrieb oder frist. Eine abgelaufene Anfrage merkt sich frist, dann liest der Kunde, dass niemand abgesagt hat.
export function sageAb(salon, b, how, by) {
  const was = b.st,
    wusste = b.msg?.vorschlag !== 'offen';
  if (b.alt) {
    const { alt, sperre, ...r } = b;
    b = { ...r, ...alt, seq: (b.seq || 0) + 1 };
  } // ohne Folgetermin zählt wieder das alte Datum, auch fürs Löschen
  const voucherPaid = b.pay === 'voucher';
  const c = salon.speicher.cfg(),
    tx = texteIn(salon, b.lang, c),
    preis = preisText(b.amount || 0, c, b.lang);
  let extra = '',
    end = {
      by: by === 'kunde' || was === 'req' ? by : 'betrieb',
      how: b.pay ? how : 'frei',
      ...(by !== 'kunde' && VEREINBART.includes(was) ? { wahl: true } : {}),
    };
  if (b.pay && how !== 'late') {
    if (how === 'voucher' || voucherPaid) {
      end.how = 'voucher';
      end.code = 'GS-' + K.code();
      salon.speicher.gutscheinAnlegen(end.code, b.amount);
      extra = S.fuelle(tx['nachricht.gutschein'], { code: end.code, preis });
    } else {
      salon.speicher.queue('refund', b.id, { pi: b.pi, amount: b.amount });
      extra = S.fuelle(tx['nachricht.geld'], { preis });
    }
  }
  b = salon.speicher.save({
    ...b,
    st: 'off',
    until: null,
    end,
    news:
      by === 'kunde'
        ? was === 'vor'
          ? 'ohne'
          : 'abgesagt'
        : by === 'frist' && was === 'req'
          ? 'verfallen'
          : by === 'frist' && wusste
            ? 'still'
            : '',
    msg: {},
    extra: '',
  });
  if (by === 'kunde') melde(salon, b, 'abgesagt', { nurAuto: true, extra });
  else if (b.src !== 'priv' && (by === 'betrieb' || was === 'req' || !wusste || b.pay))
    melde(salon, b, was === 'req' ? 'abgelehnt' : 'absage', { extra });
  return b;
}

// Die abgesagte Zeit bleibt zu, außer dem Teil, den der neue Termin selbst braucht
export function sperreZeit(salon, alt, plan, neu) {
  let a = alt.s,
    e = alt.s + plan;
  if (neu && neu.d === alt.d && neu.s < e && neu.s + plan > a) {
    if (neu.s > a) e = neu.s;
    else a = neu.s + plan;
  }
  return e - a < 5
    ? null
    : salon.speicher.save({
        id: 'b' + K.random(9),
        d: alt.d,
        s: a,
        dur: e - a,
        name: 'Nach Absage gesperrt',
        svc: null,
        sname: 'Privat',
        phone: '',
        src: 'priv',
        abs: true,
        st: 'ok',
        created: Date.now(),
        msg: {},
      });
}

// Der neue Termin steht. Nach einer Rückzahlung läuft er ohne Anzahlung weiter.
export function machFest(salon, b, d, s, news, still = true) {
  const zurueck = b.st === 'off',
    { alt, sperre, extra, ...r } = b;
  b = salon.speicher.save({
    ...r,
    st: 'ok',
    d,
    s,
    until: null,
    end: null,
    msg: {},
    err: '',
    news,
    wait: false,
    seq: (b.seq || 0) + 1,
    kulant: knapp(salon, d, s),
    gut: b.end?.code ? { code: b.end.code, wert: b.amount } : b.gut,
    ...(zurueck ? { pay: null, amount: 0 } : {}),
  });
  melde(salon, b, 'steht', { nurAuto: still });
  return b;
}

// Keine Antwort bis zur Frist, vom Kunden auf einen Vorschlag oder vom Betrieb auf eine Anfrage. Nur wer noch nichts weiß oder Geld zurückbekommt, braucht dazu eine Nachricht.
export function verfallen(salon, b) {
  salon.vergiss(b.id);
  return sageAb(salon, b, 'money', 'frist');
}
