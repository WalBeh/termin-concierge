// Texte für die Kundenseite: mitgelieferte Pakete, eigene Änderungen und was die KI übersetzt hat.
import { DE, PAKETE, plan, verwandt, vorlage } from '../pakete.js';
import { B, S, T } from './gemeinsam.js';
import { must } from './hilfen.js';

export function eigenesPaket(salon, code) {
  return salon.speicher.get('sprache:' + code);
}

// Alle Sprachen, mitgelieferte und eigene. Bei Deutsch zeigt die Flagge das Land des Betriebs.
export function alleSprachen(salon, c = salon.speicher.cfg()) {
  const l = Object.values(PAKETE).map(p => ({ ...p.meta, dabei: true }));
  for (const p of Object.values(salon.speicher.werte('sprache:'))) {
    const i = l.findIndex(x => x.code === p.meta.code);
    if (i < 0) l.push({ ...p.meta, dabei: false });
    else l[i] = { ...l[i], ...p.meta, geaendert: Object.keys(p.texte).length > 0 };
  }
  return l.map(x =>
    /^de(-sie)?$/.test(x.code) && !eigenesPaket(salon, x.code)?.meta.flagge
      ? { ...x, flagge: c.land.toLowerCase() }
      : x,
  );
}

// Texte einer Sprache: eigene Änderungen vor dem mitgelieferten Paket, dann die KI. Was fehlt, bleibt in der Standardsprache
export function texteIn(salon, code, c = salon.speicher.cfg(), luecken) {
  const da = x => PAKETE[x] || eigenesPaket(salon, x),
    namen = B.inhalte(c),
    eins = x => {
      const t = vonHand(salon, x, c);
      if (c.uebersetzen) for (const [k, v] of Object.entries(kiTexte(salon, x, c))) t[k] ??= v;
      return t;
    };
  if (!da(code)) code = c.sprachen.std;
  const t = eins(code);
  if (/^de/.test(code)) for (const k in namen) t[k] ??= namen[k];
  if (luecken) return t;
  return { ...DE, ...namen, ...(da(c.sprachen.std) ? eins(c.sprachen.std) : {}), ...t };
}

// Nur was Menschen übersetzt haben: das mitgelieferte Paket und eigene Änderungen
export function vonHand(salon, code, c) {
  const namen = B.inhalte(c),
    e = eigenesPaket(salon, code)?.texte || {},
    t = { ...PAKETE[code]?.texte, ...e };
  // Übersetzte Namen aus den Vorlagen gelten nur, solange der Betrieb den Namen nicht geändert hat
  for (const k in t)
    if (k.startsWith('inhalt.') && (!(k in namen) || (!(k in e) && namen[k] !== B.ORIGINAL[k]))) delete t[k];
  return t;
}

// Unter „ki:<Sprache>“ steht zu jedem Text das Original, aus dem er entstanden ist. Ändert es sich, gilt die Übersetzung von selbst nicht mehr.
export function kiGemerkt(salon, code) {
  return salon.speicher.get('ki:' + code, {});
}

export function kiQuelle(code, c) {
  return { ...(PAKETE[code] ? {} : { 'wahl.ki': DE['wahl.ki'] }), ...B.inhalte(c) };
} // in einer eigenen Sprache fehlt sonst vielleicht der Hinweis auf die KI

export function kiTexte(salon, code, c) {
  const ki = kiGemerkt(salon, code),
    q = kiQuelle(code, c);
  return Object.fromEntries(
    Object.entries(ki)
      .filter(([k, x]) => x.text && x.von === q[k])
      .map(([k, x]) => [k, x.text]),
  );
}

// Sieht ein Kunde in dieser Sprache etwas, das die KI übersetzt hat?
export function kiSichtbar(salon, code, c) {
  if (!c.uebersetzen) return false;
  const n = B.inhalte(c),
    t = vonHand(salon, code, c);
  return Object.entries(kiTexte(salon, code, c)).some(([k, v]) => k in n && t[k] == null && v !== n[k]);
}

export function waehleSprache(wunsch, req, c) {
  // Wunsch des Kunden, sonst Sprache des Browsers, sonst Standard
  const an = c.sprachen.an,
    kurz = x => x.split('-')[0];
  if (an.includes(wunsch)) return wunsch;
  if (wunsch === 'auto')
    for (const x of (req.headers.get('Accept-Language') || '')
      .toLowerCase()
      .split(',')
      .map(x => x.split(';')[0].trim())) {
      if (x && [kurz(x), verwandt(kurz(x))].includes(kurz(c.sprachen.std)) && !an.includes(kurz(x)))
        return c.sprachen.std;
      const hit = an.find(a => a === x) || an.find(a => kurz(a) === kurz(x)) || an.find(a => a === verwandt(kurz(x)));
      if (x && hit) return hit;
    }
  return c.sprachen.std;
}

export function paketVon(salon, code, c = salon.speicher.cfg()) {
  const meta = alleSprachen(salon, c).find(x => x.code === code);
  must(meta, 'Diese Sprache gibt es nicht.', 404);
  const v = vorlage(c),
    t = texteIn(salon, code, c, true);
  return {
    meta,
    texte: t,
    md: S.schreibe(meta, t, plan(c), true),
    fehlt: Object.keys(v).filter(k => !t[k]),
    eigen: Object.keys(eigenesPaket(salon, code)?.texte || {}),
    ki: c.uebersetzen ? Object.keys(kiTexte(salon, code, c)).filter(k => vonHand(salon, code, c)[k] == null) : [],
  };
}

export function preisText(n, c, l) {
  return new Intl.NumberFormat(T.LOC(l), {
    style: 'currency',
    currencyDisplay: 'narrowSymbol',
    currency: c.land === 'CH' ? 'CHF' : 'EUR',
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
  }).format(n);
}

// Ändert der Betrieb einen Namen, passen eigene Übersetzungen davon vielleicht nicht mehr. nurSehen: Welche Sprachen es träfe, ohne etwas zu löschen
export function ohneVeraltete(salon, alt, neu, nurSehen) {
  const a = B.inhalte(alt),
    n = B.inhalte(neu),
    weg = Object.keys(n).filter(k => k in a && a[k] !== n[k]),
    r = [];
  if (!weg.length) return r;
  for (const { code, name } of alleSprachen(salon, alt)) {
    const e = eigenesPaket(salon, code);
    if (e && weg.some(k => k in e.texte)) {
      r.push(name);
      if (nurSehen) continue;
      for (const k of weg) delete e.texte[k];
      salon.speicher.set('sprache:' + code, e);
    }
  }
  return r;
}
