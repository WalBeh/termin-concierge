require('../gemeinsam/logic.js');
require('../gemeinsam/branchen.js');
require('../gemeinsam/suche.js');
const T = globalThis.Termin,
  a = require('assert');
T.configure({ ...T.DEFAULTS, services: globalThis.Branchen.BRANCHEN[0].services });
const now = { d: '2027-01-12', m: 620 },
  C = [{ name: 'Mehmet Yıldız', svc: 'bartschnitt' }, { name: 'Elif Kaya' }, { name: 'Martina Fink' }];
const p = s => T.parse(s, now, C),
  q = s => T.parse(T.fromTurkish(s), now);
const eq = (r, s, o) => {
  for (const k in o) a.deepStrictEqual(k === 'cust' ? r.cust?.name : r[k], o[k], s + ' ' + k + ' ' + JSON.stringify(r));
};
const t = (s, o) => eq(p(s), s, o),
  tr = (s, o) => eq(q(s), s + ' > ' + T.fromTurkish(s), o);
t('Mehmet Bart morgen halb vier', { cust: 'Mehmet Yıldız', svc: 'bart', days: ['2027-01-13'], at: 930 });
t('yildiz freitag 16 uhr', { cust: 'Mehmet Yıldız', days: ['2027-01-15'], at: 960 });
t('nächste Woche Donnerstag vormittag', { days: ['2027-01-21'], from: 480, to: 720, name: '' });
t('Freitagvormittag', { days: ['2027-01-15'], from: 480 });
t('ab 16 Uhr', { from: 960, at: null, name: '' });
t('Jonas Moosbrugger 20.1. 14:30 Schnitt und Bart', {
  days: ['2027-01-20'],
  at: 870,
  svc: 'bartschnitt',
  name: 'Jonas Moosbrugger',
});
t('übermorgen dreiviertel drei', { days: ['2027-01-14'], at: 885 });
t('morgen früh', { days: ['2027-01-13'], from: 480 });
for (const n of ['Dominik', 'Sabine', 'Mia', 'Vera Bartl']) t(n, { days: null, svc: null, name: n });
t('nach der Arbeit', { from: 960, name: '' });
t('3. Februar um 9', { days: ['2027-02-03'], at: 540 });
t('Frau Fink heute viertel nach 3', { cust: 'Martina Fink', at: 915 });
t('Termin für Ömer um zehn', { name: 'Ömer', at: 600 });
t('Sabine 0664 555 01 88 freitag 10 uhr', { name: 'Sabine', phone: '0664 555 01 88', at: 600, days: ['2027-01-15'] });
a(p('Mehmet in 5 Wochen').days.includes('2027-02-16'));
tr('yarın saat 15', { days: ['2027-01-13'], at: 900 });
tr("cuma 14'ten sonra", { days: ['2027-01-15'], from: 840 });
tr('cuma öğleden sonra', { days: ['2027-01-15'], from: 780 });
tr('salı sabah', { days: ['2027-01-19'], from: 480, to: 720 });
tr('İş çıkışı', { from: 960 });
tr('yarın üç buçuk', { days: ['2027-01-13'] });
tr('perşembe 3 buçukta', { days: ['2027-01-14'], at: 930 });
tr('20 Ocak saat 10', { days: ['2027-01-20'], at: 600 });
tr('cumartesi', { days: ['2027-01-16'] });
a.equal(q('Gelecek hafta').days.length, 6);
const b = (d, s, x = {}) => ({ id: d + s, d, s, dur: 60, st: 'ok', src: 'web', phone: '', ...x }),
  D = '2027-01-13';
a(!T.isFree([b(D, 600)], D, 630, 60, now));
a(T.isFree([b(D, 600)], D, 660, 60, now));
a(!T.isFree([], D, 990, 60, now));
a(!T.isFree([], '2027-01-16', 600, 60, now));
a(!T.isFree([], '2027-01-12', 600, 60, now));
a(!T.isFree([b(D, 600, { st: 'hold' })], D, 600, 60, now));
a.equal(T.waste([], D, 570, 60).bad, 1);
a.equal(T.waste([], D, 600, 60).bad, 0);
const C0 = { profile: T.PROFILE, std: 'offen', tage: {}, prof: { max: 0 } },
  on = (bs, c, x, dur = 60, skip) => T.online({ ...C0, ...c }, bs, x, dur, skip),
  F = (s, x) => b(D, s, { src: 'tel', ...x });
a(!on([], { std: 'nachmittag' }, { d: D, s: 660 }));
a(on([], { std: 'nachmittag' }, { d: D, s: 720 }));
a(!on([], { std: 'vormittag' }, { d: D, s: 690 }), 'reicht in den geschlossenen Nachmittag');
a(on([], { std: 'vormittag' }, { d: D, s: 660 }));
const five = [540, 600, 660, 720, 780].map(s => b(D, s));
a(!on(five, { prof: { max: 5 } }, { d: '2027-01-15', s: 540 }));
a(on(five, { prof: { max: 5 } }, { d: '2027-01-18', s: 540 }));
a(
  on(
    five.map(x => ({ ...x, src: 'tel' })),
    { prof: { max: 5 } },
    { d: '2027-01-15', s: 540 },
  ),
);
// Höchstens 2 am Nachmittag: alle Termine zählen, eigene Zeiten und abgesagte nicht, der eigene steht beim Verschieben nicht im Weg
{
  const r = { std: 'ruhig' },
    z = [F(780), F(900)];
  a(on([F(780)], r, { d: D, s: 900 }));
  a(!on(z, r, { d: D, s: 960 }));
  a(on(z, r, { d: D, s: 600 }));
  a(on(z, r, { d: D, s: 690 }), 'zählt zum Vormittag, weil er dort beginnt');
  a(on(z, r, { d: '2027-01-14', s: 960 }));
  a(on([F(780), F(900, { src: 'priv' })], r, { d: D, s: 960 }));
  a(on([F(780), F(900, { st: 'off' })], r, { d: D, s: 960 }));
  for (const st of ['hold', 'req', 'verify', 'pay', 'vor', 'done'])
    a(!on([F(780), F(900, { st })], r, { d: D, s: 960 }), st);
  a(on(z, r, { d: D, s: 960 }, 60, z[1].id));
  a(!on([...z, F(840)], r, { d: D, s: 960 }), 'der Betrieb hat selbst mehr eingetragen');
  a.deepEqual(T.haelften({ ...C0, ...r }, z, D), [0, 1]);
}
// Ausnahme nur an ihrem Tag, gelöschtes Profil fällt auf den Standard zurück
{
  const t = { std: 'vormittag', tage: { [D]: 'nachmittag', '2027-01-14': 'weg' } };
  a(on([], t, { d: D, s: 780 }));
  a(!on([], t, { d: D, s: 600 }));
  a(!on([], t, { d: '2027-01-14', s: 780 }));
  a(on([], t, { d: '2027-01-14', s: 600 }));
  a.equal(T.ausnahme({ ...C0, ...t }, '2027-01-14'), null);
}
a(T.suggest([], 60, now, {}, { ok: x => on([], { std: 'nachmittag' }, x) }).list.every(x => x.s >= 720));
a(
  T.folge([], { d: D, s: 600 }, 60, T.toMs('2027-01-12', 540), null, 3, x => on([], { std: 'nachmittag' }, x)).every(
    x => x.s >= 720,
  ),
);
for (const [n, o] of [
  ['0664 555 01 99', 1],
  ['+49 151 23456789', 1],
  ['0041 79 555 01 99', 1],
  ['+43 (0)664 5550199', 1],
  ['+90 532 5550199', 1],
  ['123', 0],
])
  a.equal(T.phoneOk(n), !!o, n);

{
  const l = { d: '2026-12-29', s: 840, svc: 'herren' },
    r = T.rhythm([], l, 60, now);
  a.equal(r.length, 3);
  a(r.every(x => T.diff(l.d, x.d) >= 28 && T.diff(l.d, x.d) <= 35 && x.s === 840));
  a(r.some(x => T.diff(l.d, x.d) === 28) && r.some(x => T.diff(l.d, x.d) === 35));
  const o = T.rhythm([], { d: '2026-06-02', s: 600 }, 60, now);
  a(o.length === 3 && o.every(x => x.d >= now.d));
}
T.configure({ ...T.DEFAULTS, away: [{ id: 1, from: '2027-01-25', to: '2027-02-05', note: 'Urlaub' }] });
a(
  !T.isFree([], '2027-01-25', 600, 60, now) &&
    !T.isFree([], '2027-02-05', 600, 60, now) &&
    T.isFree([], '2027-02-08', 600, 60, now),
);
{
  const r = T.rhythm([], { d: '2026-12-29', s: 840 }, 60, now);
  a(r.length && r.every(x => x.d > '2027-02-05'));
  a(T.suggest([], 60, now, p('25.1.')).list.every(x => T.hours(x.d)));
}
T.configure(T.DEFAULTS);

{
  const k = T.calendarLinks({ d: '2027-01-14', s: 900, dur: 60 }, 'Termin bei Salon Test: Schnitt & Bart', 'x'),
    g = new URL(k.google).searchParams,
    o = new URL(k.outlook).searchParams;
  a.equal(g.get('dates'), '20270114T150000/20270114T160000');
  a.equal(g.get('ctz'), 'Europe/Vienna');
  a.equal(g.get('text'), 'Termin bei Salon Test: Schnitt & Bart');
  a.equal(o.get('startdt'), '2027-01-14T15:00:00+01:00');
  a.equal(
    new URL(T.calendarLinks({ d: '2027-04-14', s: 900, dur: 60 }, '', '').outlook).searchParams.get('enddt'),
    '2027-04-14T16:00:00+02:00',
  );
}
console.log('Logiktests ok');
// Salonzeit
a.deepEqual(T.wien(Date.UTC(2027, 0, 12, 9, 20)), { d: '2027-01-12', m: 620 });
a.deepEqual(T.wien(Date.UTC(2027, 6, 1, 22, 30)), { d: '2027-07-02', m: 30 });
for (const [d, m] of [
  ['2027-01-12', 620],
  ['2027-03-28', 540],
  ['2027-10-31', 540],
  ['2027-07-01', 0],
])
  a.deepEqual(T.wien(T.toMs(d, m)), { d, m });
T.configure({
  ...T.DEFAULTS,
  services: [
    { id: 'herren', name: 'Herrenschnitt', price: 45 },
    { id: 's9', name: 'Glätten (lang)', price: 80 },
  ],
});
a.equal(p('Mia Glätten (lang) morgen').svc, 's9');
a.equal(p('Mia haarschnitt morgen').svc, 'herren');
a.equal(T.SERVICES.length, 2);
console.log('Zeit und Leistungen ok');

T.configure(T.DEFAULTS);
for (const [d, n] of [
  ['2027-03-29', 'Ostermontag'],
  ['2027-05-06', 'Christi Himmelfahrt'],
  ['2027-05-17', 'Pfingstmontag'],
  ['2027-05-27', 'Fronleichnam'],
  ['2026-12-25', 'Christtag'],
  ['2028-04-17', 'Ostermontag'],
])
  a.equal(T.holiday(d), n, d);
a(!T.holiday('2027-03-26') && !T.hours('2026-12-25') && T.hours('2026-12-28'));
T.configure({ ...T.DEFAULTS, frei: false });
a(T.hours('2026-12-25'));
console.log('Feiertage ok');

// Eigene Dauer, Puffer, Pause und mehrere Plätze
{
  const S = [
      { id: 'k', name: 'Kurz', dur: 15, puf: 0 },
      { id: 'l', name: 'Lang', dur: 120, puf: 30 },
    ],
    o = { ...T.DEFAULTS, services: S, open: { 3: [480, 1080, 720, 840] } },
    x = [b(D, 480, { dur: 120, puf: 30 })];
  T.configure(o);
  a.equal(T.cfg.dur, 15);
  a(!T.isFree(x, D, 615, 15, now));
  a(T.isFree(x, D, 630, 15, now));
  a(!T.isFree([], D, 690, 60, now), 'Pause');
  a(T.isFree([], D, 840, 60, now));
  a.deepEqual(
    T.streifen(x, D, 5).map(n => (n == null ? n : +n.toFixed(2))),
    [1, 0.25, null, 0, 0],
  );
  T.configure({ ...o, plaetze: 2 });
  a(T.isFree(x, D, 480, 120, now));
  a(!T.isFree([...x, b(D, 540, { id: 2 })], D, 570, 15, now));
  a(T.isFree([...x, b(D, 540, { id: 2 })], D, 495, 45, now));
  console.log('Dauer, Pause, Plätze ok');
}
T.configure({ ...T.DEFAULTS, land: 'DE' });
a.equal(T.holiday('2027-03-26'), 'Karfreitag');
a(!T.holiday('2027-05-27'));
a.equal(T.phoneKey('0151 23456789'), '+4915123456789');
T.configure(T.DEFAULTS);
const e = (s, o) => eq(T.wunsch(s, now, 'en'), s + ' > ' + T.fromEnglish(s), o);
e('friday after 3pm', { days: ['2027-01-15'], from: 900 });
e('tomorrow morning', { days: ['2027-01-13'], from: 480 });
e('January 20 at 10', { days: ['2027-01-20'], at: 600 });
e('next week', {});
a.equal(T.dayName('2027-01-12', now, 'fr'), 'Aujourd’hui');
a.equal(T.dateText('2027-01-14', 'de-sie'), '14. Jänner');
a.equal(T.dayName('2027-01-14', now, 'tr'), 'Perşembe');
a.equal(T.dayName('2027-01-14', now, 'bs'), 'Četvrtak');
a.equal(T.dateText('2027-01-14', 'bs'), '14. januar');
console.log('Sprachen ok');

// Slotlänge und Sicherheit
{
  const S = [{ id: 'k', name: 'Kontrolle', dur: null }],
    o = { ...T.DEFAULTS, services: S, slot: 15, open: { 3: [480, 540] } };
  const n = x => {
    T.configure({ ...o, sicher: x });
    let bs = [],
      r = [];
    for (;;) {
      const z = T.daySlots(bs, D, T.SERVICES[0].plan, now)[0];
      if (!z) return r;
      r.push(z.s - 480);
      bs.push(b(D, z.s, { id: 'q' + z.s, dur: 15, plan: T.SERVICES[0].plan }));
    }
  };
  a.deepEqual(n(0), [0, 15, 30, 45]);
  a.deepEqual(n(-20), [0, 12, 24, 36, 48]);
  a.deepEqual(n(20), [0, 18, 36]);
  T.configure({ ...T.DEFAULTS, sicher: 10 });
  a.equal(T.planen(60), 65);
  console.log('Slot und Sicherheit ok');
}

// Verlängern: nur die zusätzliche Zeit zählt, Puffer, Pause, Schluss und mehrere Plätze zählen mit
{
  const o = {
      ...T.DEFAULTS,
      services: [{ id: 'k', name: 'Kurz', dur: 10, puf: 0 }],
      open: { 3: [480, 1080, 720, 780] },
    },
    z = (b, dur, bs = [], p) => {
      const r = T.dehnen([b, ...bs], b, dur, p);
      return [r.passt, r.plan, r.frei, r.zu, r.wer.map(x => x.id).join()];
    };
  T.configure(o);
  const k = b(D, 600, { dur: 10 });
  a.deepEqual(z(k, 30), [true, 30, 1440, null, '']);
  a.deepEqual(z(k, 30, [b(D, 630, { id: 'n' })]), [true, 30, 630, null, 'n'], 'genau anschließend');
  a.deepEqual(z(k, 35, [b(D, 630, { id: 'n' })]), [false, 35, 630, null, 'n']);
  for (const st of ['hold', 'verify', 'pay', 'req', 'vor', 'done']) a(!z(k, 60, [b(D, 615, { id: 'n', st })])[0], st);
  for (const st of ['off', 'no']) a(z(k, 60, [b(D, 615, { id: 'n', st })])[0], st);
  a(!z(k, 60, [b(D, 615, { id: 'n', src: 'priv' })])[0], 'eigene Zeit');
  a.deepEqual(
    z({ ...k, puf: 20 }, 30, [b(D, 640, { id: 'n' })]),
    [false, 50, 640, null, 'n'],
    'Pause danach zählt mit',
  );
  a.equal(z(k, 150)[3], 'pause');
  a.equal(z(b(D, 1020, { dur: 30 }), 90)[3], 'schluss');
  a.equal(z(b(D, 1020, { dur: 60 }), 60)[3], null);
  a.equal(z(b(D, 1380, { dur: 30 }), 90)[0], false, 'nicht über Mitternacht');
  a(z(k, 60, [b(D, 600, { id: 'v', dur: 10 })])[0], 'schon bestehende Überschneidung stört nicht');
  a(!z(b(D, 600, { dur: 60 }), 90, [b(D, 630, { id: 'v' })])[0]);
  T.configure({ ...o, plaetze: 2 });
  a(z(k, 60, [b(D, 600, { id: 'x' })])[0], 'zweiter Platz');
  a.deepEqual(z(k, 60, [b(D, 600, { id: 'x' }), b(D, 630, { id: 'y' })]), [false, 60, 630, null, 'x,y']);
  a(
    z(k, 60, [b(D, 615, { id: 'x', dur: 15 }), b(D, 630, { id: 'y', dur: 15 })])[0],
    'nacheinander auf dem zweiten Platz',
  );
  a(!z(k, 60, [b(D, 630, { id: 'x', voll: true })])[0]);
  T.configure({ ...o, sicher: 20 });
  a.equal(z(k, 30)[1], 35);
  T.configure({ ...o, sicher: -50 });
  a.equal(z({ ...k, plan: 20 }, 30)[1], 20, 'nie weniger als bisher');
  const S = globalThis.Sprache || (require('../gemeinsam/sprache.js'), globalThis.Sprache),
    x = { 'zeit.minuten': '{n} Min.', 'zeit.stunden': '{n} Std.' };
  a.deepEqual(
    [45, 60, 90, 120, 130, 150].map(n => S.dauer(x, n, 'de')),
    ['45 Min.', '1 Std.', '90 Min.', '2 Std.', '2 Std. 10 Min.', '2,5 Std.'],
  );
  console.log('Verlängern ok');
}

// Folgetermin: verschiedene Tage nach dem alten Termin, gleiche Uhrzeit zuerst, Frist
{
  T.configure(T.DEFAULTS);
  const ms = T.toMs('2027-01-11', 540),
    alt = { d: '2027-01-14', s: 840 },
    l = T.folge([], alt, 60, ms);
  a.equal(l.length, 3);
  a.equal(new Set(l.map(x => x.d)).size, 3);
  a(
    l.every(x => x.d > alt.d && x.s === 840),
    JSON.stringify(l),
  );
  a.equal(T.frist(ms, '2027-01-20', 600), ms + 48 * 36e5);
  a.equal(T.frist(ms, '2027-01-12', 600), T.toMs('2027-01-12', 420));
  a.equal(T.frist(ms, '2027-01-11', 720), null);
  a(T.mobil('0664 1234567') && !T.mobil('05572 12345') && T.mobil('+39 333 1234567') && !T.mobil(''));
  console.log('Folgetermin ok');
}

// Leistungen mit Zeitraum, Schalter und „wieder ab“
{
  T.configure(T.DEFAULTS);
  const tour = { von: '2027-08-02', bis: '2027-08-08' },
    n = T.spanne;
  a.deepEqual(n(undefined, now), ['2027-01-12', '2027-03-09']);
  a.deepEqual(n(tour, now), ['2027-08-02', '2027-08-08'], 'weit voraus schon buchbar');
  a.deepEqual(n(tour, { d: '2027-08-05', m: 0 }), ['2027-08-05', '2027-08-08']);
  a(T.angeboten(tour, { d: '2027-08-08', m: 600 }), 'am letzten Tag noch da');
  a(!T.angeboten(tour, { d: '2027-08-09', m: 0 }), 'danach weg');
  a.equal(n({ von: '2027-05-01', bis: '2027-12-31' }, now)[1], '2027-06-26', 'lange Zeiträume acht Wochen ab Beginn');
  a.equal(n({ von: '2028-01-10', bis: '2028-02-10' }, now)[1], '2028-01-12', 'nie mehr als ein Jahr');
  a(
    !T.buchbar(tour, '2027-08-01', now) &&
      T.buchbar(tour, '2027-08-02', now) &&
      T.buchbar(tour, '2027-08-08', now) &&
      !T.buchbar(tour, '2027-08-09', now),
  );
  const aus = { pause: { von: '2027-01-10', ab: null } },
    ab = { pause: { von: '2027-01-10', ab: '2027-02-01' } },
    bald = { pause: { von: '2027-02-01', ab: '2027-02-08' } };
  a(!T.angeboten(aus, now) && T.angeboten(ab, now) && T.angeboten(bald, now));
  a(!T.buchbar(ab, '2027-01-31', now) && T.buchbar(ab, '2027-02-01', now));
  a(T.buchbar(bald, '2027-01-31', now) && !T.buchbar(bald, '2027-02-07', now) && T.buchbar(bald, '2027-02-08', now));
  a(
    !T.angeboten({ pause: { von: '2027-01-10', ab: '2027-06-01' } }, now) &&
      T.angeboten({ pause: { von: '2027-01-10', ab: '2027-06-01' } }, { d: '2027-04-10', m: 0 }),
    'kommt von selbst wieder',
  );
  a(!T.angeboten({ ...tour, pause: { von: '2027-08-01', ab: null } }, now));
  const s = T.suggest([], 60, now, {}, { s: tour }).list;
  a.equal(s.length, 3);
  a(s.every(x => T.passt(tour, x.d)));
  a(T.suggest([], 60, now, p('Freitag'), { s: tour }).list.every(x => T.passt(tour, x.d)));
  a(T.suggest([], 60, now, {}, { s: ab }).list.length === 3);
  const ms = T.toMs('2027-01-12', 620);
  a(
    T.folge([], { d: '2027-08-03', s: 600 }, 60, ms, null, 3, undefined, tour).every(
      x => x.d > '2027-08-03' && x.d <= '2027-08-08',
    ),
  );
  a.equal(T.folge([], { d: '2027-08-08', s: 600 }, 60, ms, null, 3, undefined, tour).length, 0);
  a(T.quick([], 60, now, {}, 6, null, tour).list.every(x => T.passt(tour, x.d)));
  a.equal(
    T.quick([], 60, now, p('10.8. um 10'), 6, null, tour).list[0].d,
    '2027-08-10',
    'der Betrieb darf auch außerhalb',
  );
  a(T.passt(tour, T.quick([], 60, now, p('8.8. um 10'), 6, null, tour).list[0].d), 'Sonntag zu, nächster im Zeitraum');
  a.equal(T.zeitraum('2027-08-02', '2027-08-08', now, 'de'), '2.–8. August');
  a.match(T.zeitraum('2027-08-02', '2027-08-08', { d: '2026-12-24' }, 'de'), /2027/);
  a.equal(T.zeitraum('2027-08-02', '2027-08-02', now, 'de'), '2. August');
  console.log('Zeitraum und Schalter ok');
}

// Rhythmus: Tage, Wochen, Monate mit kurzem Monatsende, Vorlauf der Erinnerung, Vorschläge zum Wiederkommen
{
  T.configure(T.DEFAULTS);
  const w = (d, n, e) => T.wiederAm(d, { n, e });
  a.deepEqual(
    [
      w('2027-01-12', 10, 't'),
      w('2027-01-12', 5, 'w'),
      w('2027-08-31', 6, 'm'),
      w('2027-08-31', 18, 'm'),
      w('2027-11-30', 3, 'm'),
      w('2027-12-15', 1, 'm'),
      w('2027-01-31', 12, 'm'),
    ],
    ['2027-01-22', '2027-02-16', '2028-02-29', '2029-02-28', '2028-02-29', '2028-01-15', '2028-01-31'],
  );
  a.deepEqual(
    [
      [7, 't'],
      [10, 't'],
      [5, 'w'],
      [6, 'm'],
    ].map(([n, e]) => T.vorlauf('2027-01-12', { n, e })),
    [3, 3, 7, 14],
  );
  a(
    !T.rhythmusOk(null) &&
      !T.rhythmusOk({ n: 5, e: 'constructor' }) &&
      !T.rhythmusOk({ n: 6, e: 't' }) &&
      T.rhythmusOk({ n: 24, e: 'm' }),
  );
  const r = T.rhythm([], { d: '2027-01-11', s: 840 }, 60, now, undefined, { n: 10, e: 't' });
  a.equal(r.length, 3);
  a(
    r.every(x => x.d >= '2027-01-18' && x.d <= '2027-01-21' && x.why === 'rhythmus'),
    JSON.stringify(r),
  );
  a(T.rhythm([], { d: '2026-11-02', s: 840 }, 60, now, undefined, { n: 10, e: 't' }).every(x => x.why === 'wieder'));
  console.log('Rhythmus ok');
}

// Unscharfe Kundensuche: 0 genau, 1 Teil davon, 2 ähnlich, 9 passt nicht
{
  T.configure(T.DEFAULTS);
  const w = (q, x) => globalThis.Suche.treffer(q, x),
    n = (q, name) => w(q, { name }),
    t = q => w(q, { phone: '0676 5550101' }),
    m = q => w(q, { email: 'mia.muster@gmail.com' });
  a.deepEqual([n('mia muster', 'Mia Muster'), n('must', 'Mia Muster'), n('Muster Mia', 'Mia Muster')], [0, 1, 1]);
  for (const [q, x] of [
    ['Mueller', 'Anna Müller'],
    ['Maier', 'Eva Meyer'],
    ['Schmitt', 'Jan Schmidt'],
    ['Sofie', 'Sophie Huber'],
    ['Mutser', 'Mia Muster'],
    ['Hubr', 'Sophie Huber'],
    ['Yildiz', 'Ayşe Yıldız'],
  ])
    a(n(q, x) < 9, q + ' findet ' + x);
  for (const [q, x] of [
    ['Huber', 'Anna Gruber'],
    ['Mia Huber', 'Mia Muster'],
    ['Tom', 'Tim Berger'],
    ['An', 'Jan Schmidt'],
    ['Xaver', 'Mia Muster'],
    ['m', 'Mia Muster'],
    ['--', 'Mia Muster'],
  ])
    a.equal(n(q, x), 9, q + ' findet nicht ' + x);
  a.deepEqual(['+43 676 5550101', '0676 555', '0101', '0676 5550110', '0676 5559999', '01'].map(t), [0, 1, 1, 2, 9, 9]);
  a.deepEqual(
    ['MIA.muster@gmail.com', 'mia.mu', 'mia.muster@gmial.com', 'gmail', 'tom@gmail.com'].map(m),
    [0, 1, 2, 9, 9],
  );
  a.equal(w('mia', { name: '', phone: '', email: [undefined, ''] }), 9);
  console.log('Kundensuche ok');
}
// Übliche Zeiten: Ähnliches zählt zusammen, das Häufigste zuerst, sonst das Neueste
{
  a.deepEqual(
    T.gewohnheit([
      [2, 720],
      [1, 1020],
      [1, 960],
      [5, 600],
    ]),
    [
      { wd: 1, s: 1020, n: 2 },
      { wd: 2, s: 720, n: 1 },
      { wd: 5, s: 600, n: 1 },
    ],
  );
  a.deepEqual(T.gewohnheit([]), []);
  a.equal(
    T.gewohnheit([
      [1, 540],
      [1, 900],
    ]).length,
    2,
    'morgens und nachmittags sind zweierlei',
  );
  const now = { d: '2027-01-04', m: 600 },
    ziel = '2027-01-21',
    z = [
      [1, 900],
      [2, 720],
      [1, 930],
    ],
    r = T.gewohnt([], null, 60, z, ziel, now);
  a.deepEqual(
    r.map(x => [T.wd(x.d), x.s, x.oft]),
    [
      [1, 900, true],
      [2, 720, false],
    ],
  );
  a.equal(r[0].d, '2027-01-18', 'der nähere Montag');
  a.equal(T.gewohnt([], null, 60, z, ziel, now, x => x.d !== '2027-01-18')[0].d, '2027-01-25');
  a.deepEqual(
    T.gewohnt([], null, 60, z, ziel, now, () => false),
    [],
  );
  a.deepEqual(T.gewohnt([], null, 60, [], ziel, now), []);
  a(T.gewohnt([], null, 60, [[1, 900]], '2027-01-05', now).every(x => x.d >= now.d));
  console.log('Übliche Zeiten ok');
}
// Kunden am Telefon
{
  require('../gemeinsam/kunden.js');
  const K = globalThis.Kunden,
    n = { d: '2027-01-20', m: 600 },
    R = (d, s, name, phone, x = {}) => ({
      id: d + s + name,
      d,
      s,
      dur: 60,
      name,
      phone,
      svc: 'herren',
      sname: 'Herrenschnitt',
      src: 'tel',
      st: 'done',
      lang: 'de',
      ...x,
    }),
    M = '0664 1111111',
    H = '0664 2222222';
  const rows = [
    R('2026-12-28', 1080, 'Mehmet Yıldız', M),
    R('2027-01-04', 1080, 'Mehmet', '+43 664 1111111'),
    R('2027-01-05', 600, 'Mehmet Kaya', '0664 3333333'),
    R('2027-01-06', 720, 'Anna Huber', H),
    R('2027-01-07', 720, 'Ben Huber', H, { st: 'no' }),
    R('2027-01-08', 540, 'Telefonkunde', '0664 4444444'),
    R('2027-01-08', 600, 'Telefonkunde', ''),
    R('2027-01-11', 660, 'Privat', '', { src: 'priv', st: 'ok' }),
    R('2027-01-22', 600, 'Anna Huber', H, { st: 'ok' }),
    R('2027-01-25', 600, 'Lösch Mich', '0664 5555555', { st: 'off' }),
  ];
  const alle = K.kunden(
      rows,
      [
        { phone: '+436649999999', name: 'Gerda', grund: 'x' },
        { phone: '+436641111111', name: '', grund: '' },
      ],
      n,
    ),
    wer = (name, nummer) => {
      const f = K.finden(alle, { name, nummer });
      return [f.sicher?.name ?? null, f.unklar, f.treffer.length];
    };
  a.deepEqual(alle.map(k => k.name).sort(), [
    '',
    'Anna Huber',
    'Ben Huber',
    'Gerda',
    'Lösch Mich',
    'Mehmet Kaya',
    'Mehmet Yıldız',
  ]);
  const m = alle.find(k => k.name === 'Mehmet Yıldız'),
    anna = alle.find(k => k.name === 'Anna Huber');
  a.equal(m.termine.length, 2, 'gleiche Nummer, andere Schreibweise');
  a.equal(m.war.d, '2027-01-04');
  a(m.gesperrt);
  a.equal(anna.kommt.d, '2027-01-22');
  a.equal(alle.find(k => k.name === 'Ben Huber').gefehlt, 1);
  a.equal(alle.find(k => k.name === 'Lösch Mich').war, undefined);
  a.equal(alle.at(-1).name, 'Gerda');
  a.deepEqual(wer('Mehmet'), [null, true, 2], 'zwei Mehmets: nachfragen');
  a.deepEqual(wer('Mehmet Yildiz').slice(0, 2), ['Mehmet Yıldız', false]);
  a.deepEqual(wer('Kaya').slice(0, 2), ['Mehmet Kaya', false]);
  a.deepEqual(wer('Mehmt'), [null, false, 2], 'nur ähnlich: vorschlagen, nicht wählen');
  a.deepEqual(wer('', '+43 664 1111111'), ['Mehmet Yıldız', false, 1]);
  a.deepEqual(wer('', '1111'), [null, true, 1], 'Teil der Nummer: antippen');
  a.deepEqual(wer('', '0664 1111112'), [null, false, 1], 'ganze neue Nummer, nur ähnlich');
  a.deepEqual(wer('', '987'), [null, false, 0]);
  {
    const l = K.kunden(
        [R('2027-01-04', 600, 'Stefan Maier', '0664 8000001'), R('2027-01-05', 600, 'Sophie Meier', '+49 171 3920025')],
        [],
        n,
      ),
      f = x => {
        const r = K.finden(l, x);
        return [r.sicher?.name, r.unklar, r.treffer.length];
      };
    a.deepEqual(f({ name: 'Meier' }), [undefined, true, 2], 'klingt gleich: nachfragen');
    a.deepEqual(f({ name: 'Sophie Meier' }).slice(0, 2), ['Sophie Meier', false]);
    a.deepEqual(f({ name: 'Stefan' }), ['Stefan Maier', false, 1]);
    for (const nummer of ['0171 392', '0171 3920025'])
      a.deepEqual(f({ nummer }), [undefined, true, 1], 'Nachbarland ' + nummer);
  }
  {
    const l = K.kunden(
      [R('2027-01-04', 600, 'Ende', '0678 000354'), R('2027-01-05', 600, 'Mitte', '0678 354000')],
      [],
      n,
    );
    a.deepEqual(
      K.finden(l, { nummer: '354' }).treffer.map(k => k.name),
      ['Ende', 'Mitte'],
      'letzte Ziffern zuerst',
    );
  }
  a.deepEqual(wer('', H), [null, true, 2], 'Familie mit einer Nummer');
  a.deepEqual(wer('Ben', H).slice(0, 2), ['Ben Huber', false]);
  a.deepEqual(wer('Mehmet', '0664 7777777'), [null, false, 0], 'andere Nummer, anderer Mehmet');
  a.deepEqual(wer('Xaver'), [null, false, 0]);
  for (const t of ['0664 123', '4512', '+43 (0) 664/12-3']) a(K.istNummer(t), t);
  for (const t of ['15.1.', '15:30', 'um 1530', '12', '']) a(!K.istNummer(t), t);
  const z = K.zeiten(m, n);
  a.deepEqual(z, [
    [1, 1080],
    [1, 1080],
  ]);
  a.deepEqual(K.muster(z), ['Montagabend']);
  a.deepEqual(K.muster([[1, 1080]]), [], 'einmal ist keine Gewohnheit');
  a.deepEqual(
    K.muster([
      [3, 720],
      [1, 1080],
      [3, 750],
      [1, 1110],
    ]),
    ['Mittwochmittag', 'Montagabend'],
  );
  T.configure({
    ...T.DEFAULTS,
    open: { 1: [540, 1200], 2: [540, 1200], 3: [540, 1200] },
    services: globalThis.Branchen.BRANCHEN[0].services,
  });
  const s = T.svc('herren'),
    ms = T.toMs(n.d, n.m),
    v = K.passend([], s, 60, z, n.d, ms, s);
  a.deepEqual([v[0].d, v[0].s, v[0].warum], ['2027-01-25', 1080, 'wie meistens']);
  a.equal(new Set(v.map(x => x.d)).size, v.length);
  a(v.every(x => x.s === 1080));
  a.deepEqual(K.passend([], s, 60, [], n.d, ms, s), []);
  const w = T.quick([], 60, n, K.wunsch([1, 3], 'ab', n.d), 6, null, s);
  a(w.exact && w.list.every(x => [1, 3].includes(T.wd(x.d)) && x.s >= 960), 'Montag oder Mittwoch abends');
  a.deepEqual(K.wunsch([], 'vm', null), { to: 720 });
  const x = K.naechste([], 60, n, s);
  a.deepEqual([x[0].d, x[0].s, x.length], [n.d, 600, 6]);
  a.deepEqual(K.naechste([], 900, n, s), []);
  a(
    T.quick([], 60, n, T.parse('Montag Abend', n), 6, null, s).list.some(x => x.s >= 1080),
    'Abend endet nicht um 18 Uhr',
  );
  {
    const S = {
        id: 'k1',
        name: 'Mehmet Yıldız',
        phone: M,
        seit: '2026-06-01',
        war: { d: '2026-12-14', s: 1080, svc: 'herren', sname: 'Herrenschnitt' },
        zeiten: [
          [1, 1080],
          [1, 1080],
          [3, 720],
          [3, 720],
        ],
      },
      wer = (r, s) => K.kunden(r, [], n, s).find(k => k.name.startsWith('Mehmet'));
    let k = wer([], [S]);
    a.deepEqual(
      [k.war.d, k.svc, K.muster(K.zeiten(k, n))],
      ['2026-12-14', 'herren', ['Montagabend', 'Mittwochmittag']],
      'nur gemerkt',
    );
    k = wer([R('2027-01-04', 600, 'Mehmet', M)], [S]);
    a.deepEqual(
      [k.war.d, k.name, K.zeiten(k, n)],
      [
        '2027-01-04',
        'Mehmet Yıldız',
        [
          [1, 600],
          [1, 1080],
          [1, 1080],
          [3, 720],
          [3, 720],
        ],
      ],
    );
    a.equal(
      K.kunden([R('2027-01-06', 720, 'Anna Huber', H)], [], n, [{ ...S, name: 'Ben Huber', phone: H }]).length,
      2,
      'nur wer zugestimmt hat',
    );
  }
  // Eine Nummer ist keine Person: Im Zweifel wird nichts zusammengelegt
  {
    const F = '0664 6666666',
      G = '0664 7777777',
      B = (d, name, phone = F, x = {}) => R('2027-01-' + d, 600, name, phone, x),
      k = (r, s = []) => K.kunden(r, [], n, s),
      namen = l =>
        l.map(x => [x.name, x.termine.length]).sort((x, y) => x[0].length - y[0].length || (x[0] < y[0] ? -1 : 1)),
      f = (l, x) => {
        const r = K.finden(l, x);
        return [r.sicher?.name, r.unklar];
      };
    const anna = B('04', 'Anna Huber'),
      mayer = B('05', 'Anna Huber-Mayer'),
      kurz = B('06', 'Anna'),
      leer = B('07', 'Telefonkunde'),
      ben = B('03', 'Ben Huber');
    for (const r of [
      [anna, mayer, kurz],
      [kurz, mayer, anna],
      [mayer, kurz, anna],
    ])
      a.deepEqual(
        namen(k(r)),
        [
          ['Anna', 1],
          ['Anna Huber', 1],
          ['Anna Huber-Mayer', 1],
        ],
        'Familie, jede Reihenfolge',
      );
    {
      const l = k([anna, mayer, kurz]);
      a.deepEqual(f(l, { nummer: F }), [undefined, true]);
      a.deepEqual(f(l, { name: 'Anna', nummer: F }), [undefined, true]);
      a.deepEqual(f(l, { name: 'Anna Huber', nummer: F }), ['Anna Huber', false]);
      a.deepEqual(f(l, { name: 'Clara', nummer: F }), [undefined, true]);
      a.deepEqual(f(l, { name: 'Anna' }), [undefined, true]);
    }
    a.deepEqual(namen(k([anna, kurz])), [['Anna Huber', 2]], 'nur eine kann gemeint sein');
    a.deepEqual(
      namen(k([anna, ben, leer])),
      [
        ['', 1],
        ['Ben Huber', 1],
        ['Anna Huber', 1],
      ],
      'ohne Namen bei keinem',
    );
    a.deepEqual(namen(k([anna, leer])), [['Anna Huber', 2]]);
    {
      const l = k([B('04', 'Eva Gruber'), B('05', 'Eva Gruber', G)]);
      a.equal(l.length, 2, 'gleicher Name, zwei Nummern');
      a.deepEqual(f(l, { name: 'Eva Gruber' }), [undefined, true]);
      a.deepEqual(K.finden(l, { name: 'Eva Gruber', nummer: G }).sicher.phone, G);
    }
    {
      const id = l => l.find(x => x.name === 'Anna Huber').id,
        vor = id(k([anna]));
      for (const r of [
        [ben, anna],
        [ben, anna, mayer, leer],
        [anna, B('30', 'Anna Huber', F, { st: 'ok' })],
      ])
        a.equal(id(k(r)), vor, 'die Wahl hält');
    }
    {
      const l = k([B('04', 'Mia', '', { ort: 'kunde', adr: 'Gasse 1' }), B('05', 'Mia', '')]);
      a.deepEqual(
        [l.length, l[0].vage, l[0].adr, l[0].svc, K.zeiten(l[0], n)],
        [1, true, '', undefined, []],
        'nur ein Vorname: keine Vorschläge',
      );
      a.deepEqual(K.zeiten(k([B('04', 'Mia Muster', '')])[0], n).length, 1);
    }
    {
      const s = (name, id) => ({ id, name, phone: F, seit: '2026-06-01', war: null, zeiten: [[1, 1080]] }),
        S1 = s('Anna Huber', 'k1'),
        S2 = s('Anna', 'k2');
      a.equal(K.stammVon(B('04', 'huber ANNA', '+43 664 6666666'), [S1]), S1);
      for (const x of ['Anna', 'Anna Huber-Mayer', 'Ben Huber', 'Telefonkunde', ''])
        a.equal(K.stammVon(B('04', x), [S1]), undefined, x + ' hat nicht zugestimmt');
      a.equal(K.stammVon(B('04', 'Anna Huber', G), [S1]), undefined);
      const l = k([anna, mayer, ben], [S1]);
      a.deepEqual(
        l.filter(x => x.stamm).map(x => x.name),
        ['Anna Huber'],
      );
      a.deepEqual(
        K.zeiten(
          l.find(x => x.name === 'Ben Huber'),
          n,
        ),
        [[0, 600]],
      );
      a.deepEqual(
        k([anna], [S1, S2])
          .map(x => [x.name, x.stamm.id])
          .sort(),
        [
          ['Anna Huber', 'k1'],
          ['Anna', 'k2'],
        ],
        'wer selbst zugestimmt hat, ist eine eigene Person',
      );
    }
  }
  // Persönlicher Rhythmus: gerechnet ab dem letzten echten Besuch mit diesem Angebot. Heute ist Mittwoch, 20. Jänner 2027.
  {
    const F = '0664 6666666',
      tag = x => T.add(n.d, x),
      B = (x, svc = 'herren', o = {}) => R(tag(x), 720, 'Dora Dienstag', F, { svc, ...o }),
      k5 = { n: 5, e: 'w' },
      S = (o = {}) => ({
        id: 'k1',
        v: 2,
        name: 'Dora Dienstag',
        phone: F,
        seit: '2026-06-01',
        war: null,
        zeiten: [],
        je: {},
        ...o,
      }),
      wer = (rows, s) => K.kunden(rows, [], n, s ? [s] : [])[0],
      h = { id: 'herren', rhythmus: null },
      h4 = { id: 'herren', rhythmus: { n: 4, e: 'w' } };
    // Vor vier Wochen da, alle fünf Wochen, Dienstagmittag: der Vorschlag ist nächste Woche
    const vor4 = '2026-12-22',
      s5 = S({
        war: { d: vor4, s: 720, svc: 'herren', sname: '' },
        zeiten: [
          [2, 720, 'herren'],
          [2, 735, 'herren'],
        ],
        je: { herren: { d: vor4, s: 720, takt: k5 } },
      });
    let k = wer([], s5),
      f = K.faellig(k, h4, n);
    a.deepEqual([f.am, f.eigen, f.vorbei], ['2027-01-26', true, false], 'der eigene geht vor dem des Angebots');
    let p = K.passend([], T.svc('herren'), 60, K.zeiten(k, n, 'herren'), f.am, ms, T.svc('herren'));
    a.deepEqual([p[0].d, p[0].s, p[0].warum], ['2027-01-26', 720, 'wie meistens']);
    a.equal(T.wiederAm(n.d, k5), '2027-02-24', 'ausdrücklich ab heute bleibt möglich');
    p = K.passend(
      [B(6, 'herren', { st: 'ok' })],
      T.svc('herren'),
      60,
      K.zeiten(k, n, 'herren'),
      f.am,
      ms,
      T.svc('herren'),
    );
    a(
      p.length && !p.some(x => x.d === '2027-01-26' && x.s === 720) && Math.abs(T.diff(f.am, p[0].d)) <= 7,
      'belegt: etwas in der Nähe',
    );
    {
      const spaet = K.faellig(wer([], S({ je: { herren: { d: tag(-60), s: 720, takt: k5 } } })), h, n);
      a.deepEqual([spaet.am < n.d, spaet.vorbei], [true, true], 'überfällig');
    }
    a.deepEqual(
      [K.faellig(wer([B(-7)]), h4, n).eigen, K.faellig(wer([B(-7)]), h, n), K.faellig(null, h4, n)],
      [false, null, null],
    );
    // Was ein Besuch ist
    for (const [b, ja] of [
      [B(-1, 'herren', { st: 'ok' }), true],
      [B(0, 'herren', { st: 'done' }), true],
      [B(0, 'herren', { st: 'ok', s: 570 }), false],
      [B(0, 'herren', { st: 'ok', s: 540 }), true],
      [B(-1, 'herren', { st: 'no' }), false],
      [B(-1, 'herren', { st: 'off' }), false],
      [B(3, 'herren', { st: 'ok' }), false],
      [B(-1, 'herren', { st: 'req' }), false],
    ])
      a.equal(K.besucht(b, n), ja, b.st + b.d + b.s);
    k = wer(
      [B(-14), B(-7, 'herren', { st: 'no' }), B(-3, 'herren', { st: 'off' }), B(9, 'herren', { st: 'ok' })],
      S({ je: { herren: { takt: k5 } } }),
    );
    a.deepEqual(
      [K.faellig(k, h, n).war, k.kommt.d],
      [tag(-14), tag(9)],
      'nicht gekommen, abgesagt und kommend ändern nichts',
    );
    // Zwei Angebote, jedes für sich
    k = wer(
      [B(-21, 'herren', { s: 600 }), B(-7, 'bart', { s: 900 })],
      S({ je: { bart: { takt: { n: 2, e: 'w' } }, herren: { takt: k5 } } }),
    );
    a.deepEqual([K.faellig(k, h, n).am, K.faellig(k, { id: 'bart' }, n).am], [tag(14), tag(7)]);
    a.deepEqual(
      [
        K.zeiten(k, n, 'herren').map(z => z[1]),
        K.zeiten(k, n, 'bart').map(z => z[1]),
        K.zeiten(k, n).length,
        K.zeiten(k, n, 'damen').length,
      ],
      [[600], [900], 2, 2],
    );
    // Keine scheinbare Genauigkeit
    a.equal(K.abstand(wer([B(-7)]), 'herren', n), null);
    a.equal(K.abstand(wer([B(-21), B(-7)]), 'herren', n), null);
    a.deepEqual(K.abstand(wer([B(-29), B(-14), B(-1)]), 'herren', n), { n: 2, e: 'w' });
    a.equal(K.abstand(wer([B(-29), B(-26), B(-1)]), 'herren', n), null, 'unregelmäßig');
    // Langer Rhythmus: übliche Zeit auch weit voraus
    for (const t of [
      { n: 12, e: 'm' },
      { n: 24, e: 'm' },
    ]) {
      const ziel = T.wiederAm(n.d, t),
        x = K.passend(
          [],
          T.svc('herren'),
          60,
          [
            [2, 720],
            [2, 720],
          ],
          ziel,
          ms,
          T.svc('herren'),
        );
      a(
        x.length && T.wd(x[0].d) === 2 && x[0].s === 720 && Math.abs(T.diff(ziel, x[0].d)) <= 7,
        JSON.stringify([ziel, x[0]]),
      );
    }
    // Aufheben und löschen
    const nie = () => null,
      alt = { id: 'k1', name: 'Dora', phone: F, seit: '2026-06-01', war: null, zeiten: [] },
      am = (k, d, hat = [], t = nie) => K.behalten(k, hat, { d, m: 600 }, t);
    {
      const x = K.dazu(alt, B(-40));
      a.deepEqual([x.zeiten, x.je], [[[T.wd(tag(-40)), 720]], undefined], 'ohne neues Ja kommt nichts dazu');
      const y = K.dazu(K.dazu(S({ je: { herren: { takt: k5 } } }), B(-40)), B(-35, 'bart'));
      a.deepEqual(
        [y.je, y.war.svc, y.zeiten[0][2]],
        [{ herren: { takt: k5, d: tag(-40), s: 720 }, bart: { d: tag(-35), s: 720 } }, 'bart', 'bart'],
      );
    }
    const d0 = '2027-01-01',
      v = (takt, x = {}) =>
        S({
          war: { d: d0, s: 720, svc: 'herren', sname: '' },
          zeiten: [[5, 720, 'herren']],
          je: { herren: { d: d0, s: 720, ...(takt ? { takt } : {}) }, ...x },
        });
    for (const [k, letzter] of [
      [{ ...alt, war: { d: d0, s: 1, svc: 'herren' } }, '2028-01-01'],
      [v(), '2028-01-01'],
      [v(k5), '2028-01-01'],
      [v({ n: 12, e: 'm' }), '2028-04-01'],
      [v({ n: 24, e: 'm' }), '2029-04-01'],
    ]) {
      a(am(k, letzter), letzter);
      a.equal(am(k, T.add(letzter, 1)), null, 'weg nach ' + letzter);
    }
    a(
      am(v(), '2028-03-31', [], () => ({ n: 12, e: 'm' })),
      'auch der lange Rhythmus des Angebots zählt',
    );
    a(
      !am({ ...alt, war: { d: d0, s: 1, svc: 'herren' } }, '2028-03-31', [], () => ({ n: 12, e: 'm' })),
      'altes Ja: höchstens zwölf Monate',
    );
    {
      const x = am(v(null, { farbe: { d: '2026-06-01', s: 600, takt: { n: 24, e: 'm' } } }), '2028-02-01');
      a.deepEqual(
        [Object.keys(x.je), x.war.svc, x.zeiten],
        [['farbe'], 'farbe', []],
        'jedes Angebot hat seine eigene Frist',
      );
    }
    {
      const spaet = '2028-02-01',
        b = (st, d) => ({ ...B(0), st, d });
      a(am(v(), spaet, [b('ok', '2028-03-01')]), 'kommender Termin hält');
      for (const st of ['off', 'no']) a.equal(am(v(), spaet, [b(st, '2028-01-20')]), null, st + ' verlängert nichts');
      a(am(S(), n.d, [B(-3, 'herren', { st: 'no' })]), 'gerade erst zugestimmt');
      a.equal(am(S({ je: { herren: { takt: k5 } } }), n.d), null, 'nie da gewesen');
    }
  }
  console.log('Kunden am Telefon ok');
}
