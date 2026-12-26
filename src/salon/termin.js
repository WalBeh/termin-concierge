// Regeln, die für jeden Termin gelten, egal wer ihn anlegt oder ändert.
import { FEST } from '../../gemeinsam/zustand.js';
import { S, T } from './gemeinsam.js';
import { HOUR, isDay, isMin, kunde } from './hilfen.js';
import { texteIn } from './sprachen.js';

// regel: die Leistung mit ihrem Zeitraum und ihrer Pause
export function pruefeZeit(b, dur, c, now, rows, skip, regel) {
  kunde(isDay(b.d) && isMin(b.s, 1), 'fehler.allgemein');
  const ok =
    T.buchbar(regel, b.d, now) &&
    T.isFree(rows, b.d, b.s, dur, now, T.WEB_LEAD, skip) &&
    T.online(c, rows, b, dur, skip);
  kunde(ok, 'fehler.vergeben', 409, { taken: true });
}

// Beim Verschieben zählt, was heute für die Leistung gilt. Ist sie gelöscht, der Zeitraum von damals.
export function regel(b) {
  return T.svc(b.svc) || b;
}

export function ausAngebot(s) {
  return {
    ...(s.von ? { von: s.von, bis: s.bis } : {}),
    dur: s.dur,
    puf: s.puf,
    plan: s.plan,
    svc: s.id,
    sname: s.name,
    price: s.price,
    ab: s.ab,
    ort: s.ort,
    ...(s.ort === 'hier' && s.wo ? { adr: s.wo } : {}),
  };
}

export function gesperrt(phone, c) {
  return !!phone && c.sperrliste.some(x => x.phone === T.phoneKey(phone));
}

// Hat der Betrieb abgesagt, trifft den Kunden keine Absagefrist
export function zuSpaet(b, c) {
  return b.st !== 'vor' && !b.kulant && T.toMs(b.d, b.s) - Date.now() < c.cancel * HOUR;
}

export function knapp(salon, d, s) {
  return T.toMs(d, s) - Date.now() < salon.speicher.cfg().cancel * HOUR;
}

export function anfrageBis(salon, b, c = salon.speicher.cfg()) {
  return T.anfrageBis(Date.now(), c.anfrageFrist, b.d, b.s);
}

export function verschiebe(salon, b, d, s) {
  const m = { ...b.msg };
  delete m.erinnerung;
  if (m.verschoben) delete m.verschoben;
  return salon.speicher.save({ ...b, d, s, seq: (b.seq || 0) + 1, wait: false, kulant: false, msg: m });
}

export function titelVon(salon, b, c) {
  return S.fuelle(texteIn(salon, b.lang, c)['termin.name'], { betrieb: c.salon.name });
}

// Zeigt der Betrieb seine Adresse erst, wenn der Termin steht, fehlt sie bis dahin überall: Seite, Kalenderdatei und E-Mail. Danach steht sie am Termin.
export function sicht(b, c) {
  if (!c.adrSpaet || (b.ort || 'hier') !== 'hier')
    return { b, salon: c.adrSpaet ? { ...c.salon, street: '' } : c.salon };
  if (![...FEST, 'vor'].includes(b.st)) {
    const { adr, ...r } = b;
    return { b: r, salon: { ...c.salon, street: '' } };
  }
  return {
    b: {
      ...b,
      adr:
        b.adr || (c.salon.street ? [c.salon.name, c.salon.street, c.salon.city].filter(Boolean).join(', ') : undefined),
    },
    salon: { ...c.salon, street: '' },
  };
}
