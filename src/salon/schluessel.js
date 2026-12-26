// Der Schlüssel für die Kundendaten: prüfen, anhalten, wenn er fehlt oder nicht passt, und danach wieder weiterkommen.
import { IM_KALENDER } from '../../gemeinsam/zustand.js';
import * as K from '../krypto.js';
import { gueltig, istZu, tresor } from '../tresor.js';
import { T } from './gemeinsam.js';
import { json, MIN, must, rumpf, str } from './hilfen.js';
import { PERSONEN } from './tabellen.js';
import { CFG_ZU, HALT } from './vorgaben.js';
import { anmelden, ersterStart, sitzungVon } from './zugang.js';

// Läuft bei jedem Start vor allem anderen. Gibt null zurück, wenn der Schlüssel passt, sonst den Grund, warum die App anhält:
// neu (noch nie einer angelegt), fehlt, ungueltig (kein vollständiger Schlüssel), falsch oder umstellung. Dann wird nichts gelesen, gespeichert, gelöscht oder verschickt.
export function aufschliessen(salon) {
  const k = salon.env.KUNDEN_SCHLUESSEL,
    probe = salon.speicher.get('schluesselProbe');
  let grund = null;
  if (!k) grund = probe ? 'fehlt' : 'neu';
  else if (!gueltig(k)) grund = 'ungueltig';
  else {
    salon.speicher.tresor = tresor(k);
    if (probe) {
      try {
        if (salon.speicher.tresor.auf('probe', probe) !== 'passt') grund = 'falsch';
      } catch {
        grund = 'falsch';
      }
    } else
      try {
        salon.ctx.storage.transactionSync(() => umstellen(salon));
      } catch (e) {
        /* ohne Meldungstext, darin könnten Kundendaten stehen */ console.error(
          'Umstellung auf verschlüsselte Kundendaten abgebrochen, alles ist wie vorher. ' + (e?.name || ''),
        );
        grund = 'umstellung';
      }
  }
  if (grund && grund !== 'umstellung')
    console.error(
      `Die App ist angehalten. KUNDEN_SCHLUESSEL ${['neu', 'fehlt'].includes(grund) ? 'fehlt' : 'passt nicht zu den gespeicherten Kundendaten'}. Es ist nichts verändert.`,
    );
  return grund;
}

// Einmalig: bisher lesbare Kundendaten verschlüsseln. Jede Zeile wird danach zurückgelesen und verglichen. Stimmt eine nicht, bleibt alles beim Alten.
export function umstellen(salon) {
  const gleich = (a, b) => {
    const k = x =>
      JSON.stringify(x, (_, v) =>
        v && typeof v === 'object' && !Array.isArray(v)
          ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
          : v,
      );
    if (k(a) !== k(b)) throw new Error('Ein Eintrag war nach dem Verschlüsseln nicht gleich.');
  };
  for (const r of salon.speicher.sql.exec('SELECT * FROM termine').toArray()) {
    const b = salon.speicher.row(r);
    salon.speicher.save(b);
    gleich(salon.speicher.byId(b.id), b);
  }
  for (const r of salon.speicher.sql.exec('SELECT * FROM wieder').toArray()) {
    const w = salon.speicher.wiederZeile(r);
    salon.speicher.merke(w);
    gleich(
      salon.speicher.vorgemerkt().find(x => x.id === w.id),
      w,
    );
  }
  const c = salon.speicher.get('cfg');
  if (c) {
    salon.speicher.legeCfg(c);
    gleich(salon.speicher.leseCfg(), c);
  }
  const abo = salon.speicher.get('abo');
  if (abo) {
    salon.speicher.setAbo(abo);
    gleich(salon.speicher.aboSchluessel(), abo);
  }
  salon.speicher.set('schluesselProbe', salon.speicher.tresor.zu('probe', 'passt'));
}

// Solange die App angehalten ist: Der Betrieb kann sich anmelden, erfährt den Grund und kann sich selbst helfen. Kunden erfahren nur, wie sie ihn erreichen.
export async function angehalten(salon, req, p, post) {
  if (p === '/api/login' && post) return await anmelden(salon, await rumpf(req, 20000), req);
  if (p === '/api/start' && post) return await ersterStart(salon, await rumpf(req, 20000), req);
  if (!p.startsWith('/api/admin')) {
    const s = salon.speicher.get('cfg')?.salon || {};
    return json({ error: 'schluessel', name: s.name || '', phone: s.phone || '' }, 503);
  }
  if (!(await sitzungVon(salon, req))) return json({ error: 'login', fresh: !salon.speicher.get('passwort') }, 401);
  if (p === '/api/admin/schluessel' && post) return await weiter(salon, await rumpf(req, 20000));
  return json({ error: 'schluessel', grund: salon.halt, text: HALT[salon.halt], worker: salon.env.NAME || '' }, 503);
}

// Der alte Schlüssel ist verloren, bei Cloudflare liegt ein neuer. Was der alte verschlüsselt hat, wird beiseitegelegt oder gelöscht, danach geht es weiter.
// Wer das auslöst, tippt ein Wort und den neuen Schlüssel. Damit ist sicher, dass er ihn hat.
export async function weiter(salon, x) {
  must(salon.speicher.limit('schluessel', 30, 15 * MIN), 'Zu viele Versuche. Bitte warte eine Viertelstunde.', 429);
  const weg = x.alt === 'loeschen',
    passt = await K.same(str(x.schluessel, 80), salon.env.KUNDEN_SCHLUESSEL || '');
  must(
    salon.halt === 'falsch',
    'Das geht nur, wenn bei Cloudflare ein vollständiger neuer Schlüssel eingetragen ist.',
    409,
  );
  must(['beiseite', 'loeschen'].includes(x.alt), 'Bitte wähl, was mit den alten Daten passieren soll.');
  must(str(x.wort, 20).toUpperCase() === (weg ? 'LÖSCHEN' : 'WEITER'), 'Bitte tipp das Wort genau so ein.', 400, {
    field: 'wort',
  });
  must(passt, 'Das ist nicht der Schlüssel, der bei Cloudflare eingetragen ist.', 400, { field: 'schluessel' });
  salon.ctx.storage.transactionSync(() => {
    const satz = 'a' + K.random(6),
      jetzt = Date.now(),
      heute = salon.speicher.now().d,
      probe = salon.speicher.get('schluesselProbe'),
      belegt = [];
    let termine = 0;
    const lege = (art, id, d, st, pay, data) => {
      if (!weg)
        salon.speicher.sql.exec(
          'INSERT INTO beiseite (satz, art, id, d, st, pay, data) VALUES (?, ?, ?, ?, ?, ?, ?)',
          satz,
          art,
          id,
          d,
          st,
          pay ?? null,
          data,
        );
    };
    for (const r of salon.speicher.sql.exec("SELECT * FROM termine WHERE st <> 'hold'").toArray()) {
      const { pay, dur, plan } = JSON.parse(r.data);
      lege('termin', r.id, r.d, r.st, pay, JSON.stringify(r));
      termine++;
      if (IM_KALENDER.includes(r.st) && T.toMs(r.d, r.s) + (dur || 60) * MIN > jetzt)
        belegt.push({
          id: 'b' + K.random(9),
          d: r.d,
          s: r.s,
          dur: dur || 60,
          plan,
          name: 'Alter Termin, Name nicht lesbar',
          svc: null,
          sname: 'Privat',
          phone: '',
          src: 'priv',
          st: 'ok',
          created: jetzt,
          msg: {},
          statt: r.id,
        });
    }
    for (const { name, art } of PERSONEN)
      if (name !== 'termine')
        for (const r of salon.speicher.sql.exec(`SELECT * FROM ${name}`).toArray())
          lege(art, r.id, heute, '', null, JSON.stringify(r));
    const c = salon.speicher.get('cfg', {});
    for (const k of CFG_ZU)
      if (istZu(c[k])) {
        lege('cfg', k, heute, '', null, JSON.stringify(c[k]));
        delete c[k];
      }
    const ks = salon.speicher.get('kennung');
    if (ks) {
      lege('kennung', 'kennung', heute, '', null, JSON.stringify(ks));
      salon.speicher.del('kennung');
    }
    salon.speicher.set('cfg', c);
    salon.speicher.del('abo'); // der Abo-Link war mit dem alten Schlüssel verschlüsselt und wird neu erzeugt
    for (const { name } of PERSONEN) salon.speicher.sql.exec(`DELETE FROM ${name}`);
    salon.speicher.sql.exec("DELETE FROM ausgang WHERE art <> 'refund'");
    // Die Kunden kommen trotzdem. Deshalb bleiben ihre Zeiten belegt, auch wenn niemand mehr lesen kann, wer es ist.
    for (const b of belegt) salon.speicher.save(b);
    if (!weg)
      salon.speicher.set('beiseite', [...salon.speicher.get('beiseite', []), { satz, am: jetzt, probe, termine }]);
    salon.speicher.set('schluesselProbe', salon.speicher.tresor.zu('probe', 'passt'));
  });
  salon.halt = null;
  salon.back = null;
  salon.begin();
  await salon.changed();
  return json({ ok: true });
}

// Der alte Schlüssel ist wieder da: beiseitegelegte Daten lesen und mit dem heutigen Schlüssel neu verschlüsseln. Den alten braucht danach niemand mehr.
export function zurueckholen(salon, schluessel) {
  const l = salon.speicher.get('beiseite', []);
  let alt = null,
    satz = null;
  if (gueltig(schluessel)) {
    alt = tresor(schluessel);
    satz = l.find(x => {
      try {
        return alt.auf('probe', x.probe) === 'passt';
      } catch {
        return false;
      }
    });
  }
  must(satz, 'Dieser Schlüssel passt nicht zu den alten Daten. Bitte prüf, ob er vollständig ist.', 400, {
    field: 'schluessel',
  });
  return salon.ctx.storage.transactionSync(() => {
    const teile = art =>
        salon.speicher.sql
          .exec('SELECT id, data FROM beiseite WHERE satz = ? AND art = ?', satz.satz, art)
          .toArray()
          .map(r => [r.id, JSON.parse(r.data)]),
      neu = teile('termin').map(([, r]) => salon.speicher.row(r, alt)),
      ids = new Set(neu.map(b => b.id));
    for (const b of salon.speicher.rows("st = 'ok'"))
      if (b.src === 'priv' && ids.has(b.statt)) salon.speicher.drop(b.id); // die Platzhalter
    for (const { art, lies, dazu } of PERSONEN)
      for (const [, r] of teile(art)) dazu(salon.speicher, lies(salon.speicher, r, alt));
    for (const [, v] of teile('kennung'))
      salon.speicher.set('kennung', salon.speicher.tresor.zu('kennung', alt.auf('kennung', v)));
    salon.fristen = false;
    const c = salon.speicher.cfg(),
      cfg = Object.fromEntries(teile('cfg').map(([k, v]) => [k, alt.auf('cfg:' + k, v)])),
      da = new Set(c.sperrliste.map(x => x.phone));
    salon.speicher.setCfg({
      ...c,
      sperrliste: [...c.sperrliste, ...(cfg.sperrliste || []).filter(x => !da.has(x.phone))],
      concierge: cfg.concierge && !c.concierge.phone ? cfg.concierge : c.concierge,
    });
    beiseiteWeg(salon, satz.satz);
    // Inzwischen kann jemand dieselbe Zeit bekommen haben. Beide Termine bleiben stehen, der Betrieb entscheidet.
    const now = salon.speicher.now(),
      rows = salon.speicher.active(now),
      doppelt = neu
        .filter(
          b => T.active(b) && b.d >= now.d && T.busy(rows, b.d, b.id).some(([a, e]) => a < b.s + T.span(b) && e > b.s),
        )
        .map(b => ({ d: b.d, s: b.s, name: b.name }));
    return { anzahl: neu.length, doppelt };
  });
}

export function beiseiteWeg(salon, satz) {
  salon.speicher.sql.exec('DELETE FROM beiseite WHERE satz = ?', satz);
  salon.speicher.set(
    'beiseite',
    salon.speicher.get('beiseite', []).filter(x => x.satz !== satz),
  );
}
