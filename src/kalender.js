// Kalenderdateien: einzelner Termin für Kunden, Abo für den Kalender des Betriebs.
import '../gemeinsam/logic.js';
const T = globalThis.Termin;
const esc = s =>
  String(s)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');
const utc = ms => new Date(ms).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
// Zeilen dürfen höchstens 75 Bytes lang sein, längere werden umbrochen
function fold(line) {
  const enc = new TextEncoder();
  let out = '',
    n = 0;
  for (const c of line) {
    const w = enc.encode(c).length;
    if (n + w > 74) {
      out += '\r\n ';
      n = 1;
    }
    out += c;
    n += w;
  }
  return out;
}
const file = (name, events) =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Termin-App//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(name)}`,
    'X-WR-TIMEZONE:Europe/Vienna',
    'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
    'X-PUBLISHED-TTL:PT15M',
    ...events.flat(),
    'END:VCALENDAR',
  ]
    .map(fold)
    .join('\r\n') + '\r\n';
// Die Kennung gehört zur Installation und bleibt immer gleich, sonst stehen Termine in abonnierten Kalendern doppelt
const event = (kennung, b, title, more = []) => [
  'BEGIN:VEVENT',
  `UID:${b.id}@${kennung}`,
  `DTSTAMP:${utc(b.created || Date.now())}`,
  `SEQUENCE:${b.seq || 0}`,
  `DTSTART:${utc(T.toMs(b.d, b.s))}`,
  `DTEND:${utc(T.toMs(b.d, b.s) + b.dur * 6e4)}`,
  `SUMMARY:${esc(title)}`,
  ...more,
  'END:VEVENT',
];

export function terminDatei(kennung, b, salon, url, title) {
  const ort =
    b.ort === 'online' ? 'Online' : b.adr || [salon.name, salon.street, salon.city].filter(Boolean).join(', ');
  return file(title, [event(kennung, b, title, [`LOCATION:${esc(ort)}`, `DESCRIPTION:${esc(url)}`, `URL:${url}`])]);
}
// neutral: nur Zeiten. Wer das Handy oder den Kalender mitsieht, erfährt weder Namen noch Angebot, Nummer oder Adresse.
export function aboDatei(kennung, rows, away, name, neutral) {
  const day = d => d.replace(/-/g, ''),
    offen = b => (b.st === 'req' ? ' (Anfrage)' : b.st === 'vor' ? ' (Vorschlag, noch offen)' : '');
  if (neutral) {
    name = 'Termine';
    rows = rows.map(({ id, d, s, dur, st, seq, created }) => ({
      id,
      d,
      s,
      dur,
      st,
      seq,
      created,
      src: 'priv',
      name: 'Termin' + offen({ st }),
    }));
    away = away.map(a => ({ ...a, note: 'Frei' }));
  }
  return file(name, [
    ...rows.map(b =>
      event(kennung, b, b.src === 'priv' ? b.name : `${b.name}, ${b.sname}${offen(b)}`, [
        ...(b.adr ? [`LOCATION:${esc(b.adr)}`] : []),
        ...(b.src === 'priv'
          ? []
          : [
              `DESCRIPTION:${esc([b.phone, ...(b.felder || []).map(f => `${f.label}: ${f.wert}`), ...(b.prod || []).map(p => `${p.n} × ${p.name}`), b.notiz].filter(Boolean).join('\n'))}`,
            ]),
      ]),
    ),
    ...away.map(a => [
      'BEGIN:VEVENT',
      `UID:${a.id}@${kennung}`,
      `DTSTAMP:${utc(Date.now())}`,
      `DTSTART;VALUE=DATE:${day(a.from)}`,
      `DTEND;VALUE=DATE:${day(T.add(a.to, 1))}`,
      `SUMMARY:${esc(a.note)}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    ]),
  ]);
}
