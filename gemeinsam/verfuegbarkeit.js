// Freie Zeiten, Auslastung, Verlängern bestehender Termine und Buchungsprofile je Tageshälfte.
import { OPEN, STEP, cfg, hours, passt, planen, span, spanne } from './stand.js';
import { add, wd, weekOf } from './zeit.js';
import { BELEGT } from './zustand.js';

// Belegt den Platz: fest, erledigt, kurz reserviert, Anfrage, wartet auf Bestätigung/Zahlung, vorgeschlagener Folgetermin
export const active = b => BELEGT.includes(b.st);

// Zeiten, in denen kein Platz mehr frei ist, zusammengefasst und mit Pause
export function busy(bs, d, skip, plaetze = cfg.plaetze) {
  const l = bs
      .filter(b => b.d === d && active(b) && b.id !== skip)
      .map(b => [b.s, b.s + span(b), b.voll ? plaetze : 1]),
    o = OPEN[wd(d)],
    r = [];
  if (plaetze > 1) {
    const p = l
      .flatMap(([a, b, n]) => [
        [a, n],
        [b, -n],
      ])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let n = 0,
      ab = null;
    for (const [m, x] of p) {
      n += x;
      if (n >= plaetze && ab == null) ab = m;
      else if (n < plaetze && ab != null) {
        if (m > ab) r.push([ab, m]);
        ab = null;
      }
    }
  } else r.push(...l);
  if (o?.[2] != null) r.push([o[2], o[3]]);
  return r.sort((a, b) => a[0] - b[0]);
}

export function isFree(bs, d, s, dur, now, lead = 0, skip) {
  const o = hours(d);
  if (!o || s < o[0] || s + dur > o[1] || d < now.d || (d === now.d && s < now.m + lead)) return false;
  return !busy(bs, d, skip).some(([a, b]) => s < b && s + dur > a);
}

// Neue Dauer für einen bestehenden Termin, der Beginn bleibt. Geprüft wird nur die Zeit, die dazukommt: Für die bisherige hat er seinen Platz schon.
// frei: bis zu dieser Minute ist Platz, wer: was danach im Weg steht, zu: reicht in die Pause oder über die Öffnungszeit hinaus
export function dehnen(bs, b, dur, plaetze = cfg.plaetze) {
  const alt = b.s + span(b),
    neu = planen(dur) + (b.puf || 0),
    plan = dur > b.dur ? Math.max(neu, span(b)) : Math.min(neu, span(b)),
    ende = b.s + plan;
  const andere = bs.filter(x => x.d === b.d && x.id !== b.id && active(x) && x.s + span(x) > alt),
    um = m => andere.filter(x => x.s <= m && x.s + span(x) > m);
  const frei =
    [alt, ...andere.map(x => x.s).filter(s => s > alt)]
      .sort((x, y) => x - y)
      .find(m => um(m).reduce((n, x) => n + (x.voll ? plaetze : 1), 0) >= plaetze) ?? 1440;
  const o = hours(b.d),
    zu =
      ende <= alt ? null : !o || ende > o[1] ? 'schluss' : o[2] != null && alt < o[3] && ende > o[2] ? 'pause' : null;
  return {
    plan,
    ende,
    frei,
    wer: frei < 1440 ? um(frei) : [],
    passt: ende <= alt || (ende <= frei && b.s + dur <= 1440),
    zu,
  };
}

export function daySlots(bs, d, dur, now, lead, skip) {
  const o = hours(d),
    r = [];
  if (!o) return r;
  // Viertelstunden ab Öffnung, dazu lückenlos an andere Termine und an das Tagesende angeschlossen
  const z = new Set(),
    l = busy(bs, d, skip);
  for (let s = o[0]; s + dur <= o[1]; s += STEP) z.add(s);
  if (dur % STEP || l.some(x => (x[0] - o[0]) % STEP || (x[1] - o[0]) % STEP))
    for (const a of [o[0], ...l.map(x => x[1])])
      for (let s = a; s + dur <= o[1] && !l.some(x => s < x[1] && s + dur > x[0]); s += dur) z.add(s);
  for (const s of [...z].sort((a, b) => a - b)) if (isFree(bs, d, s, dur, now, lead, skip)) r.push({ d, s });
  return r;
}

// Wie viele weitere Termine durch diese Zeit unnötig wegfallen; 0 = passt sauber
export function waste(bs, d, s, dur, skip) {
  const o = hours(d),
    b = busy(bs, d, skip);
  const before = s - Math.max(o[0], ...b.filter(x => x[1] <= s).map(x => x[1]));
  const after = Math.min(o[1], ...b.filter(x => x[0] >= s + dur).map(x => x[0])) - (s + dur);
  const fit = n => Math.floor(n / cfg.dur);
  return { bad: Math.max(0, fit(before + after) - fit(before) - fit(after)), touch: before === 0 || after === 0 };
}

// Anteil belegter Zeit zwischen a und b, von 0 bis 1. Pausen zählen nicht mit, null = nur Pause.
function anteil(bs, d, a, b) {
  const o = OPEN[wd(d)],
    p = o?.[2] != null ? Math.max(0, Math.min(b, o[3]) - Math.max(a, o[2])) : 0,
    zeit = (b - a - p) * cfg.plaetze;
  if (zeit <= 0) return null;
  return Math.min(
    1,
    bs.reduce(
      (n, x) =>
        x.d === d && active(x)
          ? n + Math.max(0, Math.min(b, x.s + span(x)) - Math.max(a, x.s)) * (x.voll ? cfg.plaetze : 1)
          : n,
      0,
    ) / zeit,
  );
}
export const load = (bs, d) => {
  const o = hours(d);
  return o ? (anteil(bs, d, o[0], o[1]) ?? 1) : 1;
};
// Der Tag in n gleich langen Stücken, für die Auslastung im Kalender
export const streifen = (bs, d, n = 6) => {
  const o = hours(d);
  return o
    ? Array.from({ length: n }, (_, i) =>
        anteil(bs, d, o[0] + ((o[1] - o[0]) * i) / n, o[0] + ((o[1] - o[0]) * (i + 1)) / n),
      )
    : [];
};

export function matches(w, c, dur) {
  if (w.days && !w.days.includes(c.d)) return false;
  if (w.from != null && c.s < w.from) return false;
  if (w.to != null && c.s + dur > w.to) return false;
  return true;
}

// s: die Leistung, wenn nur ihre Tage zählen sollen
export function candidates(bs, dur, now, lead, wish = {}, skip, s) {
  const r = [],
    [von, bis] = spanne(s, now);
  for (let d = von; d <= bis; d = add(d, 1))
    if (passt(s, d)) for (const c of daySlots(bs, d, dur, now, lead, skip)) if (matches(wish, c, dur)) r.push(c);
  return r;
}

// Buchungsprofile: begrenzen nur, was Kunden selbst buchen, nie die eigenen Einträge des Betriebs.
// vm und nm sagen je Tageshälfte, wie viel online geht: null = offen, 0 = zu, sonst höchstens so viele Termine.
export const MITTAG = 720,
  PROFILE = [
    { id: 'offen', name: 'Alles offen', farbe: 'gruen', vm: null, nm: null },
    { id: 'vormittag', name: 'Nur vormittags', farbe: 'gelb', vm: null, nm: 0 },
    { id: 'nachmittag', name: 'Nur nachmittags', farbe: 'blau', vm: 0, nm: null },
    { id: 'ruhig', name: 'Ruhiger Nachmittag', farbe: 'lila', vm: null, nm: 2 },
  ];
export const ausnahme = (c, d) => (c.tage[d] !== c.std && c.profile.find(p => p.id === c.tage[d])) || null;
export const profil = (c, d) => ausnahme(c, d) || c.profile.find(p => p.id === c.std) || c.profile[0];
// Alle Kundentermine zählen, auch selbst eingetragene. Ein Termin gehört zu der Hälfte, in der er beginnt.
export const zahlHaelfte = (bs, d, nm, skip) =>
  bs.filter(b => b.d === d && b.src !== 'priv' && active(b) && b.id !== skip && b.s >= MITTAG === !!nm).length;
// Stand der beiden Hälften für Kunden: 0 = offen, 1 = Höchstzahl erreicht, 2 = zu
export const haelften = (c, bs, d, skip) => {
  const p = profil(c, d);
  return [p.vm, p.nm].map((n, i) => (n == null ? 0 : n === 0 ? 2 : zahlHaelfte(bs, d, i, skip) >= n ? 1 : 0));
};
// In eine geschlossene Hälfte darf ein Termin auch nicht hineinreichen
export const erlaubt = (h, s, dur) => !h || (s < MITTAG ? !h[0] && (h[1] !== 2 || s + dur <= MITTAG) : !h[1]);
export const onlineCount = (bs, d, skip) =>
  bs.filter(b => b.src === 'web' && active(b) && b.id !== skip && weekOf(b.d) === weekOf(d)).length;
// c: Einstellungen mit profile, std, tage und prof.max (höchstens so viele online gebuchte Termine pro Woche)
export const online = (c, bs, x, dur, skip) =>
  erlaubt(haelften(c, bs, x.d, skip), x.s, dur) && (!c.prof.max || onlineCount(bs, x.d, skip) < c.prof.max);
