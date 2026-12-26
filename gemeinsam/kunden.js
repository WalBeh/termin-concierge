// Kunden am Telefon: wer ruft an, wann war er zuletzt da, wann kommt er gern?
// Das ergibt sich aus den Terminen, die ohnehin gespeichert sind. Länger bekannt sind nur Kunden, die dem Merken zugestimmt haben (stamm).
import './suche.js';
(root => {
  const T = root.Termin,
    S = root.Suche,
    worte = s =>
      T.fold(s || '')
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean);
  const vorbei = (b, n) => b.d < n.d || (b.d === n.d && b.s <= n.m);
  // Ein Besuch zählt, wenn er abgehakt ist oder wenn sein Ende vorbei ist und niemand „Nicht gekommen“ vermerkt hat. Viele Betriebe haken nicht ab.
  // Laufende, kommende, abgesagte und nicht wahrgenommene Termine zählen nie.
  const besucht = (b, n) => b.st === 'done' || (b.st === 'ok' && vorbei({ d: b.d, s: b.s + b.dur }, n));
  const benannt = b => !!b.name && b.name !== 'Telefonkunde';
  // Derselbe Name, egal wie geschrieben: „Yıldız Mehmet“ und „mehmet yildiz“
  const kennung = s => worte(s).sort().join(' ') || (s || '').trim().toLowerCase();
  // Könnte mit einem Teil des Namens diese Person gemeint sein? Das reicht nur zum Vorschlagen, nie zum Zuordnen.
  const teilname = (a, b) => {
    const [k, l] = [worte(a), worte(b)].sort((x, y) => x.length - y.length);
    return k.length > 0 && k.every(w => l.includes(w));
  };
  // Eine Nummer ist ein Weg zum Kunden, keine Person. Eine Person ist Nummer und Name zusammen, die Zustimmung zum Merken gilt nur für sie.
  const stammVon = (b, stamm) =>
    b.phone && benannt(b)
      ? stamm.find(k => T.phoneKey(k.phone) === T.phoneKey(b.phone) && kennung(k.name) === kennung(b.name))
      : undefined;
  // Wer steckt hinter einem Namen, wenn mehrere dieselbe Nummer haben? namen: alle Kennungen zu dieser Nummer, eigen: davon jene mit eigener Zustimmung.
  // Ein einzelnes Wort wie „Mehmet“ zählt nur dann zu „Mehmet Yıldız“, wenn sonst niemand gemeint sein kann. Ohne Namen gilt dasselbe. Im Zweifel bleibt es für sich.
  function zuordnen(namen, eigen) {
    const voll = [...namen].filter(x => x.includes(' ')),
      einer = x => {
        if (x.includes(' ') || eigen.has(x)) return x;
        const l = voll.filter(v => v.split(' ').includes(x));
        return l.length === 1 ? l[0] : x;
      };
    const personen = new Set([...namen].map(einer));
    return x => (x ? einer(x) : personen.size === 1 ? [...personen][0] : '');
  }
  // rows: Termine nach Tag und Zeit, sperren: gesperrte Nummern des Betriebs, stamm: Kunden mit gemerkten Zeiten. Zuerst Kunden ohne kommenden Termin, die neuesten vorne.
  // id: Nummer und Name, hängt also nicht von Reihenfolge oder neuen Terminen ab. vage: nur ein Vorname ohne Nummer, das können mehrere sein.
  function kunden(rows, sperren = [], n, stamm = []) {
    const m = new Map(),
      je = new Map(),
      da = rows.filter(b => b.src !== 'priv' && b.st !== 'hold' && (benannt(b) || b.phone)),
      nr = b => (b.phone ? T.phoneKey(b.phone) : ''),
      name = b => (benannt(b) ? b.name : '');
    for (const [b, s] of [...da.map(b => [b]), ...stamm.map(s => [s, true])]) {
      const x = nr(b),
        k = kennung(name(b));
      if (!x) continue;
      if (!je.has(x)) je.set(x, [new Set(), new Set()]);
      if (k) {
        je.get(x)[0].add(k);
        if (s) je.get(x)[1].add(k);
      }
    }
    for (const [x, [namen, eigen]] of je) je.set(x, zuordnen(namen, eigen));
    const person = b => {
      const x = nr(b),
        eigene = kennung(name(b)),
        wer = x ? je.get(x)(eigene) : eigene,
        key = x || 'name:' + wer;
      if (!m.has(key)) m.set(key, []);
      const l = m.get(key),
        id = `${x}|${wer}`;
      let k = l.find(k => k.id === id);
      if (!k)
        l.push(
          (k = {
            id,
            name: '',
            phone: '',
            email: [],
            adr: '',
            gefehlt: 0,
            termine: [],
            vage: !x && !wer.includes(' '),
          }),
        );
      if (name(b).length > k.name.length) k.name = name(b);
      k.phone = b.phone || k.phone;
      return k;
    };
    for (const b of da) {
      const k = person(b);
      k.lang = b.lang;
      if (!k.vage) {
        k.svc = b.svc || k.svc;
        if (b.ort === 'kunde' && b.adr) k.adr = b.adr;
      }
      if (b.email && !k.email.includes(b.email)) k.email.push(b.email);
      if (b.notiz) k.notiz = b.notiz;
      if (b.st === 'no') k.gefehlt++;
      if (besucht(b, n)) k.war = b;
      else if (!k.kommt && T.active(b) && !vorbei({ d: b.d, s: b.s + b.dur }, n)) k.kommt = b;
      k.termine.push(b);
    }
    for (const s of stamm) {
      const k = person(s);
      k.lang ||= s.lang;
      k.stamm = s;
      k.war ||= s.war || undefined;
      k.svc ||= s.war?.svc;
    }
    for (const s of sperren) {
      const l = m.get(s.phone);
      if (l) for (const k of l) k.gesperrt = s;
      else
        m.set(s.phone, [
          {
            id: s.phone + '|',
            name: s.name || '',
            phone: s.phone,
            email: [],
            adr: '',
            gefehlt: 0,
            termine: [],
            gesperrt: s,
          },
        ]);
    }
    return [...m.values()]
      .flat()
      .reverse()
      .sort((a, b) => !(a.termine.length || a.stamm) - !(b.termine.length || b.stamm) || !!a.kommt - !!b.kommt);
  }
  // Nur Ziffern getippt oder aus der Anrufliste eingefügt: eine Nummer oder ein Teil davon. Mit Punkt oder Doppelpunkt ist es eher ein Tag oder eine Uhrzeit.
  const istNummer = t => /^\s*\+?[\d\s()/-]+$/.test(t || '') && t.replace(/\D/g, '').length >= 3;
  // Wen meint der Betrieb? sicher: genau einer passt, er ist gleich gewählt. unklar: mehrere passen gut oder die Nummer ist erst ein Teil, hier muss er wählen. Ähnliches wird nur vorgeschlagen.
  function finden(alle, { name = '', nummer = '' }) {
    const genau = T.phoneOk(nummer) ? alle.filter(k => k.phone && T.phoneKey(k.phone) === T.phoneKey(nummer)) : [];
    if (genau.length) {
      const ganz = worte(name).length > 1 ? genau.filter(k => kennung(k.name) === kennung(name)) : [],
        l =
          ganz.length || !name
            ? ganz.length
              ? ganz
              : genau
            : genau.filter(k => (k.name ? teilname(k.name, name) : genau.length === 1));
      return { treffer: genau, sicher: l.length === 1 ? l[0] : null, unklar: l.length !== 1 };
    }
    const teil = !!nummer && !name,
      q = teil ? nummer : nummer ? '' : name;
    if (q.trim().length < 2) return { treffer: [], sicher: null, unklar: false };
    const ziffern = nummer.replace(/\D/g, ''),
      endet = k => +k.phone.replace(/\D/g, '').endsWith(ziffern); // meist sind es die letzten Ziffern
    const l = alle
        .map(k => [S.treffer(q, teil ? { phone: k.phone } : { name: k.name, email: k.email }), k])
        .filter(([w]) => w < 9)
        .sort((a, b) => a[0] - b[0] || (teil && endet(b[1]) - endet(a[1]))),
      gut = l.filter(([w]) => w < 2),
      voll = worte(q).length > 1 ? l.filter(([w]) => !w) : [];
    // Am Telefon hört man nicht, ob Maier, Mayer oder Meier. Klingt noch jemand ähnlich, wird nicht von selbst gewählt, außer der ganze Name stimmt genau.
    // Bei einem Teil der Nummer wird nie von selbst gewählt, es kann der Anfang einer neuen sein
    const sicher = teil ? null : voll.length === 1 ? voll[0][1] : gut.length === 1 && l.length === 1 ? gut[0][1] : null;
    return {
      treffer: l.map(x => x[1]),
      sicher,
      unklar: !sicher && (teil ? gut.length > 0 || (l.length > 0 && !T.phoneOk(nummer)) : gut.length > 0),
    };
  }
  // Wochentag und Uhrzeit der letzten fünf Besuche, neueste zuerst. Gemerkte kommen erst dazu, wenn der Termin selbst gelöscht ist, deshalb zählt keiner doppelt.
  // svc: nur Besuche mit diesem Angebot, wenn es welche gibt. Früher Gemerktes ohne Angebot zählt für alle.
  function zeiten(k, n, svc) {
    if (k.vage) return [];
    const l = [
        ...k.termine
          .filter(b => besucht(b, n))
          .reverse()
          .map(b => [T.wd(b.d), b.s, b.svc]),
        ...(k.stamm?.zeiten || []),
      ],
      nur = svc ? l.filter(z => !z[2] || z[2] === svc) : l;
    return (nur.length ? nur : l).slice(0, 5).map(z => z.slice(0, 2));
  }
  /* Rhythmus: Der vereinbarte des Kunden geht vor dem des Angebots. Gerechnet wird ab dem letzten Besuch mit diesem Angebot. */
  const zuletzt = (k, svc, n) =>
    k.termine.filter(b => b.svc === svc && besucht(b, n)).at(-1) ||
    (k.stamm?.je?.[svc]?.d ? k.stamm.je[svc] : k.war?.svc === svc ? k.war : null);
  const rhythmus = (k, s) => {
    const eigen = k?.stamm?.je?.[s.id]?.takt;
    return eigen ? { takt: eigen, eigen: true } : s.rhythmus ? { takt: s.rhythmus, eigen: false } : null;
  };
  function faellig(k, s, n) {
    const r = !k || k.vage ? null : rhythmus(k, s),
      war = r && zuletzt(k, s.id, n);
    if (!war) return null;
    const am = T.wiederAm(war.d, r.takt);
    return { am, war: war.d, ...r, vorbei: am < n.d };
  }
  // Wie oft jemand wirklich kommt. Erst ab drei Besuchen in ähnlichem Abstand, vorher wäre es geraten. Nur zum Anzeigen.
  function abstand(k, svc, n) {
    if (k.vage) return null;
    const d = [
        ...new Set(
          [k.stamm?.je?.[svc]?.d, ...k.termine.filter(b => b.svc === svc && besucht(b, n)).map(b => b.d)].filter(
            Boolean,
          ),
        ),
      ].sort(),
      l = d.slice(1).map((x, i) => T.diff(d[i], x));
    if (l.length < 2) return null;
    const mitte = l.reduce((a, b) => a + b) / l.length,
      w = Math.round(mitte / 7);
    return l.some(x => Math.abs(x - mitte) > mitte / 4)
      ? null
      : w && Math.abs(mitte - w * 7) <= 2
        ? { n: w, e: 'w' }
        : { n: Math.round(mitte), e: 't' };
  }
  /* Gemerkte Kunden pflegen. v: 2 heißt, der Kunde hat auch dem Rhythmus und der längeren Frist zugestimmt. Ohne das bleibt alles wie bisher. */
  // Ein Termin, der gleich gelöscht wird, hinterlässt nur Wochentag, Uhrzeit und den letzten Tag, bei v 2 je Angebot
  function dazu(k, b) {
    const neuer = x => !x?.d || b.d >= x.d,
      v2 = k.v === 2,
      alt = k.je?.[b.svc];
    return {
      ...k,
      lang: b.lang,
      war: neuer(k.war) ? { d: b.d, s: b.s, svc: b.svc, sname: b.sname } : k.war,
      zeiten: [[T.wd(b.d), b.s, ...(v2 ? [b.svc] : [])], ...k.zeiten],
      ...(v2 && neuer(alt) ? { je: { ...k.je, [b.svc]: { ...alt, d: b.d, s: b.s } } } : {}),
    };
  }
  // Was darf bleiben? Zwölf Monate nach dem letzten Besuch, bei v 2 und langem Rhythmus bis drei Monate nach dem passenden Tag, also höchstens 27 Monate.
  // hat: noch gespeicherte Termine dieses Kunden. Ein kommender Termin hält das Gemerkte, ein abgesagter verlängert nichts. takt: Rhythmus eines Angebots. null heißt löschen.
  const JAHR = { n: 12, e: 'm' },
    DANACH = { n: 3, e: 'm' };
  function behalten(k, hat, n, takt) {
    const zaehlt = hat.filter(b => besucht(b, n) || (T.active(b) && !vorbei({ d: b.d, s: b.s + b.dur }, n))),
      da = zaehlt.length > 0 || (!k.war && hat.length > 0);
    const frist = (d, t) => {
      const jahr = T.wiederAm(d, JAHR),
        lang = t ? T.wiederAm(T.wiederAm(d, t), DANACH) : '';
      return lang > jahr ? lang : jahr;
    };
    if (k.v !== 2) return da || (k.war && n.d <= frist(k.war.d)) ? k : null;
    const je = Object.fromEntries(
        Object.entries(k.je || {}).filter(
          ([svc, x]) => zaehlt.some(b => b.svc === svc) || !x.d || n.d <= frist(x.d, x.takt || takt(svc)),
        ),
      ),
      rest = Object.entries(je)
        .filter(([, x]) => x.d)
        .sort((a, b) => (a[1].d < b[1].d ? 1 : -1));
    if (!da && !rest.length) return null;
    const war =
      !k.war || je[k.war.svc] ? k.war : rest.length ? { d: rest[0][1].d, s: rest[0][1].s, svc: rest[0][0] } : null;
    return { ...k, war, je, zeiten: k.zeiten.filter(z => !z[2] || je[z[2]]) };
  }
  const tageszeit = s => (s < 660 ? 'vormittag' : s < 840 ? 'mittag' : s < 1020 ? 'nachmittag' : 'abend');
  // Was sich wiederholt, in Worten: Montagabend, Mittwochmittag. Ein einzelner Besuch ist noch keine Gewohnheit.
  const muster = z => [
    ...new Set(
      T.gewohnheit(z)
        .filter(g => g.n > 1)
        .map(g => T.DAYS[g.wd] + tageszeit(g.s)),
    ),
  ];
  // Zeiten zum Vorschlagen: zuerst die üblichen, dann andere Tage zur selben Uhrzeit. ziel: der Tag, um den es geht
  function passend(rows, s, dur, z, ziel, ms, regel, n = 6) {
    if (!z.length) return [];
    if (T.diff(T.wien(ms).d, ziel) > T.HORIZON - 7) ms = T.toMs(T.add(ziel, -14), 600); // lange Rhythmen liegen hinter dem, was Kunden online buchen können
    const jetzt = T.wien(ms),
      l = T.gewohnt(rows, s, dur, z, ziel, jetzt).map(x => ({ ...x, warum: x.oft ? 'wie meistens' : 'wie zuletzt' }));
    for (const x of T.folge(rows, { d: T.add(ziel, -4), s: T.gewohnheit(z)[0].s }, dur, ms, null, n, undefined, regel))
      if (l.length < n && !l.some(y => y.d === x.d)) l.push(x);
    return l;
  }
  // Die nächsten freien Zeiten. Die allererste ist immer dabei, auch wenn sie eine Lücke im Kalender lässt.
  function naechste(rows, dur, jetzt, regel, n = 6) {
    const [von, bis] = T.spanne(regel, jetzt);
    let erste;
    for (let d = von; d <= bis && !erste; d = T.add(d, 1))
      if (T.passt(regel, d)) erste = T.daySlots(rows, d, dur, jetzt, 0)[0];
    if (!erste) return [];
    const l = T.quick(rows, dur, jetzt, {}, n, null, regel).list.filter(
      x => x.d !== erste.d || Math.abs(x.s - erste.s) >= 30,
    );
    return [erste, ...l].slice(0, n);
  }
  // Wünsche zum Antippen. tage: Wochentage, teil: Tageszeit. ab: ab diesem Tag, acht Wochen lang
  const TEILE = [
    ['vm', 'Vormittag', null, 720],
    ['mi', 'Mittag', 660, 840],
    ['nm', 'Nachmittag', 780, 1080],
    ['ab', 'Abend', 960, null],
  ];
  function wunsch(tage, teil, ab) {
    const t = TEILE.find(x => x[0] === teil),
      w = {};
    if (t) {
      if (t[2]) w.from = t[2];
      if (t[3]) w.to = t[3];
    }
    if (tage.length || ab)
      w.days = Array.from({ length: T.HORIZON }, (_, i) => T.add(ab, i)).filter(
        d => !tage.length || tage.includes(T.wd(d)),
      );
    return w;
  }
  root.Kunden = {
    besucht,
    zuletzt,
    rhythmus,
    faellig,
    abstand,
    dazu,
    behalten,
    kennung,
    stammVon,
    kunden,
    istNummer,
    finden,
    zeiten,
    muster,
    passend,
    naechste,
    wunsch,
    TEILE,
  };
})(globalThis);
