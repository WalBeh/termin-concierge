// Kunden: Zeiten merken, sperren, suchen, auf Wunsch löschen, Daten eines verlorenen Schlüssels.
import * as K from '../../krypto.js';
import { T } from '../gemeinsam.js';
import { json, MIN, must, str } from '../hilfen.js';
import { alleKennungen, kundeFinden, kundeLoeschen, spurenZeigen } from '../loeschen.js';
import { beiseiteWeg, zurueckholen } from '../schluessel.js';

export const aktionen = {
  // Der Kunde hat zugestimmt, dass seine Zeiten länger bekannt bleiben, oder er möchte es nicht mehr
  merken(salon, x, { b, now, need }) {
    need();
    must(b.src !== 'priv', 'Das ist deine eigene Zeit.');
    must(
      b.phone && T.phoneOk(b.phone) && b.name && b.name !== 'Telefonkunde',
      'Dafür braucht es Name und Handynummer.',
    );
    if (!salon.speicher.stammVon(b))
      salon.speicher.legeStamm({
        id: 'k' + K.random(9),
        name: b.name,
        phone: b.phone,
        lang: b.lang,
        seit: now.d,
        v: 2,
        war: null,
        zeiten: [],
        je: {},
      });
  },
  // Neues Ja eines Kunden, der noch nach der alten Regel zugestimmt hat
  merkenNeu(salon, x, { now, gemerkt }) {
    const k = gemerkt();
    if (k.v !== 2)
      salon.speicher.legeStamm({
        ...k,
        v: 2,
        seit: now.d,
        je: k.war ? { [k.war.svc]: { d: k.war.d, s: k.war.s } } : {},
      });
  },
  // Vereinbarter Rhythmus für ein Angebot. Ohne takt gilt wieder der des Angebots.
  stammTakt(salon, x, { gemerkt }) {
    const k = gemerkt();
    must(k.v === 2, 'Dafür braucht es ein neues Ja des Kunden.');
    must(T.svc(x.svc), 'Dieses Angebot gibt es nicht.');
    must(!x.takt || T.rhythmusOk(x.takt), 'Bitte prüf den Rhythmus.');
    const { takt, ...rest } = k.je?.[x.svc] || {},
      je = { ...k.je, [x.svc]: x.takt ? { ...rest, takt: { n: x.takt.n, e: x.takt.e } } : rest };
    if (!Object.keys(je[x.svc]).length) delete je[x.svc];
    salon.speicher.legeStamm({ ...k, je });
  },
  merkenWeg(salon, x) {
    salon.speicher.stammWeg(str(x.stamm, 40));
  },
  // Gesperrte Nummern können online weder buchen noch verschieben. Bestehende Termine bleiben, bis der Betrieb sie absagt.
  sperren(salon, x, { b, c, now }) {
    const phone = T.phoneKey(String(b ? b.phone || '' : x.phone || ''));
    must(T.phoneOk(phone), 'Bitte prüf die Handynummer.');
    must(c.sperrliste.length < 500, 'Mehr als 500 Sperren gehen nicht.');
    salon.speicher.setCfg({
      ...c,
      sperrliste: [
        { phone, name: b ? b.name : str(x.name, 60), grund: str(x.grund, 120), seit: now.d },
        ...c.sperrliste.filter(s => s.phone !== phone),
      ],
    });
  },
  entsperren(salon, x, { c }) {
    salon.speicher.setCfg({ ...c, sperrliste: c.sperrliste.filter(s => s.phone !== x.phone) });
  },
  async kundeFinden(salon, x) {
    const k = await alleKennungen(salon, x);
    return json({ ok: true, ...kundeFinden(salon, x, salon.speicher.cfg(), k) });
  },
  async kundeSuche(salon, x) {
    const k = await alleKennungen(salon, x);
    return json({ ok: true, ...spurenZeigen(salon, x, salon.speicher.cfg(), k) });
  },
  async kundeLoeschen(salon, x) {
    const k = await alleKennungen(salon, x);
    return kundeLoeschen(salon, x, salon.speicher.cfg(), k);
  },
  // Daten eines verlorenen Schlüssels: mit dem gefundenen zurückholen oder endgültig löschen
  alteDaten(salon, x) {
    must(salon.speicher.limit('schluessel', 30, 15 * MIN), 'Zu viele Versuche. Bitte warte eine Viertelstunde.', 429);
    const out = zurueckholen(salon, str(x.schluessel, 80));
    salon.back = null;
    return out;
  },
  alteDatenWeg(salon, x) {
    must(
      salon.speicher.get('beiseite', []).some(s => s.satz === x.satz),
      'Diese Daten gibt es nicht mehr.',
      409,
    );
    must(str(x.wort, 20).toUpperCase() === 'LÖSCHEN', 'Bitte tipp das Wort genau so ein.');
    beiseiteWeg(salon, x.satz);
  },
};
