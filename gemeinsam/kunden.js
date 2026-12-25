// Kunden am Telefon: wer ruft an, wann war er zuletzt da, wann kommt er gern?
// Das ergibt sich aus den Terminen, die ohnehin gespeichert sind. Länger bekannt sind nur Kunden, die dem Merken zugestimmt haben (stamm).
import './suche.js';
(root => {
  const T = root.Termin, S = root.Suche, worte = s => T.fold(s || '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const vorbei = (b, n) => b.d < n.d || (b.d === n.d && b.s <= n.m);
  const benannt = b => !!b.name && b.name !== 'Telefonkunde';
  // Derselbe Name, egal wie geschrieben: „Yıldız Mehmet“ und „mehmet yildiz“
  const kennung = s => worte(s).sort().join(' ') || (s || '').trim().toLowerCase();
  // Könnte mit einem Teil des Namens diese Person gemeint sein? Das reicht nur zum Vorschlagen, nie zum Zuordnen.
  const teilname = (a, b) => { const [k, l] = [worte(a), worte(b)].sort((x, y) => x.length - y.length); return k.length > 0 && k.every(w => l.includes(w)); };
  // Eine Nummer ist ein Weg zum Kunden, keine Person. Eine Person ist Nummer und Name zusammen, die Zustimmung zum Merken gilt nur für sie.
  const stammVon = (b, stamm) => b.phone && benannt(b) ? stamm.find(k => T.phoneKey(k.phone) === T.phoneKey(b.phone) && kennung(k.name) === kennung(b.name)) : undefined;
  // Wer steckt hinter einem Namen, wenn mehrere dieselbe Nummer haben? namen: alle Kennungen zu dieser Nummer, eigen: davon jene mit eigener Zustimmung.
  // Ein einzelnes Wort wie „Mehmet“ zählt nur dann zu „Mehmet Yıldız“, wenn sonst niemand gemeint sein kann. Ohne Namen gilt dasselbe. Im Zweifel bleibt es für sich.
  function zuordnen(namen, eigen) {
    const voll = [...namen].filter(x => x.includes(' ')), einer = x => { if (x.includes(' ') || eigen.has(x)) return x; const l = voll.filter(v => v.split(' ').includes(x)); return l.length === 1 ? l[0] : x; };
    const personen = new Set([...namen].map(einer)); return x => x ? einer(x) : personen.size === 1 ? [...personen][0] : '';
  }
  // rows: Termine nach Tag und Zeit, sperren: gesperrte Nummern des Betriebs, stamm: Kunden mit gemerkten Zeiten. Zuerst Kunden ohne kommenden Termin, die neuesten vorne.
  // id: Nummer und Name, hängt also nicht von Reihenfolge oder neuen Terminen ab. vage: nur ein Vorname ohne Nummer, das können mehrere sein.
  function kunden(rows, sperren = [], n, stamm = []) {
    const m = new Map(), je = new Map(), da = rows.filter(b => b.src !== 'priv' && b.st !== 'hold' && (benannt(b) || b.phone)), nr = b => b.phone ? T.phoneKey(b.phone) : '', name = b => benannt(b) ? b.name : '';
    for (const [b, s] of [...da.map(b => [b]), ...stamm.map(s => [s, true])]) { const x = nr(b), k = kennung(name(b)); if (!x) continue; if (!je.has(x)) je.set(x, [new Set(), new Set()]); if (k) { je.get(x)[0].add(k); if (s) je.get(x)[1].add(k); } }
    for (const [x, [namen, eigen]] of je) je.set(x, zuordnen(namen, eigen));
    const person = b => {
      const x = nr(b), eigene = kennung(name(b)), wer = x ? je.get(x)(eigene) : eigene, key = x || 'name:' + wer; if (!m.has(key)) m.set(key, []);
      const l = m.get(key), id = `${x}|${wer}`; let k = l.find(k => k.id === id); if (!k) l.push(k = { id, name: '', phone: '', email: [], adr: '', gefehlt: 0, termine: [], vage: !x && !wer.includes(' ') });
      if (name(b).length > k.name.length) k.name = name(b); k.phone = b.phone || k.phone; return k;
    };
    for (const b of da) {
      const k = person(b); k.lang = b.lang; if (!k.vage) { k.svc = b.svc || k.svc; if (b.ort === 'kunde' && b.adr) k.adr = b.adr; } if (b.email && !k.email.includes(b.email)) k.email.push(b.email); if (b.notiz) k.notiz = b.notiz;
      if (b.st === 'no') k.gefehlt++; if (['ok', 'done'].includes(b.st) && vorbei(b, n)) k.war = b; if (!k.kommt && T.active(b) && b.st !== 'done' && !vorbei(b, n)) k.kommt = b; k.termine.push(b);
    }
    for (const s of stamm) { const k = person(s); k.lang ||= s.lang; k.stamm = s; k.war ||= s.war || undefined; k.svc ||= s.war?.svc; }
    for (const s of sperren) { const l = m.get(s.phone); if (l) for (const k of l) k.gesperrt = s; else m.set(s.phone, [{ id: s.phone + '|', name: s.name || '', phone: s.phone, email: [], adr: '', gefehlt: 0, termine: [], gesperrt: s }]); }
    return [...m.values()].flat().reverse().sort((a, b) => !(a.termine.length || a.stamm) - !(b.termine.length || b.stamm) || !!a.kommt - !!b.kommt);
  }
  // Nur Ziffern getippt oder aus der Anrufliste eingefügt: eine Nummer oder ein Teil davon. Mit Punkt oder Doppelpunkt ist es eher ein Tag oder eine Uhrzeit.
  const istNummer = t => /^\s*\+?[\d\s()/-]+$/.test(t || '') && t.replace(/\D/g, '').length >= 3;
  // Wen meint der Betrieb? sicher: genau einer passt, er ist gleich gewählt. unklar: mehrere passen gut oder die Nummer ist erst ein Teil, hier muss er wählen. Ähnliches wird nur vorgeschlagen.
  function finden(alle, { name = '', nummer = '' }) {
    const genau = T.phoneOk(nummer) ? alle.filter(k => k.phone && T.phoneKey(k.phone) === T.phoneKey(nummer)) : [];
    if (genau.length) {
      const ganz = worte(name).length > 1 ? genau.filter(k => kennung(k.name) === kennung(name)) : [], l = ganz.length || !name ? ganz.length ? ganz : genau : genau.filter(k => k.name ? teilname(k.name, name) : genau.length === 1);
      return { treffer: genau, sicher: l.length === 1 ? l[0] : null, unklar: l.length !== 1 };
    }
    const teil = !!nummer && !name, q = teil ? nummer : nummer ? '' : name; if (q.trim().length < 2) return { treffer: [], sicher: null, unklar: false };
    const ziffern = nummer.replace(/\D/g, ''), endet = k => +k.phone.replace(/\D/g, '').endsWith(ziffern); // meist sind es die letzten Ziffern
    const l = alle.map(k => [S.treffer(q, teil ? { phone: k.phone } : { name: k.name, email: k.email }), k]).filter(([w]) => w < 9).sort((a, b) => a[0] - b[0] || (teil && endet(b[1]) - endet(a[1]))), gut = l.filter(([w]) => w < 2), voll = worte(q).length > 1 ? l.filter(([w]) => !w) : [];
    // Am Telefon hört man nicht, ob Maier, Mayer oder Meier. Klingt noch jemand ähnlich, wird nicht von selbst gewählt, außer der ganze Name stimmt genau.
    // Bei einem Teil der Nummer wird nie von selbst gewählt, es kann der Anfang einer neuen sein
    const sicher = teil ? null : voll.length === 1 ? voll[0][1] : gut.length === 1 && l.length === 1 ? gut[0][1] : null;
    return { treffer: l.map(x => x[1]), sicher, unklar: !sicher && (teil ? gut.length > 0 || (l.length > 0 && !T.phoneOk(nummer)) : gut.length > 0) };
  }
  // Wochentag und Uhrzeit der letzten fünf Besuche, neueste zuerst. Gemerkte kommen erst dazu, wenn der Termin selbst gelöscht ist, deshalb zählt keiner doppelt.
  const zeiten = (k, n) => k.vage ? [] : [...k.termine.filter(b => ['ok', 'done'].includes(b.st) && vorbei(b, n)).reverse().map(b => [T.wd(b.d), b.s]), ...(k.stamm?.zeiten || [])].slice(0, 5);
  const tageszeit = s => s < 660 ? 'vormittag' : s < 840 ? 'mittag' : s < 1020 ? 'nachmittag' : 'abend';
  // Was sich wiederholt, in Worten: Montagabend, Mittwochmittag. Ein einzelner Besuch ist noch keine Gewohnheit.
  const muster = z => [...new Set(T.gewohnheit(z).filter(g => g.n > 1).map(g => T.DAYS[g.wd] + tageszeit(g.s)))];
  // Zeiten zum Vorschlagen: zuerst die üblichen, dann andere Tage zur selben Uhrzeit. ziel: der Tag, um den es geht
  function passend(rows, s, dur, z, ziel, ms, regel, n = 6) {
    if (!z.length) return []; const jetzt = T.wien(ms), l = T.gewohnt(rows, s, dur, z, ziel, jetzt).map(x => ({ ...x, warum: x.oft ? 'wie meistens' : 'wie zuletzt' }));
    for (const x of T.folge(rows, { d: T.add(ziel, -4), s: T.gewohnheit(z)[0].s }, dur, ms, null, n, undefined, regel)) if (l.length < n && !l.some(y => y.d === x.d)) l.push(x);
    return l;
  }
  // Die nächsten freien Zeiten. Die allererste ist immer dabei, auch wenn sie eine Lücke im Kalender lässt.
  function naechste(rows, dur, jetzt, regel, n = 6) {
    const [von, bis] = T.spanne(regel, jetzt); let erste; for (let d = von; d <= bis && !erste; d = T.add(d, 1)) if (T.passt(regel, d)) erste = T.daySlots(rows, d, dur, jetzt, 0)[0];
    if (!erste) return []; const l = T.quick(rows, dur, jetzt, {}, n, null, regel).list.filter(x => x.d !== erste.d || Math.abs(x.s - erste.s) >= 30);
    return [erste, ...l].slice(0, n);
  }
  // Wünsche zum Antippen. tage: Wochentage, teil: Tageszeit. ab: ab diesem Tag, acht Wochen lang
  const TEILE = [['vm', 'Vormittag', null, 720], ['mi', 'Mittag', 660, 840], ['nm', 'Nachmittag', 780, 1080], ['ab', 'Abend', 960, null]];
  function wunsch(tage, teil, ab) {
    const t = TEILE.find(x => x[0] === teil), w = {}; if (t) { if (t[2]) w.from = t[2]; if (t[3]) w.to = t[3]; }
    if (tage.length || ab) w.days = Array.from({ length: T.HORIZON }, (_, i) => T.add(ab, i)).filter(d => !tage.length || tage.includes(T.wd(d))); return w;
  }
  root.Kunden = { kennung, stammVon, kunden, istNummer, finden, zeiten, muster, passend, naechste, wunsch, TEILE };
})(globalThis);
