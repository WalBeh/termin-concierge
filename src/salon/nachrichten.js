// Nachrichten zu einem Termin: was der Kunde erfahren soll, auf welchem Weg und was der Betrieb selbst schicken muss.
import { brief, terminBox } from '../post.js';
import { F, T } from './gemeinsam.js';
import { str } from './hilfen.js';
import { mailAn, waFrei } from './kanaele.js';
import { GEKLAERT } from './vorgaben.js';

// Geht automatisch raus, wenn E-Mail oder WhatsApp eingerichtet ist. Sonst steht sie in der Liste des Betriebs zum Selberschicken.
export function melde(salon, b, kind, { nurAuto, extra = '' } = {}) {
  const how = kanalFuer(salon, b, kind);
  if (how) salon.speicher.queue(how, b.id, { kind, extra, ...(kind === 'laenger' ? { dur: b.dur } : {}) });
  else if (nurAuto || !b.phone || kind === 'bestaetigen') return;
  b.msg = { ...b.msg, [kind]: how ? 'auto' : 'offen' };
  if (b.post) {
    b.post = { ...b.post };
    delete b.post[kind];
  }
  if (extra) b.extra = extra;
  salon.speicher.save(b);
}

// Womit diese Nachricht automatisch rausgeht: wa, mail oder null
export function kanalFuer(salon, b, kind, c = salon.speicher.cfg()) {
  const mail = mailAn(salon, b, c);
  const wa = b.via === 'wa' && b.phone && !(mail && kind === 'bestaetigen') && waFrei(salon, c).includes(kind);
  return wa ? 'wa' : mail ? 'mail' : null;
}

export function istGeklaert(salon, b) {
  const n = salon.speicher.now(),
    msg = { ...b.msg };
  for (const k of GEKLAERT) if (msg[k] === 'offen') msg[k] = 'weg';
  // Sonst stünde der Termin für morgen gleich wieder in der Liste, diesmal zum Erinnern
  if (!msg.erinnerung && b.d <= naechster(n) && !kanalFuer(salon, b, 'erinnerung')) msg.erinnerung = 'weg';
  return salon.speicher.save({ ...b, msg, err: '' });
}

export function naechster(n) {
  let d = T.add(n.d, 1);
  for (let i = 0; i < 14 && !T.hours(d); i++) d = T.add(d, 1);
  return d;
} // der nächste offene Tag

export function gescheitert(salon, id, kind, text) {
  const b = salon.speicher.byId(id);
  if (!b) return;
  if (kind && kind !== 'bestaetigen' && kind !== 'abgesagt' && b.phone) b.msg = { ...b.msg, [kind]: 'offen' };
  salon.speicher.save({ ...b, err: str(text, 240) });
  salon.push();
}

export function kundenbrief(c, x, b, tx, aus) {
  return brief({
    ...x,
    gruss: tx['nachricht.gruss'],
    box: terminBox(b, { tx, salon: c.salon, farbe: F.toene(c.look.farbe).hell.farbe, aus }),
    salon: c.salon,
    look: c.look,
    base: c.base,
  });
}
