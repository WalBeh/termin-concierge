// Der Betrieb selbst: Einstellungen, Branche, Bilder, Kalender-Abo, Passwort.
import * as K from '../../krypto.js';
import { legeBilder, pruefeEinstellungen } from '../einstellungen.js';
import { B } from '../gemeinsam.js';
import { bildAus, json, MIN, must } from '../hilfen.js';
import { ohneVeraltete } from '../sprachen.js';

export const aktionen = {
  cfg(salon, x, { c }) {
    const bilder = {},
      n = pruefeEinstellungen(salon, c, x.set || {}, bilder),
      eigene = ohneVeraltete(salon, c, n, true);
    if (x.fragen && eigene.length) return json({ ok: true, frage: eigene });
    if (!x.behalten) ohneVeraltete(salon, c, n);
    if (salon.speicher.get('kiStand')?.grund === 'dienst') salon.speicher.del('kiStand');
    salon.speicher.setCfg(n);
    legeBilder(salon, n, bilder);
    salon.speicher.texteNeu();
  },
  branche(salon, x, { c }) {
    const v = B.BRANCHEN.find(v => v.id === x.branche);
    must(v, 'Diese Vorlage gibt es nicht.');
    const n = {
      ...c,
      branche: v.id,
      services: v.services,
      felder: v.felder,
      open: v.open,
      plaetze: v.plaetze,
      slot: v.slot,
      sicher: 0,
      produkte: { an: false, liste: v.produkte },
      look: { ...c.look, icon: v.icon },
      salon: { ...c.salon, taetigkeit: v.taetigkeit, kammer: v.kammer },
      sprachen: { std: v.sprache, an: [v.sprache, ...c.sprachen.an.filter(s => !/^de/.test(s))] },
    };
    ohneVeraltete(salon, c, n);
    salon.speicher.setCfg(n);
    legeBilder(salon, n);
    salon.speicher.texteNeu();
  },
  logo(salon, x, { c }) {
    if (!x.daten) {
      salon.speicher.del('logo');
      salon.speicher.setCfg({ ...c, look: { ...c.look, logo: 0 } });
      return;
    }
    salon.speicher.set('logo', bildAus(x.daten, 400000));
    salon.speicher.setCfg({ ...c, look: { ...c.look, logo: Date.now() } });
  },
  foto(salon, x, { c }) {
    // Titelbild oder Porträt für Designs mit eigenem Auftakt, ohne daten wird es gelöscht
    must(['titel', 'portrait'].includes(x.art), 'Ungültig.');
    if (x.daten) salon.speicher.set(x.art, bildAus(x.daten, 400000));
    else salon.speicher.del(x.art);
    salon.speicher.setCfg({
      ...c,
      look: { ...c.look, [x.art]: x.daten ? Date.now() : 0, ...(x.art === 'titel' ? { titelPos: 50 } : {}) },
    });
  },
  aboNeu(salon) {
    salon.speicher.setAbo(K.random(24));
  },
  async password(salon, x, { session }) {
    must(salon.speicher.limit('pw', 8, 15 * MIN), 'Zu viele Versuche. Bitte warte eine Viertelstunde.', 429);
    must(
      await K.checkPassword(String(x.old ?? '').slice(0, 200), salon.env.APP_SECRET, salon.speicher.get('passwort')),
      'Das bisherige Passwort stimmt nicht.',
    );
    const pw = String(x.password ?? '');
    must(pw.length >= 10 && pw.length <= 200, 'Das neue Passwort braucht mindestens 10 Zeichen.');
    salon.speicher.set('passwort', await K.hashPassword(pw, salon.env.APP_SECRET));
    salon.speicher.sitzungenWeg(session);
  },
  logout(salon, x, { session }) {
    salon.speicher.sitzungWeg(session);
    return json({ ok: true }, 200, { 'Set-Cookie': 'sitzung=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0' });
  },
};
