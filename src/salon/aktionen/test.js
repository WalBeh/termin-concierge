// Nur in der lokalen Testumgebung erreichbar: Tage vorspulen und alte Stände herstellen.
import * as K from '../../krypto.js';
import { T } from '../gemeinsam.js';
import { ausAngebot } from '../termin.js';

export const aktionen = {
  async testTag(salon, x) {
    // tut so, als wäre es an diesem Tag 10 Uhr
    const n = { d: x.d, m: 600 };
    if (x.nurLoeschen) {
      salon.clean(n);
      return;
    }
    if (!x.nurFolge) salon.remind(n);
    await salon.folge(n);
    if (!x.nurFolge) salon.clean(n);
  },
  testBesuch(salon, x, { c }) {
    // ein Besuch, der schon war
    const s = T.svc(x.svc);
    salon.speicher.save({
      id: 'b' + K.random(9),
      token: K.random(),
      d: x.d,
      s: x.s,
      ...ausAngebot(s),
      dur: s.dur,
      plan: s.plan,
      name: x.name || 'Telefonkunde',
      phone: x.phone || '',
      email: '',
      lang: c.sprachen.std,
      via: 'wa',
      src: 'tel',
      st: x.st || 'done',
      created: Date.now(),
      msg: {},
      pay: null,
      amount: 0,
      ...(x.notiz ? { notiz: x.notiz } : {}),
    });
  },
  // Einstellungen wie vor 2.8
  testAlt(salon, x, { c }) {
    const { profile, std, tage, ...alt } = c;
    salon.speicher.legeCfg({ ...alt, prof: { part: x.part, max: x.max } });
  },
  // ms: so lange läuft die Frist noch
  testFrist(salon, x, { b, need }) {
    need('vor', 'req');
    salon.speicher.save({ ...b, until: Date.now() - 1 + (x.ms || 0) });
    salon.begin();
  },
};
