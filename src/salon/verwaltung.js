// Was die Verwaltung beim Öffnen und nach jeder Änderung bekommt, und das Kalender-Abo.
import { IM_KALENDER } from '../../gemeinsam/zustand.js';
import { aboDatei } from '../kalender.js';
import { kennung } from '../kennung.js';
import * as K from '../krypto.js';
import { VERSION } from '../version.js';
import { T } from './gemeinsam.js';
import { DAY } from './hilfen.js';
import { depOn, mailOn, waFrei, waOn } from './kanaele.js';
import { istLeer } from './sicherung.js';
import { alleSprachen, paketVon } from './sprachen.js';
import { kiOffen, starteUebersetzung } from './uebersetzung.js';
import { BEISEITE_TAGE, KEEP_DAYS, SECRETS, WA_KINDS } from './vorgaben.js';

export async function uebersicht(salon, origin) {
  if (salon.env.HOST) origin = 'https://' + salon.env.HOST; // nach einem Umzug gilt die neue Adresse, auch in alten Fenstern
  let c = salon.speicher.cfg();
  const n = salon.speicher.now();
  // Die Adresse, unter der der Betrieb die App öffnet, steht in allen Links an Kunden. Eine eigene Domain gewinnt gegen workers.dev.
  if (c.base !== origin && (!c.base || !origin.endsWith('.workers.dev'))) {
    c = { ...c, base: origin };
    salon.speicher.setCfg(c);
  }
  if (!salon.speicher.get('abo')) salon.speicher.setAbo(K.random(24));
  const { mail, wa, bot, ...rest } = c,
    offen = Object.fromEntries(kiOffen(salon, c).map(x => [x.code, x.keys])),
    ki = salon.speicher.get('kiStand');
  salon.ctx.waitUntil(starteUebersetzung(salon)); // nach einem Update gleich nachholen, was fehlt
  return {
    ts: Date.now(),
    version: VERSION,
    cfg: { ...rest, mail, wa, bot },
    has: Object.fromEntries(SECRETS.map(k => [k, salon.speicher.has(k)])),
    sprachen: alleSprachen(salon, c),
    luecken: Object.fromEntries(
      c.sprachen.an
        .filter(x => x !== c.sprachen.std)
        .map(x => [x, paketVon(salon, x, c).fehlt.filter(k => ki || !offen[x]?.includes(k)).length]),
    ),
    ki: { offen: Object.values(offen).flat().length, grund: ki?.grund || null },
    sv: salon.speicher.get('sv', 0),
    on: {
      mail: mailOn(salon, c),
      wa: waOn(salon, c),
      waFrei: waFrei(salon, c),
      waNeu: waOn(salon, c) && waFrei(salon, c).length < WA_KINDS.length,
      dep: depOn(salon, c),
    },
    probe: salon.speicher.get('mailProbe')?.st && {
      st: salon.speicher.get('mailProbe').st,
      grund: salon.speicher.get('mailProbe').grund,
    },
    abo: `${c.base}/kalender/${salon.speicher.aboSchluessel()}.ics`,
    rows: salon.speicher.rows('d >= ?', T.add(n.d, -KEEP_DAYS)).map(({ consent, ip, sid, pi, url, ...b }) => b),
    offen: salon.speicher.rueckzahlungen(),
    gesichert: salon.speicher.get('gesichert'),
    leer: istLeer(salon),
    stamm: salon.speicher.stammleute(),
    beiseite: salon.speicher.get('beiseite', []).map(({ satz, am, termine }) => ({
      satz,
      am,
      termine,
      bis: am + BEISEITE_TAGE * DAY,
    })),
  };
}

export async function kalenderAbo(salon, p) {
  const t = p.match(/^\/kalender\/([\w-]{20,60})\.ics$/)?.[1],
    want = salon.speicher.aboSchluessel();
  if (!t || !want || !(await K.same(t, want))) return new Response('Nicht gefunden', { status: 404 });
  const c = salon.begin();
  return new Response(
    aboDatei(
      kennung(salon.env),
      salon.speicher
        .rows('d >= ?', T.add(salon.speicher.now().d, -KEEP_DAYS))
        .filter(b => [...IM_KALENDER, 'done'].includes(b.st)),
      c.away,
      c.salon.name,
      c.aboNeutral,
    ),
    { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store' } },
  );
}
