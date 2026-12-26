// Sicherung herunterladen und in eine frische Installation einspielen.
import { gueltig, istZu, tresor } from '../tresor.js';
import { VERSION } from '../version.js';
import { T } from './gemeinsam.js';
import { bildAus, json, MIN, must, Nein, str } from './hilfen.js';
import { gescheitert } from './nachrichten.js';
import { TABELLEN } from './tabellen.js';

const KENNZEICHEN = 'termin-concierge-sicherung',
  FORMAT = 1;

// Alles, was eine frische Installation zum Weiterarbeiten braucht, in einer Datei. Verschlüsselt mit KUNDEN_SCHLUESSEL, nur die ohnehin öffentlichen Bilder liegen lesbar daneben.
// Nicht dabei: das Passwort, Anmeldungen und die Schlüssel von Resend, Stripe, Meta und Turnstile. Welche Tabellen dazugehören, steht in src/salon/tabellen.js.
export function sichere(salon) {
  const alle = t => salon.speicher.sql.exec(`SELECT * FROM ${t}`).toArray(),
    am = Date.now();
  const z = salon.speicher.tresor.zu('sicherung', {
    am,
    cfg: salon.speicher.leseCfg() || {},
    abo: salon.speicher.aboSchluessel(),
    kennung: salon.speicher.kennungsSchluessel(),
    sprachen: salon.speicher.werte('sprache:'),
    ...Object.fromEntries(
      Object.entries(TABELLEN)
        .filter(([name, t]) => t.sicherung && name !== 'werte')
        .map(([name, t]) => [name, t.person ? t.person.alle(salon.speicher) : alle(name)]),
    ),
    saetze: salon.speicher.get('beiseite', []),
  });
  salon.speicher.set('gesichert', am);
  salon.push();
  return json(
    {
      art: KENNZEICHEN,
      format: FORMAT,
      version: VERSION,
      am,
      bilder: salon.speicher.werte('logo', 'titel', 'portrait', 'bild:'),
      z,
    },
    200,
    { 'Content-Disposition': `attachment; filename="termin-sicherung-${salon.speicher.now().d}.json"` },
  );
}

// Einspielen geht nur, solange es hier noch keine Kundendaten gibt. So kann eine Sicherung nie etwas überschreiben.
export function istLeer(salon) {
  return (
    Object.entries(TABELLEN).every(
      ([name, { belegt }]) =>
        !belegt || !salon.speicher.sql.exec(`SELECT 1 FROM ${name} WHERE ${belegt} LIMIT 1`).toArray().length,
    ) && !salon.speicher.cfg().sperrliste.length
  );
}

export async function spieleEin(salon, { datei: f, schluessel }) {
  must(
    istLeer(salon),
    'Hier gibt es schon Kundendaten. Eine Sicherung lässt sich nur in eine frische Installation einspielen, damit nichts überschrieben wird.',
    409,
  );
  must(salon.speicher.limit('schluessel', 30, 15 * MIN), 'Zu viele Versuche. Bitte warte eine Viertelstunde.', 429);
  must(f?.art === KENNZEICHEN && istZu(f.z), 'Das ist keine Sicherung dieser App.', 400, { field: 'datei' });
  must(
    f.format === FORMAT,
    'Diese Sicherung stammt aus einer neueren Version. Spiel zuerst die neueste Version der App ein.',
    400,
    { field: 'datei' },
  );
  const k = str(schluessel, 80);
  must(!k || gueltig(k), 'Der Schlüssel ist nicht vollständig. Er hat genau 43 Zeichen.', 400, {
    field: 'schluessel',
  });
  let x;
  try {
    x = (k ? tresor(k) : salon.speicher.tresor).auf('sicherung', f.z);
  } catch {
    throw new Nein(
      k
        ? 'Dieser Schlüssel passt nicht zur Sicherung, oder die Datei ist beschädigt.'
        : 'Die Sicherung ist mit einem anderen Schlüssel verschlüsselt. Trag den Schlüssel der alten Installation ein.',
      400,
      { field: 'schluessel' },
    );
  }
  const lege = (t, l) => {
    for (const r of l) {
      const s = Object.keys(r);
      salon.speicher.sql.exec(`INSERT INTO ${t} (${s.join()}) VALUES (${s.map(() => '?')})`, ...Object.values(r));
    }
  };
  salon.ctx.storage.transactionSync(() => {
    for (const [name, { sicherung, person }] of Object.entries(TABELLEN)) {
      if (!sicherung || name === 'werte') continue;
      const l = x[name] || []; // eine ältere Sicherung kennt neuere Tabellen noch nicht
      // Die Frist einer Anfrage beginnt neu, sonst liefen alle auf einmal ab
      if (person) for (const r of l) person.lege(salon.speicher, r.st === 'req' ? { ...r, until: null } : r);
      else lege(name, name === 'ausgang' ? l.filter(r => r.art === 'refund') : l);
    }
    salon.speicher.set('beiseite', x.saetze);
    for (const [k, v] of Object.entries(x.sprachen)) if (k.startsWith('sprache:')) salon.speicher.set(k, v);
    for (const [k, v] of Object.entries(f.bilder || {}))
      if (/^(logo|titel|portrait|bild:[a-z][a-z0-9_-]{0,30})$/.test(k))
        salon.speicher.set(
          k,
          !k.startsWith('bild:') ? bildOk(v) : { gross: bildOk(v?.gross), klein: bildOk(v?.klein) },
        );
    if (x.abo) salon.speicher.setAbo(x.abo);
    salon.speicher.set('kennung', salon.speicher.tresor.zu('kennung', x.kennung));
    salon.speicher.texteNeu();
    // Online-Buchung bleibt aus: Was nach der Sicherung gebucht wurde, fehlt hier, und seine Zeit sähe frei aus. Die Adresse der App trägt sich beim nächsten Öffnen neu ein.
    salon.speicher.setCfg({ ...x.cfg, web: false, base: '' });
    salon.speicher.del('tag');
    // Was damals noch nicht verschickt war, geht nicht von selbst raus. Vielleicht kam es noch an. Der Betrieb entscheidet.
    for (const r of x.ausgang) {
      const { kind } = JSON.parse(r.data);
      if (r.art !== 'refund' && r.art !== 'wieder' && kind !== 'bestaetigen')
        gescheitert(
          salon,
          r.termin,
          kind,
          'War beim Sichern noch nicht verschickt. Bitte prüf, ob der Kunde Bescheid weiß.',
        );
    }
  });
  salon.back = null;
  salon.fristen = false;
  salon.begin();
  await salon.changed();
  await salon.ctx.storage.setAlarm(Date.now() + 500); // die tägliche Pflege nachholen, damit abgelaufene Daten gleich wieder verschwinden
  return {
    ok: true,
    am: x.am,
    termine: x.termine.filter(b => b.src !== 'priv' && T.active(b) && T.toMs(b.d, b.s) > Date.now()).length,
  };
}

export function bildOk(b) {
  const { typ, b64 } = bildAus(`data:${b?.typ};base64,${b?.b64}`, 400000);
  return { typ, b64 };
}
