// Was fast jede Aktion braucht: der Termin, um den es geht, die Einstellungen, alle aktiven Termine und die üblichen Prüfungen dazu.
import { sperreZeit } from '../folgetermin.js';
import { T } from '../gemeinsam.js';
import { isDay, isMin, must } from '../hilfen.js';
import { kanalFuer } from '../nachrichten.js';

export function vorgang(salon, x, session) {
  const c = salon.speicher.cfg(),
    now = salon.speicher.now(),
    rows = salon.speicher.active(now),
    b = x.id ? salon.speicher.byId(String(x.id)) : null;
  // Den Termin gibt es noch, und er ist in einem dieser Zustände
  const need = (...st) =>
    must(
      b && (!st.length || st.includes(b.st)),
      'Diesen Termin gibt es so nicht mehr. Die Ansicht ist jetzt wieder aktuell.',
      409,
    );
  const gemerkt = () => {
    const k = salon.speicher.stammleute().find(k => k.id === x.stamm);
    must(k, 'Diese Zeiten sind nicht mehr gemerkt.', 409);
    return k;
  };
  const free = (d, s, dur, skip, rs = rows) => {
    must(isDay(d) && isMin(s, 1), 'Diese Zeit gibt es nicht.');
    must(T.isFree(rs, d, s, dur, now, 0, skip), 'Diese Zeit ist inzwischen belegt.', 409);
  };
  // Geht diese Nachricht von selbst raus? Dann lässt sich die Änderung nicht mehr rückgängig machen.
  const auto = (b, kind) => kanalFuer(salon, b, kind, c) || b.pay === 'card';
  // Absagen: alte Zeit sperren oder eine frühere Sperre an die neue Zeit anpassen. Gibt zurück, was Rückgängig dafür braucht.
  const alteZeit = (neu, will) => {
    const vor = b.st === 'vor',
      da = vor && b.sperre && rows.find(r => r.id === b.sperre),
      z = da ? [b, da] : [b];
    if (da) salon.speicher.drop(da.id);
    const r = (vor ? da : will) && sperreZeit(salon, vor ? b.alt : { d: b.d, s: b.s }, T.span(b), neu);
    return { id: r?.id || null, z: r ? [{ id: r.id, neu: true }, ...z] : z };
  };
  const ohne = () => rows.filter(r => r.id !== b.id && r.id !== b.sperre);
  const nochVor = () => must(b.st !== 'ok' || T.toMs(b.d, b.s) > Date.now(), 'Dieser Termin hat schon begonnen.', 409);
  const laenge = n => {
    must(
      Number.isInteger(n) && n >= 5 && n <= 1440 && n % 5 === 0,
      'Bitte prüf die Dauer. Sie geht in Schritten von 5 Minuten.',
    );
    return n;
  };
  return { b, c, now, rows, session, need, gemerkt, free, auto, alteZeit, ohne, nochVor, laenge };
}
