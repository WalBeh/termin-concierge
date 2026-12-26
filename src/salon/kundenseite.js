// Was die Kundenseite ohne persönlichen Link sieht: freie Zeiten und Angebote, dazu die Termine, die sich dieser Browser gemerkt hat.
import { KOMMEND } from '../../gemeinsam/zustand.js';
import { T } from './gemeinsam.js';
import { isDay, isMin, json, must } from './hilfen.js';
import { depOn, mailOn, waOn } from './kanaele.js';
import { alleSprachen } from './sprachen.js';
import { MEINE } from './vorgaben.js';

export function oeffentlich(salon, c = salon.speicher.cfg()) {
  const now = salon.speicher.now(),
    rows = salon.speicher.active(now),
    full = [];
  // Je Tag nur, welche Hälfte online zu ist, ohne Namen und Zahlen. Tage ohne Einschränkung fehlen.
  const halb = {},
    offen = [],
    weit = T.SERVICES.map(s => T.spanne(s, now)[1])
      .sort()
      .at(-1),
    nah = T.add(now.d, T.HORIZON); // so weit voraus, wie eine Leistung buchbar ist
  for (let d = now.d; d <= weit || d <= nah; d = T.add(d, 1)) {
    const h = T.haelften(c, rows, d);
    if (h[0] || h[1]) halb[d] = h;
    if (d <= nah && T.hours(d)) offen.push(h);
  }
  const immer = (zu, auf) => offen.length && offen.every(h => h[zu] === 2) && offen.some(h => h[auf] !== 2);
  if (c.prof.max)
    for (const w of new Set(rows.filter(b => b.src === 'web').map(b => T.weekOf(b.d))))
      if (T.onlineCount(rows, w) >= c.prof.max) full.push(w);
  return {
    t: 'state',
    ts: Date.now(),
    web: c.web,
    neu: c.setup < 9,
    open: c.open,
    cancel: c.cancel,
    frei: c.frei,
    land: c.land,
    plaetze: c.plaetze,
    part: immer(1, 0) ? 'am' : immer(0, 1) ? 'pm' : 'all',
    halb,
    full,
    away: c.away.filter(a => a.to >= now.d).map(({ from, to }) => ({ from, to })), // ohne Notiz
    services: T.SERVICES.filter(s => T.angeboten(s, now)).map(({ words, ...s }) => {
      if (c.adrSpaet && s.ort === 'hier') delete s.wo;
      return s;
    }),
    adrSpaet: c.adrSpaet,
    concierge: c.concierge.an && c.concierge.adr,
    felder: c.felder,
    produkte: c.produkte.an ? c.produkte.liste : [],
    look: c.look,
    busy: rows.flatMap(b => Array(b.voll ? c.plaetze : 1).fill([b.d, b.s, T.span(b)])),
    sprachen: alleSprachen(salon, c)
      .filter(x => c.sprachen.an.includes(x.code))
      .map(({ code, name, flagge }) => ({ code, name, flagge })),
    sprache: c.sprachen.std,
    sv: salon.speicher.get('sv', 0),
    dep: depOn(salon, c) ? c.dep.amount : 0,
    mail: mailOn(salon, c),
    melden: mailOn(salon, c) && salon.speicher.has('resendHook'),
    wa: waOn(salon, c),
    bot: salon.speicher.has('bot') ? c.bot.site : '',
    salon: { ...c.salon, ...(c.adrSpaet ? { street: '', owner: '' } : {}) },
  };
}

// Merkt sich nur im Browser des Kunden den letzten Termin und die Schlüssel zu den eigenen Terminen, 60 Tage lang
export function merkeImBrowser(salon, x, req) {
  const c = 'letzter_termin=',
    attr = '; Path=/; Secure; SameSite=Lax; Max-Age=',
    m = 'meine_termine=',
    mattr = '; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=',
    r = json({ ok: true }),
    setze = v => r.headers.append('Set-Cookie', v);
  if (!x.d) {
    setze(c + attr + 0);
    if (x.alles) setze(m + mattr + 0);
    return r;
  }
  must(isDay(x.d) && isMin(x.s, 1) && T.svc(x.svc), 'Ungültig.');
  setze(`${c}${x.d}.${x.s}.${encodeURIComponent(x.svc)}${attr}${60 * 86400}`);
  // Der Schlüssel ist der aus dem persönlichen Link. Wer ihn noch nicht hat, weil die Bestätigung fehlt, bekommt ihn hier auch nicht.
  if (x.t && salon.speicher.byToken(x.t))
    setze(m + [x.t, ...meineTokens(salon, req).filter(t => t !== x.t)].slice(0, MEINE).join('.') + mattr + 60 * 86400);
  return r;
}

// Vergangene Termine fallen gleich heraus, damit sie keinen Platz wegnehmen
export function meineTokens(salon, req) {
  return meineZeilen(salon, req).map(b => b.token);
}

export function meineZeilen(salon, req) {
  const l =
    (req.headers.get('Cookie') || '')
      .match(/(?:^|;\s*)meine_termine=([\w.-]{20,250})/)?.[1]
      .split('.')
      .slice(0, MEINE) || [];
  return l
    .map(t => salon.speicher.byToken(t))
    .filter(
      b => b && T.toMs(b.d, b.s) > Date.now() && (KOMMEND.includes(b.st) || (b.st === 'off' && b.end?.by !== 'kunde')),
    );
}

// Kommende Termine dieses Browsers mit aktuellem Stand. Vom Kunden selbst abgesagte braucht er nicht mehr zu sehen.
export function meine(salon, req) {
  return meineZeilen(salon, req)
    .sort((a, b) => T.toMs(a.d, a.s) - T.toMs(b.d, b.s))
    .map(b => ({
      token: b.token,
      d: b.d,
      s: b.s,
      svc: b.svc,
      sname: b.sname,
      st: b.st,
      alt: b.alt,
      wahl: b.st === 'off' && !!b.end?.wahl,
      ...(b.end?.by === 'frist' ? { frist: true } : {}),
    }));
}
