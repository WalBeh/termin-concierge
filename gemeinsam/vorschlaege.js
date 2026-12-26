// Terminvorschläge für Kunden und Betrieb: lückenarm, nach Wunsch, Rhythmus, Gewohnheit oder als Folgetermin nach einer Absage.
import { WEB_LEAD, buchbar, hours, passt, spanne } from './stand.js';
import { candidates, daySlots, load, waste } from './verfuegbarkeit.js';
import { add, diff, toMs, vorlauf, wd, wiederAm, wien } from './zeit.js';

// Bis zu drei Vorschläge für Kunden, jeder mit ehrlichem Grund
export function suggest(bs, dur, now, wish = {}, opt = {}) {
  const ok = opt.ok || (() => true);
  let c = candidates(bs, dur, now, opt.lead ?? WEB_LEAD, wish, opt.skip, opt.s).filter(ok),
    exact = true;
  if (!c.length) {
    exact = false;
    c = candidates(bs, dur, now, opt.lead ?? WEB_LEAD, { ...wish, days: null, svc: null }, opt.skip, opt.s).filter(ok);
  }
  if (!c.length) c = candidates(bs, dur, now, opt.lead ?? WEB_LEAD, {}, opt.skip, opt.s).filter(ok);
  if (!c.length) return { list: [], exact: false };
  const neat = c.filter(x => !waste(bs, x.d, x.s, dur, opt.skip).bad);
  if (neat.length) c = neat;
  const target = wish.days ? wish.days[0] : opt.around ? opt.around.d : null;
  const out = [];
  const put = (x, why, icon) => {
    if (x && out.length < 3 && !out.some(o => o.d === x.d && Math.abs(o.s - x.s) < 60)) {
      out.push({ ...x, why, icon });
      return true;
    }
  };
  c.forEach(x => {
    x.w = waste(bs, x.d, x.s, dur, opt.skip);
  });
  const at = wish.at ?? null;
  if (at != null || opt.around) {
    const a = at ?? opt.around.s,
      base = target || c[0].d;
    const dist = x => Math.abs(diff(base, x.d)) * (target ? 200 : 45) + Math.abs(x.s - a);
    const s = [...c].sort((x, y) => dist(x) - dist(y));
    const full = x => x.s === a && (!target || x.d === target);
    for (const x of s)
      if (
        put(x, full(x) && exact ? (opt.around ? 'rhythmus' : 'genau') : 'nah', full(x) ? 'check' : 'clock') &&
        out.length === 3
      )
        break;
    return { list: out, exact: exact && full(s[0]) };
  }
  const pool = exact || !target ? c : [...c].sort((x, y) => Math.abs(diff(target, x.d)) - Math.abs(diff(target, y.d)));
  const first = pool.find(x => x.w.bad === 0 && x.d === pool[0].d && x.s - pool[0].s <= 30) || pool[0];
  put(first, exact ? (first.s === pool[0].s ? 'frueh' : 'bald') : 'nah', 'zap');
  const start = spanne(opt.s, now)[0],
    near = pool.filter(x => diff(start, x.d) <= 14 || wish.days);
  put(
    near.filter(x => x.w.touch && !x.w.bad).find(x => !out.some(o => o.d === x.d)) ||
      near.find(x => x.w.touch && !x.w.bad && Math.abs(x.s - first.s) >= 60),
    'luecke',
    'puzzle',
  );
  const quiet = [...near]
    .filter(x => !out.some(o => o.d === x.d))
    .sort((a, b) => load(bs, a.d) - load(bs, b.d) || a.w.bad - b.w.bad)[0];
  if (quiet && load(bs, quiet.d) < 0.5) put(quiet, 'ruhig', 'coffee');
  for (const x of near) if (out.length < 3 && !x.w.bad) put(x, 'auch', 'clock');
  return { list: out, exact };
}

// Übliche Zeiten eines Kunden. zeiten: [[Wochentag, Minute], …], neueste zuerst. Ähnliche Zeiten am selben Wochentag zählen zusammen, das Häufigste kommt zuerst.
const NAHE = 90;
export function gewohnheit(zeiten) {
  const l = [];
  for (const [w, s] of zeiten) {
    const g = l.find(g => g.wd === w && Math.abs(g.s - s) <= NAHE);
    if (g) g.n++;
    else l.push({ wd: w, s: s, n: 1 });
  }
  return l.sort((a, b) => b.n - a.n); // bei Gleichstand bleibt das Neuere vorne
}
// Freie Zeiten, die dazu passen: je Gewohnheit eine, so nah wie möglich am passenden Tag. oft: Der Kunde war dort schon mindestens zweimal.
export function gewohnt(bs, svc, dur, zeiten, ziel, now, ok = () => true, tage = 7) {
  const r = [];
  for (const g of gewohnheit(zeiten)) {
    const l = [];
    for (let i = -tage; i <= tage; i++) {
      const d = add(ziel, i);
      if (d >= now.d && wd(d) === g.wd && buchbar(svc, d, now))
        l.push(...daySlots(bs, d, dur, now, WEB_LEAD).filter(x => Math.abs(x.s - g.s) <= NAHE && ok(x)));
    }
    const neat = l.filter(x => !waste(bs, x.d, x.s, dur).bad),
      fern = x => Math.abs(diff(ziel, x.d)) * 200 + Math.abs(x.s - g.s),
      x = (neat.length ? neat : l).sort((a, b) => fern(a) - fern(b))[0];
    if (x && r.length < 3) r.push({ d: x.d, s: x.s, oft: g.n > 1 });
  }
  return r;
}

// Wiederkommen im Rhythmus der Leistung, möglichst zur gewohnten Zeit. Ohne Rhythmus vier bis fünf Wochen nach dem letzten Termin.
export function rhythm(bs, last, dur, now, ok = () => true, takt) {
  const ziel = takt ? wiederAm(last.d, takt) : add(last.d, 35),
    late = ziel < now.d,
    from = late ? now.d : add(ziel, takt ? -Math.min(7, vorlauf(last.d, takt)) : -7),
    to = late ? add(now.d, 14) : ziel,
    r = [];
  for (let d = from < now.d ? now.d : from; d <= to; d = add(d, 1)) {
    const s = daySlots(bs, d, dur, now, WEB_LEAD).filter(ok),
      neat = s.filter(x => !waste(bs, d, x.s, dur).bad);
    const best = (neat.length ? neat : s).sort((a, b) => Math.abs(a.s - last.s) - Math.abs(b.s - last.s))[0];
    const n = diff(last.d, d);
    if (best)
      r.push({
        ...best,
        why: late ? 'wieder' : takt ? 'rhythmus' : n === 28 ? 'vier' : n === 35 ? 'fuenf' : 'gutvier',
        rank: Math.abs(best.s - last.s) + ((takt ? diff(d, ziel) : n) % 7 ? 90 : 0),
      });
  }
  // Ist die Zeit ganz zu, etwa im Urlaub, das Nächste danach
  for (let d = add(to, 1), i = 0; !r.length && i < 42; i++, d = add(d, 1)) {
    const s = daySlots(bs, d, dur, now, WEB_LEAD)
      .filter(ok)
      .sort((a, b) => Math.abs(a.s - last.s) - Math.abs(b.s - last.s))[0];
    if (s) r.push({ ...s, why: 'danach', rank: 0 });
  }
  return r
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 3)
    .sort((a, b) => (a.d < b.d ? -1 : 1));
}

// Absage mit Folgetermin: Bis wann ein Vorschlag gilt, 48 Stunden, höchstens bis 3 Stunden davor. null = zu knapp, das geht nur am Telefon.
export function frist(ms, d, s) {
  let e = Math.min(ms + 48 * 36e5, toMs(d, s) - 3 * 36e5);
  e -= e % 9e5;
  return e > ms + 9e5 ? e : null;
}
// Bis wann eine Anfrage beantwortet sein muss: std Stunden, aber nie an einem geschlossenen Tag und höchstens bis eine halbe Stunde vor dem Termin
export function anfrageBis(ms, std, d, s) {
  let { d: t, m } = wien(ms + std * 36e5);
  for (let i = 0; i < 60 && t < d && !hours(t); i++) t = add(t, 1);
  return Math.max(ms, Math.min(toMs(t, Math.ceil(m / 15) * 15), toMs(d, s) - 18e5));
}
// Bis zu n Folgetermine an verschiedenen Tagen nach dem alten Termin, bald und möglichst zur selben Uhrzeit
export function folge(bs, alt, dur, ms, skip, n = 3, ok = () => true, s) {
  const now = wien(ms),
    r = [],
    [von, bis] = spanne(s, now),
    ab = add(alt.d < now.d ? now.d : alt.d, 1);
  let tage = 0;
  for (let d = ab > von ? ab : von; d <= bis; d = add(d, 1)) {
    if (!hours(d) || !passt(s, d)) continue;
    const x = daySlots(bs, d, dur, now, 0, skip)
      .filter(x => frist(ms, x.d, x.s) && ok(x))
      .sort(
        (a, b) =>
          Math.abs(a.s - alt.s) - Math.abs(b.s - alt.s) ||
          waste(bs, d, a.s, dur, skip).bad - waste(bs, d, b.s, dur, skip).bad,
      )[0];
    if (x) r.push({ ...x, w: Math.abs(x.s - alt.s) + 30 * tage });
    tage++;
  }
  return r
    .sort((a, b) => a.w - b.w)
    .slice(0, n)
    .sort((a, b) => (a.d < b.d ? -1 : 1))
    .map(({ d, s }) => ({ d, s }));
}

// Für den Betrieb am Telefon: bis zu n Zeiten, gestreut, lückenarm, nah am Wunsch.
// Nennt der Betrieb selbst einen Tag, gilt der, auch weit voraus oder außerhalb des Zeitraums der Leistung s.
export function quick(bs, dur, now, wish = {}, n = 6, skip, s) {
  const tage = wish.days?.length ? [...wish.days].sort() : null;
  let c = candidates(bs, dur, now, 0, wish, skip, tage ? { von: tage[0], bis: tage.at(-1) } : s),
    exact = c.length > 0;
  if (!exact) c = candidates(bs, dur, now, 0, {}, skip, s);
  const base = wish.days ? wish.days[0] : c[0]?.d;
  c.forEach(x => {
    x.w = waste(bs, x.d, x.s, dur, skip);
  });
  if (wish.at != null) {
    const p = x => Math.abs(diff(base, x.d)) * 200 + Math.abs(x.s - wish.at);
    c.sort((a, b) => p(a) - p(b));
    const hit = c[0] && c[0].s === wish.at && (!wish.days || c[0].d === base);
    return { list: c.slice(0, n), hit };
  }
  if (!exact && base) c.sort((a, b) => Math.abs(diff(base, a.d)) - Math.abs(diff(base, b.d)) || a.s - b.s);
  const out = [],
    per = {},
    max = wish.days && wish.days.length === 1 && exact ? n : 2;
  for (const x of c) {
    if (out.length >= n) break;
    if (x.w.bad || (per[x.d] || 0) >= max || out.some(o => o.d === x.d && Math.abs(o.s - x.s) < Math.max(30, dur)))
      continue;
    out.push(x);
    per[x.d] = (per[x.d] || 0) + 1;
  }
  for (const x of c) if (!out.length || (out.length < Math.min(n, 3) && !out.includes(x))) out.push(x);
  return { list: out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.s - b.s)), hit: false, exact };
}
