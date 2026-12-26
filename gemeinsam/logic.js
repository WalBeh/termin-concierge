// Terminlogik ohne Oberfläche: freie Zeiten, Vorschläge, Spracheingabe.
// Läuft unverändert im Browser, im Cloudflare Worker und in Node.
(function (root) {
  // Vom Betrieb änderbar: Wochentag (0 = Sonntag) auf [von, bis, Pause von, Pause bis] in Minuten, Absagefrist in Stunden,
  // plaetze: wie viele Termine gleichzeitig möglich sind.
  // slot: übliche Länge eines Termins in Minuten, gilt für jede Leistung ohne eigene Dauer. sicher: Sicherheit in Prozent,
  // +20 verplant je Termin mehr Zeit als angegeben, -20 weniger, dann passen mehr hinein. cfg.dur ist die kürzeste verplante Zeit.
  const OPEN = {},
    cfg = { dur: 60, cancel: 48, plaetze: 1, land: 'AT', slot: 60, sicher: 0 };
  const DEFAULTS = {
    open: { 1: [540, 1020], 2: [540, 1020], 3: [540, 1020], 4: [540, 1020], 5: [540, 1020] },
    cancel: 48,
    away: [],
    frei: true,
    land: 'AT',
    plaetze: 1,
    slot: 60,
    sicher: 0,
  };
  function configure(c) {
    for (const k in OPEN) delete OPEN[k];
    Object.assign(OPEN, c.open);
    cfg.cancel = c.cancel;
    cfg.away = c.away || [];
    cfg.frei = c.frei !== false;
    cfg.land = c.land || 'AT';
    cfg.plaetze = c.plaetze || 1;
    cfg.slot = c.slot || 60;
    cfg.sicher = c.sicher || 0;
    if (c.services) setServices(c.services);
    cfg.dur = SERVICES.length ? Math.min(...SERVICES.map(span)) : 60;
  }
  // Verplante Zeit für eine Dauer: ab einer halben Stunde auf 5 Minuten gerundet, damit die Uhrzeiten rund bleiben
  const planen = (dur, sicher = cfg.sicher) => {
    const x = dur * (1 + sicher / 100);
    return Math.max(5, x >= 30 ? Math.round(x / 5) * 5 : Math.round(x));
  };
  // Zeit, die ein Termin im Kalender belegt, samt Puffer danach (Anfahrt, Aufräumen). Steht beim Termin fest und ändert sich später nicht mehr.
  const span = b => b.plan ?? (b.dur || 60) + (b.puf || 0);
  // Urlaub oder andere geschlossene Tage: [{ id, from, to, note }]. Die Notiz darf der Server nie an Kunden schicken.
  const awayOn = d =>
    (cfg.away || []).find(a => a.from <= d && d <= a.to) ||
    (cfg.frei && holiday(d) ? { from: d, to: d, note: holiday(d), feiertag: true } : undefined);
  // Bundesweite gesetzliche Feiertage. Regionale trägt der Betrieb als freie Tage ein.
  const FEST = {
    AT: {
      '01-01': 'Neujahr',
      '01-06': 'Heilige Drei Könige',
      '05-01': 'Staatsfeiertag',
      '08-15': 'Mariä Himmelfahrt',
      '10-26': 'Nationalfeiertag',
      '11-01': 'Allerheiligen',
      '12-08': 'Mariä Empfängnis',
      '12-25': 'Christtag',
      '12-26': 'Stefanitag',
    },
    DE: {
      '01-01': 'Neujahr',
      '05-01': 'Tag der Arbeit',
      '10-03': 'Tag der Deutschen Einheit',
      '12-25': '1. Weihnachtstag',
      '12-26': '2. Weihnachtstag',
    },
    CH: { '01-01': 'Neujahr', '08-01': 'Bundesfeier', '12-25': 'Weihnachten' },
  };
  const BEWEGLICH = {
    AT: { 1: 'Ostermontag', 39: 'Christi Himmelfahrt', 50: 'Pfingstmontag', 60: 'Fronleichnam' },
    DE: { '-2': 'Karfreitag', 1: 'Ostermontag', 39: 'Christi Himmelfahrt', 50: 'Pfingstmontag' },
    CH: { 39: 'Auffahrt' },
  };
  function easter(y) {
    const a = y % 19,
      b = (y / 100) | 0,
      c = y % 100,
      h = (19 * a + b - (b >> 2) - (((b - (((b + 8) / 25) | 0) + 1) / 3) | 0) + 15) % 30,
      l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - (c % 4)) % 7,
      n = h + l - 7 * (((a + 11 * h + 22 * l) / 451) | 0) + 114;
    return `${y}-${String((n / 31) | 0).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`;
  }
  const holiday = d => FEST[cfg.land]?.[d.slice(5)] || BEWEGLICH[cfg.land]?.[diff(easter(+d.slice(0, 4)), d)];
  const hours = d => (awayOn(d) ? undefined : OPEN[wd(d)]);
  const STEP = 15,
    HORIZON = 56,
    WEB_LEAD = 60;
  // Wann eine Leistung online buchbar ist. Es zählt der Tag des Termins, nicht der Tag der Buchung.
  // von, bis: gibt es nur in diesem Zeitraum. pause { von, ab }: abgeschaltet ab dem Tag von, ab dem Tag ab wieder da, ab null = bis der Betrieb sie einschaltet.
  const passt = (s, d) =>
    !s || ((!s.von || (s.von <= d && d <= s.bis)) && !(s.pause && s.pause.von <= d && (!s.pause.ab || d < s.pause.ab)));
  // Erster und letzter Tag für Kunden: acht Wochen ab heute, bei einem späteren Zeitraum acht Wochen ab dessen Beginn, nie mehr als ein Jahr voraus. Erster nach letztem = gar nicht.
  function spanne(s, now) {
    let von = s?.von > now.d ? s.von : now.d;
    const bis = [add(von, HORIZON), add(now.d, 365), s?.bis || '9999-12-31'].sort()[0];
    while (von <= bis && !passt(s, von)) von = add(von, 1);
    return [von, bis];
  }
  const buchbar = (s, d, now) => {
    const [von, bis] = spanne(s, now);
    return von <= d && d <= bis && passt(s, d);
  };
  const angeboten = (s, now) => {
    const [von, bis] = spanne(s, now);
    return von <= bis;
  };
  const SERVICES = [];
  // Suchwörter für die schnelle Eingabe. Jede Leistung wird außerdem an ihrem Namen erkannt.
  const WORDS = {
    herren: 'herrenschnitt|haarschnitt|haare schneiden|schneiden|schnitt|herren',
    bartschnitt: 'schnitt (?:und|&|\\+|mit) bart|haare (?:und|&|\\+|mit) bart|komplett',
    bart: 'bartpflege|bart|rasur|rasieren',
    kinder: 'kinderschnitt|kinder|kind|bub|sohn',
    damen: 'damenschnitt|damen|waschen(?:,)? schneiden(?:,)? föhnen|föhnen',
    farbe: 'farbe (?:und|&|\\+) schnitt|farbe|färben|strähnen|tönung',
    reifen: 'reifen|räder',
    pickerl: 'pickerl|begutachtung|tüv',
    stoerung: 'störung|kurzschluss|notfall',
    kontrolle: 'kontrolle|kontrolltermin',
    befund: 'befund',
  };
  function setServices(list) {
    const quote = n => n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    SERVICES.splice(
      0,
      SERVICES.length,
      ...list.map(s => {
        const dur = s.dur || cfg.slot;
        return {
          ...s,
          dur,
          plan: s.plan ?? planen(dur) + (s.puf || 0),
          words: quote(s.name) + (WORDS[s.id] ? '|' + WORDS[s.id] : ''),
        };
      }),
    );
  }
  const DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  const MONTHS = [
    'Jänner',
    'Februar',
    'März',
    'April',
    'Mai',
    'Juni',
    'Juli',
    'August',
    'September',
    'Oktober',
    'November',
    'Dezember',
  ];

  const svc = id => SERVICES.find(s => s.id === id);
  const toDate = k => {
    const [y, m, d] = k.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  };
  const key = dt => dt.toISOString().slice(0, 10); // nur UTC-Datumsobjekte aus toDate
  const add = (k, n) => {
    const d = toDate(k);
    d.setUTCDate(d.getUTCDate() + n);
    return key(d);
  };
  // Wiederholungsrhythmus einer Leistung { n, e }: e ist t (Tage), w (Wochen) oder m (Monate). Mit erlaubten Werten je Einheit.
  const RHYTHMUS = { t: [7, 90], w: [1, 52], m: [1, 24] };
  const rhythmusOk = r =>
    !!r && Object.hasOwn(RHYTHMUS, r.e) && Number.isInteger(r.n) && r.n >= RHYTHMUS[r.e][0] && r.n <= RHYTHMUS[r.e][1];
  // Der Tag, an dem es wieder so weit ist. Einen 31. gibt es nicht in jedem Monat, dann zählt der letzte Tag.
  function wiederAm(k, { n, e }) {
    if (e !== 'm') return add(k, e === 'w' ? n * 7 : n);
    const [y, m, d] = k.split('-').map(Number),
      letzter = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
    return key(new Date(Date.UTC(y, m - 1 + n, Math.min(d, letzter))));
  }
  // So viele Tage vorher kommt die Erinnerung, damit noch Zeiten frei sind: ein Fünftel des Rhythmus, 3 bis 14 Tage
  const vorlauf = (k, r) => Math.max(3, Math.min(14, Math.round(diff(k, wiederAm(k, r)) / 5)));
  const wd = k => toDate(k).getUTCDay();
  const diff = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
  const hm = m => String((m / 60) | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  // Tage und Monate kommen aus dem Browser oder Server selbst, das funktioniert für jede Sprache
  // Chrome kennt für Bosnisch keine Tages- und Monatsnamen. Wochentage kommen deshalb aus dem Kroatischen, Monate aus dem Serbischen („januar“ verstehen alle drei).
  const LOC = (l, o) => (!l || /^de/.test(l) ? 'de-AT' : l === 'bs' ? (o?.month ? 'sr-Latn' : 'hr') : l.split('-')[0]),
    FMTS = {};
  const fmt = (l, o) =>
    (FMTS[LOC(l, o) + JSON.stringify(o)] ||= new Intl.DateTimeFormat(LOC(l, o), { timeZone: 'UTC', ...o }));
  const gross = (x, l) => x.charAt(0).toLocaleUpperCase(LOC(l)) + x.slice(1);
  const dayName = (k, now, l) => {
    const n = diff(now.d, k);
    return gross(
      n === 0 || n === 1
        ? new Intl.RelativeTimeFormat(LOC(l), { numeric: 'auto' }).format(n, 'day')
        : fmt(l, { weekday: 'long' }).format(toDate(k)),
      l,
    );
  };
  const dayShort = (k, l) => gross(fmt(l, { weekday: 'short' }).format(toDate(k)).replace(/\.$/, ''), l);
  const month = (k, l) => gross(fmt(l, { month: 'long' }).format(toDate(k)), l);
  const dateText = (k, l) => fmt(l, { day: 'numeric', month: 'long' }).format(toDate(k));

  // „2.–8. August“, mit Jahr, wenn es nicht das heutige ist
  const zeitraum = (von, bis, now, l) =>
    fmt(l, {
      day: 'numeric',
      month: 'long',
      ...(von.slice(0, 4) === now.d.slice(0, 4) && bis.slice(0, 4) === now.d.slice(0, 4) ? {} : { year: 'numeric' }),
    }).formatRange(toDate(von), toDate(bis));

  // belegt den Platz: fest, erledigt, kurz reserviert, Anfrage an den Betrieb, wartet auf E-Mail-Bestätigung, wartet auf Zahlung, vorgeschlagener Folgetermin
  const ACTIVE = ['ok', 'done', 'hold', 'req', 'verify', 'pay', 'vor'];
  const active = b => ACTIVE.includes(b.st);
  // Zeiten, in denen kein Platz mehr frei ist, zusammengefasst und mit Pause
  function busy(bs, d, skip, plaetze = cfg.plaetze) {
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
  function isFree(bs, d, s, dur, now, lead = 0, skip) {
    const o = hours(d);
    if (!o || s < o[0] || s + dur > o[1] || d < now.d || (d === now.d && s < now.m + lead)) return false;
    return !busy(bs, d, skip).some(([a, b]) => s < b && s + dur > a);
  }
  // Neue Dauer für einen bestehenden Termin, der Beginn bleibt. Geprüft wird nur die Zeit, die dazukommt: Für die bisherige hat er seinen Platz schon.
  // frei: bis zu dieser Minute ist Platz, wer: was danach im Weg steht, zu: reicht in die Pause oder über die Öffnungszeit hinaus
  function dehnen(bs, b, dur, plaetze = cfg.plaetze) {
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
  function daySlots(bs, d, dur, now, lead, skip) {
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
  function waste(bs, d, s, dur, skip) {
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
  const load = (bs, d) => {
    const o = hours(d);
    return o ? (anteil(bs, d, o[0], o[1]) ?? 1) : 1;
  };
  // Der Tag in n gleich langen Stücken, für die Auslastung im Kalender
  const streifen = (bs, d, n = 6) => {
    const o = hours(d);
    return o
      ? Array.from({ length: n }, (_, i) =>
          anteil(bs, d, o[0] + ((o[1] - o[0]) * i) / n, o[0] + ((o[1] - o[0]) * (i + 1)) / n),
        )
      : [];
  };

  // ---- Freitext verstehen: "Mehmet Bart morgen halb vier" ----
  const L = '(?<![\\p{L}\\d])',
    R = '(?![\\p{L}\\d])';
  const NUM = {
    eins: 1,
    ein: 1,
    zwei: 2,
    drei: 3,
    vier: 4,
    fünf: 5,
    sechs: 6,
    sieben: 7,
    acht: 8,
    neun: 9,
    zehn: 10,
    elf: 11,
    zwölf: 12,
  };
  const N = '(\\d{1,2}|' + Object.keys(NUM).join('|') + ')';
  const PARTS = {
    vormittag: ['vormittags?|früh|in der früh', 480, 720],
    mittag: ['mittags?', 660, 840],
    nachmittag: ['nachmittags?', 780, 1080],
    abend: ['abends?|feierabend|nach der arbeit', 960, 1440],
  };
  function parse(text, now, customers = []) {
    let t =
      ' ' +
      text.replace(
        /(montag|dienstag|mittwoch|donnerstag|freitag|samstag)(?=vormittag|nachmittag|mittag|abend|früh)/gi,
        '$1 ',
      ) +
      ' ';
    const w = { from: null, to: null, at: null, days: null, svc: null, name: '', cust: null, phone: '' };
    const eat = (re, fn) => {
      const m = t.match(new RegExp(L + '(?:' + re + ')' + R, 'iu'));
      if (!m) return false;
      if (fn && fn(m) === false) return false;
      t = t.replace(m[0], ' | ');
      return true;
    };
    const num = x => NUM[x.toLowerCase()] || +x;
    const clock = (h, m = 0) => {
      if (h < 8 && h > 0) h += 12;
      return h > 23 || m > 59 ? null : h * 60 + m;
    };

    t = t.replace(/(?:\+|00?)\d[\d\s/-]{5,}\d/, m => {
      w.phone = m.trim();
      return ' | ';
    });
    // Uhrzeit
    const set = (kind, v) => {
      if (v == null) return false;
      if (kind === 'ab') w.from = v;
      else if (kind === 'bis') w.to = v;
      else w.at = v;
    };
    const pre = '(ab|nach|vor|bis|um|gegen)?\\s*';
    const kind = p => (/^(ab|nach)$/i.test(p || '') ? 'ab' : /^(vor|bis)$/i.test(p || '') ? 'bis' : 'um');
    const word = '(halb|viertel nach|viertel vor|dreiviertel|drei viertel)';
    const offs = { halb: -30, 'viertel nach': 15, 'viertel vor': -15, dreiviertel: -15, 'drei viertel': -15 };
    // Tagesdatum zuerst, damit "15.1." nicht als Uhrzeit gilt
    eat(
      '(?:am\\s+)?(\\d{1,2})\\.\\s*(?:(\\d{1,2})\\.(?:\\s*(20\\d{2}|2\\d(?!\\s*(?:[:.\\d]|uhr|h))))?|(' +
        MONTHS.join('|') +
        '|januar))',
      m => {
        const mon = m[4]
          ? /^jan/i.test(m[4])
            ? 0
            : MONTHS.findIndex(x => x.toLowerCase() === m[4].toLowerCase())
          : +m[2] - 1;
        let y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : +now.d.slice(0, 4);
        let d = new Date(Date.UTC(y, mon, +m[1]));
        if (mon < 0 || mon > 11 || d.getUTCDate() !== +m[1]) return false;
        if (!m[3] && key(d) < now.d) d = new Date(Date.UTC(y + 1, mon, +m[1]));
        w.days = [key(d)];
      },
    );
    for (let i = 0; i < 2; i++) {
      eat(pre + word + '\\s+' + N + '(?:\\s*uhr)?', m => {
        const c = clock(num(m[3]));
        return c == null ? false : set(kind(m[1]), c + offs[m[2].toLowerCase()]);
      }) ||
        eat(pre + '(\\d{1,2})[:.](\\d{2})(?:\\s*uhr)?', m => set(kind(m[1]), clock(+m[2], +m[3]))) ||
        eat(pre + N + '\\s*(?:uhr|h)(?:\\s*(\\d{2}))?', m => set(kind(m[1]), clock(num(m[2]), +(m[3] || 0)))) ||
        eat('(ab|nach|vor|bis|um|gegen)\\s+' + N, m => set(kind(m[1]), clock(num(m[2]))));
    }
    // Tag
    let week = null;
    eat('(?:in\\s+)?(?:der\\s+)?(nächste[rn]?|kommende[rn]?|diese[rn]?)\\s+woche', m => {
      week = /^dies/i.test(m[1]) ? 0 : 1;
    });
    eat('in\\s+(\\d|einer|zwei|drei|vier|fünf|sechs)\\s+wochen?', m => {
      week = m[1].toLowerCase() === 'einer' ? 1 : num(m[1]);
    });
    const monday = add(now.d, -((wd(now.d) + 6) % 7));
    if (!w.days) {
      eat('übermorgen', () => {
        w.days = [add(now.d, 2)];
      }) ||
        eat('heute', () => {
          w.days = [now.d];
        }) ||
        eat(
          '(?:am\\s+)?((?:nächste[nr]?|kommende[nr]?)\\s+)?(sonntag|montag|dienstag|mittwoch|donnerstag|freitag|samstag|mo|di|mi|do|fr|sa)s?',
          m => {
            const x = m[2].toLowerCase(),
              i = DAYS.findIndex(n => (x.length > 2 ? n.toLowerCase() === x : n.slice(0, 2).toLowerCase() === x));
            w.days = [week != null ? add(monday, week * 7 + ((i + 6) % 7)) : add(now.d, (i - wd(now.d) + 7) % 7 || 7)];
          },
        ) ||
        eat('am morgen', () => {
          w.from = w.from ?? 480;
          w.to = w.to ?? 720;
        }) ||
        eat('morgen', () => {
          w.days = [add(now.d, 1)];
        });
      if (!w.days && week != null) {
        const s = add(monday, week * 7);
        w.days = [0, 1, 2, 3, 4, 5].map(i => add(s, i)).filter(d => d >= now.d);
      }
    }
    // Tageszeit
    for (const p in PARTS)
      eat('(?:am\\s+)?(?:' + PARTS[p][0] + ')', () => {
        if (w.at == null && w.from == null && w.to == null) {
          w.from = PARTS[p][1];
          w.to = PARTS[p][2];
        }
      });
    // Leistung, die längsten Begriffe zuerst
    const order = ['bartschnitt', 'farbe', 'damen', 'kinder', 'bart', 'herren'],
      rank = s => order.indexOf(s.id);
    for (const s of [...SERVICES].sort((a, b) => rank(a) - rank(b) || b.name.length - a.name.length))
      if (!w.svc)
        eat(s.words, () => {
          w.svc = s.id;
        });
    // Rest = Name
    const rest =
      t
        .replace(
          new RegExp(
            L +
              '(für|bitte|termin|einen|eine|ein|der|die|den|das|herrn?|frau|uhr|am|um|im|in|ab|bis|vor|nach|und|mit|gerne?|möchte|will|braucht|ich|irgendwann|noch|was|frei|hat|wieder)' +
              R,
            'giu',
          ),
          ' ',
        )
        .split('|')
        .map(x =>
          x
            .replace(/[^\p{L}\s'-]/gu, ' ')
            .replace(/\s+/g, ' ')
            .trim(),
        )
        .filter(Boolean)[0] || '';
    if (rest) {
      const f = fold(rest);
      const hit = customers.filter(
        c =>
          fold(c.name).startsWith(f) ||
          fold(c.name)
            .split(' ')
            .some(x => x.startsWith(f)),
      );
      w.cust = hit[0] || null;
      w.hits = hit;
      w.name = rest.replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase('de'));
    }
    w.hasTime = !!(w.days || w.at != null || w.from != null || w.to != null);
    return w;
  }
  const fold = s =>
    s
      .toLowerCase()
      .replace(/ı/g, 'i')
      .replace(/ß/g, 'ss')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  // Türkische Zeitwünsche auf die deutschen Begriffe abbilden, die parse() versteht
  const TRWORDS = [
    ['öbür gün|ertesi gün', 'übermorgen'],
    ['bugün', 'heute'],
    ['yarın', 'morgen'],
    ['(?:gelecek|önümüzdeki|haftaya) hafta|haftaya', 'nächste woche'],
    ['bu hafta', 'diese woche'],
    ['(\\d) hafta sonra', 'in $1 wochen'],
    ['iş(?:ten)? (?:çıkışı|sonrası|sonra)', 'nach der arbeit'],
    ['öğleden önce|sabah(?:ları|leyin)?', 'vormittag'],
    ['öğleden sonra', 'nachmittag'],
    ['öğlen|öğle', 'mittag'],
    ['akşam(?:üstü|ları)?', 'abend'],
    ['pazartesi', 'montag'],
    ['salı', 'dienstag'],
    ['çarşamba', 'mittwoch'],
    ['perşembe', 'donnerstag'],
    ['cumartesi', 'samstag'],
    ['cuma', 'freitag'],
    ['pazar', 'sonntag'],
    [
      "(?:saat )?(\\d{1,2})(?:[:.](\\d{2}))?['’]?(?:den|dan|ten|tan) (?:itibaren|sonra)",
      (m, a, b) => `ab ${a}:${b || '00'}`,
    ],
    ["(?:saat )?(\\d{1,2})(?:[:.](\\d{2}))?['’]?(?:den|dan|ten|tan) önce", (m, a, b) => `vor ${a}:${b || '00'}`],
    ['(?:saat )?(\\d{1,2}) buçuk(?:ta)?', '$1:30'],
    ["(?:saat )(\\d{1,2})(?:['’]?(?:de|da|te|ta))?(?![:.]\\d)", 'um $1'],
    ["(\\d{1,2})['’](?:de|da|te|ta)", 'um $1'],
  ]
    .map(([a, b]) => [new RegExp(L + '(?:' + a + ')(?:\\s+günü)?' + R, 'giu'), b])
    .concat(
      MONTHS.map((m, i) => [
        new RegExp(
          '(\\d{1,2})\\s+' +
            [
              'Ocak',
              'Şubat',
              'Mart',
              'Nisan',
              'Mayıs',
              'Haziran',
              'Temmuz',
              'Ağustos',
              'Eylül',
              'Ekim',
              'Kasım',
              'Aralık',
            ][i] +
            R,
          'giu',
        ),
        '$1. ' + m,
      ]),
    );
  const fromTurkish = s => TRWORDS.reduce((t, [re, x]) => t.replace(re, x), s.toLocaleLowerCase('tr'));

  // Dasselbe für Englisch
  const ENMON = [
    'january',
    'february',
    'march',
    'april',
    'may',
    'june',
    'july',
    'august',
    'september',
    'october',
    'november',
    'december',
  ];
  const ENWORDS = [
    ['(\\d{1,2})(?::(\\d{2}))? ?(am|pm)', (m, h, i, x) => `${(+h % 12) + (/pm/i.test(x) ? 12 : 0)}:${i || '00'} uhr`],
    ['half past (\\d{1,2})', '$1:30'],
    ['quarter past (\\d{1,2})', 'viertel nach $1'],
    ['quarter to (\\d{1,2})', 'viertel vor $1'],
    [
      '(' + ENMON.join('|') + ') (\\d{1,2})(?:st|nd|rd|th)?',
      (m, a, b) => `${b}. ${MONTHS[ENMON.indexOf(a.toLowerCase())]}`,
    ],
    [
      '(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(' + ENMON.join('|') + ')',
      (m, b, a) => `${b}. ${MONTHS[ENMON.indexOf(a.toLowerCase())]}`,
    ],
    ['day after tomorrow', 'übermorgen'],
    ['tomorrow', 'morgen'],
    ['today', 'heute'],
    ['next week', 'nächste woche'],
    ['this week', 'diese woche'],
    ['in (\\d) weeks?', 'in $1 wochen'],
    ['next', 'nächsten'],
    ['mornings?', 'vormittag'],
    ['afternoons?', 'nachmittag'],
    ['evenings?|tonight', 'abend'],
    ['after work', 'nach der arbeit'],
    ['noon|lunch(?:time)?', 'mittag'],
    ['(?:from|after)', 'ab'],
    ['(?:before|until|by)', 'bis'],
    ['at', 'um'],
    ['mon(?:days?)?', 'montag'],
    ['tue(?:s|sdays?)?', 'dienstag'],
    ['wed(?:nesdays?)?', 'mittwoch'],
    ['thu(?:rs|rsdays?)?', 'donnerstag'],
    ['fri(?:days?)?', 'freitag'],
    ['sat(?:urdays?)?', 'samstag'],
    ['sun(?:days?)?', 'sonntag'],
  ].map(([a, b]) => [new RegExp(L + '(?:' + a + ')' + R, 'giu'), b]);
  const fromEnglish = s => ENWORDS.reduce((t, [re, x]) => t.replace(re, x), s);
  // In diesen Sprachen versteht die App Sätze wie „Freitag ab 15 Uhr“
  const versteht = l => /^(de|tr|en)/.test(l || 'de');
  const wunsch = (text, now, l) =>
    parse(/^tr/.test(l) ? fromTurkish(text) : /^en/.test(l) ? fromEnglish(text) : text, now);

  function matches(w, c, dur) {
    if (w.days && !w.days.includes(c.d)) return false;
    if (w.from != null && c.s < w.from) return false;
    if (w.to != null && c.s + dur > w.to) return false;
    return true;
  }
  // Buchungsprofile: begrenzen nur, was Kunden selbst buchen, nie die eigenen Einträge des Betriebs.
  // vm und nm sagen je Tageshälfte, wie viel online geht: null = offen, 0 = zu, sonst höchstens so viele Termine.
  const MITTAG = 720,
    PROFILE = [
      { id: 'offen', name: 'Alles offen', farbe: 'gruen', vm: null, nm: null },
      { id: 'vormittag', name: 'Nur vormittags', farbe: 'gelb', vm: null, nm: 0 },
      { id: 'nachmittag', name: 'Nur nachmittags', farbe: 'blau', vm: 0, nm: null },
      { id: 'ruhig', name: 'Ruhiger Nachmittag', farbe: 'lila', vm: null, nm: 2 },
    ];
  // Eigenes Profil des Tages, sonst das Standardprofil
  const ausnahme = (c, d) => (c.tage[d] !== c.std && c.profile.find(p => p.id === c.tage[d])) || null;
  const profil = (c, d) => ausnahme(c, d) || c.profile.find(p => p.id === c.std) || c.profile[0];
  // Alle Kundentermine zählen, auch selbst eingetragene. Ein Termin gehört zu der Hälfte, in der er beginnt.
  const zahlHaelfte = (bs, d, nm, skip) =>
    bs.filter(b => b.d === d && b.src !== 'priv' && active(b) && b.id !== skip && b.s >= MITTAG === !!nm).length;
  // Stand der beiden Hälften für Kunden: 0 = offen, 1 = Höchstzahl erreicht, 2 = zu
  const haelften = (c, bs, d, skip) => {
    const p = profil(c, d);
    return [p.vm, p.nm].map((n, i) => (n == null ? 0 : n === 0 ? 2 : zahlHaelfte(bs, d, i, skip) >= n ? 1 : 0));
  };
  // In eine geschlossene Hälfte darf ein Termin auch nicht hineinreichen
  const erlaubt = (h, s, dur) => !h || (s < MITTAG ? !h[0] && (h[1] !== 2 || s + dur <= MITTAG) : !h[1]);
  const weekOf = d => add(d, -((wd(d) + 6) % 7));
  const onlineCount = (bs, d, skip) =>
    bs.filter(b => b.src === 'web' && active(b) && b.id !== skip && weekOf(b.d) === weekOf(d)).length;
  // c: Einstellungen mit profile, std, tage und prof.max (höchstens so viele online gebuchte Termine pro Woche)
  const online = (c, bs, x, dur, skip) =>
    erlaubt(haelften(c, bs, x.d, skip), x.s, dur) && (!c.prof.max || onlineCount(bs, x.d, skip) < c.prof.max);
  // s: die Leistung, wenn nur ihre Tage zählen sollen
  function candidates(bs, dur, now, lead, wish = {}, skip, s) {
    const r = [],
      [von, bis] = spanne(s, now);
    for (let d = von; d <= bis; d = add(d, 1))
      if (passt(s, d)) for (const c of daySlots(bs, d, dur, now, lead, skip)) if (matches(wish, c, dur)) r.push(c);
    return r;
  }

  // Bis zu drei Vorschläge für Kunden, jeder mit ehrlichem Grund
  function suggest(bs, dur, now, wish = {}, opt = {}) {
    const ok = opt.ok || (() => true);
    let c = candidates(bs, dur, now, opt.lead ?? WEB_LEAD, wish, opt.skip, opt.s).filter(ok),
      exact = true;
    if (!c.length) {
      exact = false;
      c = candidates(bs, dur, now, opt.lead ?? WEB_LEAD, { ...wish, days: null, svc: null }, opt.skip, opt.s).filter(
        ok,
      );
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
    const pool =
      exact || !target ? c : [...c].sort((x, y) => Math.abs(diff(target, x.d)) - Math.abs(diff(target, y.d)));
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
  function gewohnheit(zeiten) {
    const l = [];
    for (const [w, s] of zeiten) {
      const g = l.find(g => g.wd === w && Math.abs(g.s - s) <= NAHE);
      if (g) g.n++;
      else l.push({ wd: w, s, n: 1 });
    }
    return l.sort((a, b) => b.n - a.n); // bei Gleichstand bleibt das Neuere vorne
  }
  // Freie Zeiten, die dazu passen: je Gewohnheit eine, so nah wie möglich am passenden Tag. oft: Der Kunde war dort schon mindestens zweimal.
  function gewohnt(bs, svc, dur, zeiten, ziel, now, ok = () => true, tage = 7) {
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
  function rhythm(bs, last, dur, now, ok = () => true, takt) {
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

  // Fertige Links, die den Termin ausgefüllt im Kalender des Kunden öffnen. Salonzeit ist Wien.
  function calendarLinks(b, title, details) {
    const at = m => b.d + 'T' + hm(m) + ':00',
      end = b.s + b.dur,
      enc = o =>
        Object.entries(o)
          .map(([k, v]) => k + '=' + encodeURIComponent(v))
          .join('&');
    const noon = new Date(b.d + 'T12:00:00Z'),
      off =
        +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vienna', hour: '2-digit', hourCycle: 'h23' }).format(
          noon,
        ) - 12,
      z = '+0' + off + ':00';
    const raw = m => at(m).replace(/[-:]/g, '');
    return {
      google:
        'https://calendar.google.com/calendar/render?' +
        enc({ action: 'TEMPLATE', text: title, dates: raw(b.s) + '/' + raw(end), ctz: 'Europe/Vienna', details }),
      outlook:
        'https://outlook.live.com/calendar/0/deeplink/compose?' +
        enc({
          path: '/calendar/action/compose',
          rru: 'addevent',
          subject: title,
          startdt: at(b.s) + z,
          enddt: at(end) + z,
          body: details,
        }),
    };
  }

  // Salonzeit ist immer Wien, egal wo Gerät oder Server stehen
  const FMT = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Vienna',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  function wien(ms) {
    const p = Object.fromEntries(FMT.formatToParts(ms).map(x => [x.type, x.value]));
    return { d: `${p.year}-${p.month}-${p.day}`, m: +p.hour * 60 + +p.minute };
  }
  function toMs(d, m) {
    const guess = toDate(d).getTime() + m * 6e4,
      w = wien(guess);
    return guess - (diff(d, w.d) * 1440 + w.m - m) * 6e4;
  }

  // Absage mit Folgetermin: Bis wann ein Vorschlag gilt, 48 Stunden, höchstens bis 3 Stunden davor. null = zu knapp, das geht nur am Telefon.
  function frist(ms, d, s) {
    let e = Math.min(ms + 48 * 36e5, toMs(d, s) - 3 * 36e5);
    e -= e % 9e5;
    return e > ms + 9e5 ? e : null;
  }
  // Bis wann eine Anfrage beantwortet sein muss: std Stunden, aber nie an einem geschlossenen Tag und höchstens bis eine halbe Stunde vor dem Termin
  function anfrageBis(ms, std, d, s) {
    let { d: t, m } = wien(ms + std * 36e5);
    for (let i = 0; i < 60 && t < d && !hours(t); i++) t = add(t, 1);
    return Math.max(ms, Math.min(toMs(t, Math.ceil(m / 15) * 15), toMs(d, s) - 18e5));
  }
  // Bis zu n Folgetermine an verschiedenen Tagen nach dem alten Termin, bald und möglichst zur selben Uhrzeit
  function folge(bs, alt, dur, ms, skip, n = 3, ok = () => true, s) {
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

  // Für den Betrieb am Telefon: bis zu n Zeiten, gestreut, lückenarm, nah am Wunsch
  // Nennt der Betrieb selbst einen Tag, gilt der, auch weit voraus oder außerhalb des Zeitraums der Leistung s
  function quick(bs, dur, now, wish = {}, n = 6, skip, s) {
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

  // Einheitliche Nummer, egal ob 0664… oder +43 664…; ohne Vorwahl gilt das Land des Betriebs
  const VORWAHL = { AT: '+43', DE: '+49', CH: '+41' };
  const phoneKey = p =>
    p
      .replace(/\(0\)/, '')
      .replace(/[^\d+]/g, '')
      .replace(/^00/, '+')
      .replace(/^0/, VORWAHL[cfg.land] || '+43');
  const phoneOk = p => /^\+[1-9]\d{7,14}$/.test(phoneKey(p));

  // Festnetz bekommt kein WhatsApp. Bei anderen Ländern lässt sich das nicht erkennen.
  const mobil = p => {
    const k = phoneKey(p || '');
    return phoneOk(p || '') && (!/^\+(43|49|41)/.test(k) || /^\+(436|491[567]|417[4-9])/.test(k));
  };

  configure(DEFAULTS);
  root.Termin = {
    RHYTHMUS,
    rhythmusOk,
    wiederAm,
    vorlauf,
    gewohnheit,
    gewohnt,
    passt,
    spanne,
    buchbar,
    angeboten,
    zeitraum,
    frist,
    anfrageBis,
    folge,
    mobil,
    span,
    planen,
    dehnen,
    busy,
    streifen,
    versteht,
    wunsch,
    fromEnglish,
    LOC,
    calendarLinks,
    hours,
    awayOn,
    holiday,
    MITTAG,
    PROFILE,
    ausnahme,
    profil,
    zahlHaelfte,
    haelften,
    erlaubt,
    online,
    onlineCount,
    phoneKey,
    phoneOk,
    wien,
    toMs,
    weekOf,
    configure,
    cfg,
    DEFAULTS,
    dayShort,
    month,
    fromTurkish,
    OPEN,
    STEP,
    HORIZON,
    WEB_LEAD,
    SERVICES,
    DAYS,
    MONTHS,
    svc,
    add,
    wd,
    diff,
    hm,
    dayName,
    dateText,
    toDate,
    active,
    isFree,
    daySlots,
    waste,
    load,
    parse,
    matches,
    suggest,
    rhythm,
    quick,
    fold,
  };
})(globalThis);
