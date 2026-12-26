// Freitext verstehen („Mehmet Bart morgen halb vier“), auf Deutsch, Türkisch und Englisch.
import { SERVICES } from './stand.js';
import { DAYS, MONTHS, add, key, wd } from './zeit.js';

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

export const fold = s =>
  s
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export function parse(text, now, customers = []) {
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
      const y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : +now.d.slice(0, 4);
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
export const fromTurkish = s => TRWORDS.reduce((t, [re, x]) => t.replace(re, x), s.toLocaleLowerCase('tr'));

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
export const fromEnglish = s => ENWORDS.reduce((t, [re, x]) => t.replace(re, x), s);
// In diesen Sprachen versteht die App Sätze wie „Freitag ab 15 Uhr“
export const versteht = l => /^(de|tr|en)/.test(l || 'de');
export const wunsch = (text, now, l) =>
  parse(/^tr/.test(l) ? fromTurkish(text) : /^en/.test(l) ? fromEnglish(text) : text, now);
