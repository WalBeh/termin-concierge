// Was der Wecker regelmäßig erledigt: an morgen erinnern und Altes löschen.
import { T } from './gemeinsam.js';
import { DAY } from './hilfen.js';
import { mailAn, waOn } from './kanaele.js';
import { melde, naechster } from './nachrichten.js';
import { beiseiteWeg } from './schluessel.js';
import { BEISEITE_TAGE, KEEP_DAYS, KEEP_PAID_DAYS } from './vorgaben.js';
import { stammPflegen } from './wiederkommen.js';

// Täglich um 10 Uhr: automatisch für morgen, zum Selberschicken schon für den nächsten offenen Tag
export function erinnereAnTermine(salon, n) {
  const next = naechster(n),
    morgen = T.add(n.d, 1),
    c = salon.speicher.cfg();
  for (const b of salon.speicher.rows("st = 'ok' AND d > ? AND d <= ?", n.d, next)) {
    if (b.src === 'priv' || b.msg?.erinnerung) continue;
    const auto = mailAn(salon, b, c) || (b.via === 'wa' && waOn(salon, c));
    if (auto && b.d !== morgen) continue;
    if (b.msg?.steht === 'offen') continue; // die Bestätigung steht noch in der Liste, das reicht
    melde(salon, b, 'erinnerung');
  }
}

// Kundendaten verschwinden von selbst: 30 Tage nach dem Termin, bei Nicht-Erscheinen mit Anzahlung nach 180 Tagen
export function raeumeAuf(salon, n) {
  stammPflegen(salon, n);
  salon.speicher.fristenLoeschung(T.add(n.d, -KEEP_DAYS), T.add(n.d, -KEEP_PAID_DAYS));
  for (const x of salon.speicher.get('beiseite', []))
    if (x.am < T.toMs(n.d, n.m) - BEISEITE_TAGE * DAY) beiseiteWeg(salon, x.satz);
  const c = salon.speicher.cfg(),
    away = c.away.filter(a => a.to >= T.add(n.d, -KEEP_DAYS)),
    tage = Object.fromEntries(Object.entries(c.tage).filter(([d]) => d >= n.d));
  if (away.length !== c.away.length || Object.keys(tage).length !== Object.keys(c.tage).length)
    salon.speicher.setCfg({ ...c, away, tage });
}

export function naechsterWecker(salon) {
  const n = salon.speicher.now();
  return T.toMs(n.m < 600 ? n.d : T.add(n.d, 1), 600);
}
