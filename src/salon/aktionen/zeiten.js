// Zeiten, die nicht aus einem Kundentermin entstehen: eigene Zeit, Urlaub und das Buchungsprofil eines Tages.
import * as K from '../../krypto.js';
import { T } from '../gemeinsam.js';
import { isDay, must, str } from '../hilfen.js';

export const aktionen = {
  // Eigene Zeit: frei wählbar, auch außerhalb der Öffnung, an mehreren Tagen oder wiederholt. Bestehende Termine bleiben stehen.
  block(salon, x, { b, c, now, need }) {
    const from = x.from,
      to = b ? from : x.to || from,
      dauer = x.e - x.s,
      wdh = b ? 0 : x.wdh || 0;
    must(
      isDay(from) && isDay(to) && from >= now.d && from <= to && T.diff(from, to) < 60 && T.diff(now.d, from) < 400,
      'Bitte prüf den Tag.',
    );
    must(
      Number.isInteger(x.s) &&
        Number.isInteger(x.e) &&
        x.s >= 0 &&
        x.e <= 1440 &&
        dauer >= 5 &&
        (from > now.d || x.e > now.m),
      'Bitte prüf die Uhrzeit.',
    );
    must([0, 1, 2, 4].includes(wdh) && (!wdh || [3, 6, 12].includes(x.monate)), 'Bitte prüf die Wiederholung.');
    const daten = {
      s: x.s,
      dur: dauer,
      name: str(x.titel, 60) || 'Privat',
      voll: c.plaetze > 1 && x.voll === true,
    };
    if (b) {
      need('ok');
      must(b.src === 'priv', 'Das ist ein Kundentermin.');
      const undo = salon.snap(b);
      salon.speicher.save({ ...b, ...daten, d: from, seq: (b.seq || 0) + 1 });
      return { undo };
    }
    const tage = new Set();
    for (let d = from; d <= to; d = T.add(d, 1))
      if (from === to || T.OPEN[T.wd(d)])
        for (let w = 0; w <= (wdh ? x.monate * 30.5 : 0); w += wdh * 7 || 1) tage.add(T.add(d, w));
    must(tage.size, 'In diesen Tagen ist ohnehin zu.');
    must(tage.size <= 160, 'Das sind zu viele Tage auf einmal. Bitte teil sie auf.');
    const serie = tage.size > 1 ? 's' + K.random(6) : undefined,
      neu = [...tage].map(d =>
        salon.speicher.save({
          id: 'b' + K.random(9),
          d,
          ...daten,
          ...(serie ? { serie } : {}),
          svc: null,
          sname: 'Privat',
          phone: '',
          src: 'priv',
          st: 'ok',
          created: Date.now(),
          msg: {},
        }),
      );
    return { undo: salon.snap(...neu.map(r => ({ id: r.id, neu: true }))), anzahl: neu.length };
  },
  blockWeg(salon, x, { b, rows, need }) {
    need('ok');
    must(b.src === 'priv', 'Das ist ein Kundentermin.');
    const l = x.alle && b.serie ? rows.filter(r => r.serie === b.serie && r.st === 'ok' && r.d >= b.d) : [b];
    const undo = salon.snap(...l);
    for (const r of l) salon.speicher.save({ ...r, st: 'off' });
    return { undo };
  },
  away(salon, x, { c }) {
    must(isDay(x.from) && isDay(x.to) && x.from <= x.to && T.diff(x.from, x.to) < 400, 'Bitte prüf die Tage.');
    salon.speicher.setCfg({
      ...c,
      away: [...c.away, { id: 'a' + K.random(6), from: x.from, to: x.to, note: str(x.note, 40) || 'Geschlossen' }].sort(
        (a, b) => (a.from < b.from ? -1 : 1),
      ),
    });
  },
  awayDel(salon, x, { c }) {
    salon.speicher.setCfg({ ...c, away: c.away.filter(a => a.id !== x.away) });
  },
  // Buchungsprofil für einen Tag oder eine Woche. Ohne profil gilt dort wieder der Standard.
  profil(salon, x, { c, now }) {
    must(
      isDay(x.from) &&
        isDay(x.to) &&
        x.from <= x.to &&
        x.to >= now.d &&
        T.diff(x.from, x.to) < 62 &&
        T.diff(now.d, x.to) < 400,
      'Bitte prüf die Tage.',
    );
    must(!x.profil || c.profile.some(p => p.id === x.profil), 'Dieses Profil gibt es nicht mehr.', 409);
    const tage = { ...c.tage };
    for (let d = x.from < now.d ? now.d : x.from; d <= x.to; d = T.add(d, 1))
      if (x.profil && x.profil !== c.std) tage[d] = x.profil;
      else delete tage[d];
    const undo = salon.snap();
    salon.back.tage = c.tage;
    salon.speicher.setCfg({ ...c, tage });
    return { undo };
  },
};
