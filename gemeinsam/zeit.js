// Datum, Uhrzeit, Wiener Zeitzone, gesetzliche Feiertage (AT/DE/CH) und Wiederholungsrhythmen.
// Reine Funktionen ohne Zustand — läuft unverändert im Browser, im Cloudflare Worker und in Node.

export const DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const MONTHS = [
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

export const toDate = k => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
export const key = dt => dt.toISOString().slice(0, 10); // nur UTC-Datumsobjekte aus toDate
export const add = (k, n) => {
  const d = toDate(k);
  d.setUTCDate(d.getUTCDate() + n);
  return key(d);
};
export const wd = k => toDate(k).getUTCDay();
export const diff = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
export const weekOf = d => add(d, -((wd(d) + 6) % 7));
export const hm = m => String((m / 60) | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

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
export const feiertag = (d, land) => FEST[land]?.[d.slice(5)] || BEWEGLICH[land]?.[diff(easter(+d.slice(0, 4)), d)];

// Wiederholungsrhythmus einer Leistung { n, e }: e ist t (Tage), w (Wochen) oder m (Monate). Mit erlaubten Werten je Einheit.
export const RHYTHMUS = { t: [7, 90], w: [1, 52], m: [1, 24] };
export const rhythmusOk = r =>
  !!r && Object.hasOwn(RHYTHMUS, r.e) && Number.isInteger(r.n) && r.n >= RHYTHMUS[r.e][0] && r.n <= RHYTHMUS[r.e][1];
// Der Tag, an dem es wieder so weit ist. Einen 31. gibt es nicht in jedem Monat, dann zählt der letzte Tag.
export function wiederAm(k, { n, e }) {
  if (e !== 'm') return add(k, e === 'w' ? n * 7 : n);
  const [y, m, d] = k.split('-').map(Number),
    letzter = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return key(new Date(Date.UTC(y, m - 1 + n, Math.min(d, letzter))));
}
// So viele Tage vorher kommt die Erinnerung, damit noch Zeiten frei sind: ein Fünftel des Rhythmus, 3 bis 14 Tage
export const vorlauf = (k, r) => Math.max(3, Math.min(14, Math.round(diff(k, wiederAm(k, r)) / 5)));

// Tage und Monate kommen aus dem Browser oder Server selbst, das funktioniert für jede Sprache.
// Chrome kennt für Bosnisch keine Tages- und Monatsnamen. Wochentage kommen deshalb aus dem Kroatischen, Monate aus dem Serbischen („januar“ verstehen alle drei).
export const LOC = (l, o) =>
  !l || /^de/.test(l) ? 'de-AT' : l === 'bs' ? (o?.month ? 'sr-Latn' : 'hr') : l.split('-')[0];
const FMTS = {};
const fmt = (l, o) =>
  (FMTS[LOC(l, o) + JSON.stringify(o)] ||= new Intl.DateTimeFormat(LOC(l, o), { timeZone: 'UTC', ...o }));
const gross = (x, l) => x.charAt(0).toLocaleUpperCase(LOC(l)) + x.slice(1);
export const dayName = (k, now, l) => {
  const n = diff(now.d, k);
  return gross(
    n === 0 || n === 1
      ? new Intl.RelativeTimeFormat(LOC(l), { numeric: 'auto' }).format(n, 'day')
      : fmt(l, { weekday: 'long' }).format(toDate(k)),
    l,
  );
};
export const dayShort = (k, l) => gross(fmt(l, { weekday: 'short' }).format(toDate(k)).replace(/\.$/, ''), l);
export const month = (k, l) => gross(fmt(l, { month: 'long' }).format(toDate(k)), l);
export const dateText = (k, l) => fmt(l, { day: 'numeric', month: 'long' }).format(toDate(k));
// „2.–8. August“, mit Jahr, wenn es nicht das heutige ist
export const zeitraum = (von, bis, now, l) =>
  fmt(l, {
    day: 'numeric',
    month: 'long',
    ...(von.slice(0, 4) === now.d.slice(0, 4) && bis.slice(0, 4) === now.d.slice(0, 4) ? {} : { year: 'numeric' }),
  }).formatRange(toDate(von), toDate(bis));

// Salonzeit ist immer Wien, egal wo Gerät oder Server stehen
const WIEN_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Vienna',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
export function wien(ms) {
  const p = Object.fromEntries(WIEN_FMT.formatToParts(ms).map(x => [x.type, x.value]));
  return { d: `${p.year}-${p.month}-${p.day}`, m: +p.hour * 60 + +p.minute };
}
export function toMs(d, m) {
  const guess = toDate(d).getTime() + m * 6e4,
    w = wien(guess);
  return guess - (diff(d, w.d) * 1440 + w.m - m) * 6e4;
}
