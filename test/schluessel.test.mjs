// Prüft die Verschlüsselung der Kundendaten mit einer echten lokalen Cloudflare-Umgebung: was in der Datenbank steht, die Umstellung
// eines alten Bestands, das Anhalten ohne passenden Schlüssel und den Weg weiter, wenn der alte verloren ist. Es geht nichts nach draußen.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import a from 'node:assert/strict';
import { tresor } from '../src/tresor.js';
import '../gemeinsam/logic.js';
const T = globalThis.Termin,
  PORT = 8795,
  U = `http://127.0.0.1:${PORT}`,
  daten = mkdtempSync(join(tmpdir(), 'schluessel-')),
  neuerSchluessel = () => randomBytes(32).toString('base64url'),
  warte = ms => new Promise(r => setTimeout(r, ms));

// Der Tresor allein
{
  const k = neuerSchluessel(),
    t = tresor(k),
    x = { name: 'Jörg Ünal', n: 1, l: [1, null] },
    z = t.zu('termine:b1', x);
  a(!z.includes('Jörg'));
  a.deepEqual(t.auf('termine:b1', z), x);
  a.notEqual(t.zu('termine:b1', x), z, 'gleicher Inhalt sieht jedes Mal anders aus');
  a.throws(() => t.auf('termine:b2', z), 'an anderer Stelle nicht zu öffnen');
  a.throws(() => tresor(neuerSchluessel()).auf('termine:b1', z));
  a.throws(() => t.auf('termine:b1', z.slice(0, -8) + 'AAAAAAAA'));
  a.equal(t.kennung('email', 'a'), tresor(k).kennung('email', 'a'));
  a.notEqual(t.kennung('email', 'a'), t.kennung('token', 'a'));
}

let proc,
  cookie = '';
async function hoch(schluessel) {
  proc = spawn(
    'npx',
    [
      'wrangler',
      'dev',
      '--port',
      PORT,
      '--ip',
      '127.0.0.1',
      '--inspector-port',
      PORT + 100,
      '--persist-to',
      daten,
      '--var',
      'LOKAL:1',
      '--var',
      'NAME:test-app',
      '--var',
      'TEST_DIENSTE:http://127.0.0.1:9',
      '--var',
      'APP_SECRET:nur-fuer-tests-0123456789-0123456789',
      '--var',
      'SETUP_CODE:ersterCode-0123456789',
      ...(schluessel ? ['--var', 'KUNDEN_SCHLUESSEL:' + schluessel] : []),
      '--show-interactive-dev-session=false',
    ],
    {
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', CI: '1' },
    },
  );
  let log = '';
  for (const s of [proc.stdout, proc.stderr])
    s.on('data', x => {
      log += x;
      if (process.env.LAUT) process.stdout.write(x);
    });
  for (let i = 0; i < 240; i++) {
    try {
      if ((await fetch(U + '/api/version')).ok) return;
    } catch {}
    await warte(250);
  }
  throw new Error('Server startet nicht:\n' + log);
}
// npx endet vor dem eigentlichen Server. Erst wenn der Port frei ist, gehört die Datenbank dem Test.
const runter = async () => {
  await beende();
  for (let i = 0; i < 40; i++) {
    try {
      await fetch(U + '/api/version');
      await warte(100);
    } catch {
      return;
    }
  }
};
const beende = () =>
  new Promise(r => {
    const p = proc;
    if (p.exitCode !== null || p.signalCode) return r();
    const t = setTimeout(() => {
      try {
        process.kill(-p.pid, 'SIGKILL');
      } catch {}
    }, 4000);
    p.on('exit', () => {
      clearTimeout(t);
      r();
    });
    process.kill(-p.pid, 'SIGTERM');
  });
const req = async (path, body, admin) => {
  const r = await fetch(U + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(body ? { 'Content-Type': 'application/json', Origin: U } : {}),
        ...(admin ? { Cookie: cookie } : {}),
      },
      body: body && JSON.stringify(body),
    }),
    t = await r.text();
  let j;
  try {
    j = JSON.parse(t);
  } catch {
    j = t;
  }
  return { s: r.status, j, h: r.headers };
};
const gut = async p => {
    const r = await p;
    a.equal(r.s, 200, JSON.stringify(r.j));
    return r.j;
  },
  op = (o, x = {}) => req('/api/admin/op', { op: o, ...x }, true),
  verwaltung = () => gut(req('/api/admin', null, true)),
  stand = async () => {
    const { rows, cfg, abo } = await verwaltung();
    return { rows, cfg, abo };
  },
  lage = async () => (await req('/api/version')).j.kundendaten;
const dateien = () =>
  readdirSync(daten, { recursive: true, withFileTypes: true })
    .filter(x => x.isFile())
    .map(x => join(x.parentPath, x.name));
const mitDb = f => {
  for (const n of dateien().filter(x => x.endsWith('.sqlite'))) {
    const db = new DatabaseSync(n, { timeout: 5000 });
    try {
      if (db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'termine'").get()) return f(db);
    } finally {
      db.close();
    }
  }
  throw new Error('Datenbank nicht gefunden');
};
const alles = () =>
  mitDb(db =>
    JSON.stringify(
      ['termine', 'wieder', 'gewohnt', 'stamm', 'ausgang', 'beiseite']
        .map(t => db.prepare(`SELECT * FROM ${t}`).all())
        .concat(db.prepare("SELECT * FROM werte WHERE k IN ('cfg', 'abo', 'schluesselProbe', 'beiseite')").all()),
    ),
  );

try {
  const A = neuerSchluessel(),
    B = neuerSchluessel(),
    G = 'Geheimname',
    mail = 'geheimpost@test.at';
  await hoch(A);
  a.equal(await lage(), 'ok');
  a.equal((await req('/api/schluessel')).s, 404);
  {
    const r = await req('/api/start', { code: 'ersterCode-0123456789', password: 'geheim-geheim' });
    a.equal(r.s, 200);
    cookie = r.h.get('set-cookie').split(';')[0];
  }
  await gut(op('branche', { branche: 'friseur' }));
  await gut(
    op('cfg', {
      set: {
        salon: { name: 'Salon Test', phone: '05572 1' },
        web: true,
        setup: 9,
        concierge: { an: true, phone: '0664 7776665' },
      },
    }),
  );
  T.configure((await verwaltung()).cfg);
  const d = [8, 9, 10, 11, 12, 13, 14].map(i => T.add(T.wien(Date.now()).d, i)).find(x => T.hours(x) && T.wd(x) < 6),
    zeit = T.OPEN[T.wd(d)][0],
    kunde = (s, x) => ({
      d,
      s,
      svc: 'bart',
      name: G + ' Zwei',
      phone: '0676 4443332',
      email: mail,
      via: 'wa',
      lang: 'de',
      ...x,
    });
  await gut(op('add', { d, s: zeit, svc: 'bart', name: G + ' Eins', phone: '0676 4443330', notiz: G + 'notiz' }));
  await gut(op('block', { from: d, to: d, s: zeit + 180, e: zeit + 200, titel: G + ' Privat' }));
  const { token } = await gut(req('/api/book', kunde(zeit + 60)));
  await gut(op('sperren', { phone: '0676 4443331', name: G + ' Drei', grund: G + 'grund' }));
  await gut(op('away', { from: T.add(d, 60), to: T.add(d, 60), note: 'Urlaub' }));
  const vorher = await stand(),
    eins = vorher.rows.find(b => b.name === G + ' Eins'),
    offen = new RegExp([G, mail, '444333', '7776665', token, vorher.abo.match(/kalender\/(.+)\.ics/)[1]].join('|'));
  await runter();
  a(!offen.test(alles()), 'nichts davon ist lesbar');
  for (const f of dateien()) a(!readFileSync(f).includes(G), f + ' enthält einen Namen');

  // Zurück auf den Stand von 2.15: alles lesbar, dazu eine vorgemerkte Erinnerung
  mitDb(db => {
    const t = tresor(A);
    for (const r of db.prepare('SELECT * FROM termine').all()) {
      const { z, ...rest } = JSON.parse(r.data),
        { token = null, ...x } = { ...t.auf('termine:' + r.id, z), ...rest };
      db.prepare('UPDATE termine SET token = ?, data = ? WHERE id = ?').run(token, JSON.stringify(x), r.id);
    }
    db.prepare('INSERT INTO wieder VALUES (?, ?, ?)').run(
      'w1',
      mail,
      JSON.stringify({ seit: 1, wer: 'x', svc: 'bart', lang: 'de', d, s: zeit, termin: 'weg' }),
    );
    const lies = k => JSON.parse(db.prepare('SELECT v FROM werte WHERE k = ?').get(k).v),
      setze = db.prepare('UPDATE werte SET v = ? WHERE k = ?'),
      c = lies('cfg');
    for (const k of ['sperrliste', 'concierge']) c[k] = t.auf('cfg:' + k, c[k]);
    setze.run(JSON.stringify(c), 'cfg');
    setze.run(JSON.stringify(t.auf('abo', lies('abo'))), 'abo');
    db.exec("DELETE FROM werte WHERE k = 'schluesselProbe'");
  });
  const alt = alles();
  a.match(alt, offen);

  // Angehalten: Kunden erfahren nur die Telefonnummer, der Betrieb nach dem Anmelden den Grund. Sonst geht nichts.
  const zu = async (grund, bleibt) => {
    a.equal(await lage(), grund);
    a.equal((await req('/api/version')).j.speicher, false);
    const r = await req('/api/admin', null, true);
    a.deepEqual([r.s, r.j.error, r.j.grund, r.j.worker], [503, 'schluessel', grund, 'test-app']);
    a.equal((await req('/api/admin')).s, 401);
    const k = await req('/api/state');
    a.deepEqual([k.s, k.j], [503, { error: 'schluessel', name: 'Salon Test', phone: '05572 1' }]);
    a.deepEqual(
      (
        await Promise.all([
          req('/api/book', kunde(zeit + 120)),
          op('seen', { id: eins.id }),
          req('/api/t/' + token),
          req(new URL(vorher.abo).pathname),
          req('/api/stripe', {}),
          req('/api/aus/' + 'a'.repeat(32), {}),
        ])
      ).map(r => r.s),
      Array(6).fill(503),
    );
    a.equal((await req('/api/login', { password: 'geheim-geheim' })).s, 200);
    if (grund !== 'falsch')
      a.equal((await req('/api/admin/schluessel', { alt: 'loeschen', wort: 'LÖSCHEN', schluessel: '' }, true)).s, 409);
    await runter();
    a.equal(alles(), bleibt, 'angehalten wird nichts verändert');
  };
  await hoch('');
  await zu('neu', alt);

  // Umstellung: alles noch da, nichts mehr lesbar
  await hoch(A);
  a.equal(await lage(), 'ok');
  a.deepEqual(await stand(), vorher, 'nach der Umstellung ist alles da');
  a.equal((await req('/api/t/' + token)).s, 200, 'verschickte Links gelten weiter');
  a.match((await req(new URL(vorher.abo).pathname)).j, /Geheimname Eins/);
  a.deepEqual(
    (await gut(op('kundeSuche', { email: mail }))).erinnerungen.map(w => [w.id, w.email, w.d]),
    [['w1', mail, d]],
  );
  await runter();
  const ueblich = {
    wer: 'y',
    aus: 'z',
    svc: 'bart',
    zeiten: [
      [1, 1080],
      [2, 720],
    ],
  };
  mitDb(db =>
    db
      .prepare('INSERT INTO gewohnt VALUES (?, ?, ?)')
      .run('g1', T.add(d, 90), JSON.stringify(tresor(A).zu('gewohnt:g1', ueblich))),
  );
  const gemerkt = {
    name: 'Gemerkte Gitti',
    phone: '0664 7000009',
    lang: 'de',
    seit: d,
    war: null,
    zeiten: [[1, 1080]],
  };
  mitDb(db =>
    db.prepare('INSERT INTO stamm VALUES (?, ?)').run('k1', JSON.stringify(tresor(A).zu('stamm:k1', gemerkt))),
  );
  const neu = alles();
  a(!offen.test(neu), 'nach der Umstellung ist nichts mehr lesbar');
  await hoch('kurz');
  await zu('ungueltig', neu);
  await hoch('');
  await zu('fehlt', neu);
  await hoch(B);
  await zu('falsch', neu);

  // Alter Schlüssel verloren: beiseitelegen und mit B weiterarbeiten
  await hoch(B);
  const weiter = x => req('/api/admin/schluessel', { alt: 'beiseite', wort: 'weiter', schluessel: B, ...x }, true);
  a.equal(
    (await req('/api/admin/schluessel', { alt: 'beiseite', wort: 'weiter', schluessel: B })).s,
    401,
    'nur angemeldet',
  );
  a.deepEqual(
    (
      await Promise.all([
        weiter({ wort: 'ja' }),
        weiter({ schluessel: A }),
        weiter({ alt: 'egal' }),
        weiter({ alt: 'loeschen' }),
      ])
    ).map(r => r.s),
    [400, 400, 400, 400],
  );
  a.equal(await lage(), 'falsch');
  await gut(weiter({}));
  a.equal(await lage(), 'ok');
  let v = await verwaltung();
  a.equal(v.beiseite.length, 1);
  a.deepEqual(
    [v.cfg.sperrliste, v.cfg.concierge.an, v.cfg.salon.name, v.cfg.away.length],
    [[], false, 'Salon Test', 1],
  );
  a.notEqual(v.abo, vorher.abo);
  a.deepEqual(
    v.rows.map(b => [b.d, b.s, b.dur, b.src]),
    vorher.rows.map(b => [b.d, b.s, b.dur, 'priv']),
    'die Zeiten bleiben belegt',
  );
  a(!offen.test(JSON.stringify(v)));
  a.equal((await req('/api/book', kunde(zeit))).s, 409);
  a.equal((await req('/api/t/' + token)).s, 404);
  // Weiterarbeiten. Ein Platzhalter wird gelöscht und die Zeit neu vergeben, damit sich später etwas überschneidet.
  await gut(op('blockWeg', { id: v.rows[0].id }));
  await gut(op('add', { d, s: zeit, svc: 'bart', name: 'Neuer Kunde', phone: '0676 1112223' }));
  await gut(op('sperren', { phone: '0676 9998887', name: 'Neu Gesperrt' }));
  a.equal((await op('alteDaten', { schluessel: neuerSchluessel() })).s, 400);
  a.equal((await op('alteDaten', { schluessel: 'x' })).s, 400);
  await runter();
  a(!offen.test(alles()));
  await hoch(B);
  a.equal(await lage(), 'ok');
  // Alter Schlüssel wieder da: beide Bestände zusammen, alles mit B verschlüsselt
  const z = await gut(op('alteDaten', { schluessel: A }));
  a.deepEqual([z.anzahl, z.doppelt], [vorher.rows.length, [{ d, s: zeit, name: G + ' Eins' }]]);
  v = await verwaltung();
  a.deepEqual(v.beiseite, []);
  for (const b of vorher.rows)
    a.deepEqual(
      v.rows.find(x => x.id === b.id),
      b,
    );
  a(v.rows.some(b => b.name === 'Neuer Kunde'));
  a(!v.rows.some(b => b.statt && b.st === 'ok'));
  a.deepEqual(
    v.cfg.sperrliste.map(x => x.phone),
    ['+436769998887', '+436764443331'],
  );
  a.equal(v.cfg.concierge.phone, '0664 7776665');
  a.equal((await req('/api/t/' + token)).s, 200, 'alte Links gelten wieder');
  a.equal((await gut(op('kundeSuche', { email: mail }))).erinnerungen.length, 1);
  await runter();
  a(!offen.test(alles()));
  a(!alles().includes(A));
  mitDb(db =>
    a.deepEqual(
      db
        .prepare('SELECT * FROM gewohnt')
        .all()
        .map(r => [r.id, r.bis, tresor(B).auf('gewohnt:g1', JSON.parse(r.data))]),
      [['g1', T.add(d, 90), ueblich]],
      'übliche Zeiten sind wieder da',
    ),
  );
  mitDb(db =>
    a.deepEqual(
      db
        .prepare('SELECT * FROM stamm')
        .all()
        .map(r => tresor(B).auf('stamm:k1', JSON.parse(r.data))),
      [gemerkt],
      'gemerkte Kunden sind wieder da',
    ),
  );
  // Wer noch nach der alten Regel zugestimmt hat, bekommt erst nach einem neuen Ja einen eigenen Rhythmus
  {
    await hoch(B);
    const takt = { op: 'stammTakt', stamm: 'k1', svc: 'herren', takt: { n: 5, e: 'w' } },
      k1 = async () => (await verwaltung()).stamm.find(k => k.id === 'k1');
    a.equal((await op('stammTakt', takt)).s, 400);
    a.equal((await k1()).je, undefined);
    await gut(op('merkenNeu', { stamm: 'k1' }));
    a.deepEqual([(await k1()).v, (await k1()).zeiten], [2, gemerkt.zeiten]);
    await gut(op('stammTakt', takt));
    a.deepEqual((await k1()).je, { herren: { takt: takt.takt } });
    await runter();
  }
  await hoch(A);
  a.equal(await lage(), 'falsch', 'jetzt gilt nur noch B');

  // Endgültig löschen, und Fristen für Beiseitegelegtes
  await gut(weiter({ schluessel: A }));
  {
    const x = (await verwaltung()).beiseite;
    a.equal(x.length, 1);
    a.equal((await op('alteDatenWeg', { satz: x[0].satz, wort: 'x' })).s, 400);
    await gut(op('testTag', { d: T.add(d, 31) }));
  }
  await runter();
  mitDb(db =>
    a.deepEqual(
      db
        .prepare('SELECT DISTINCT art FROM beiseite ORDER BY art')
        .all()
        .map(x => x.art),
      ['cfg', 'gewohnt', 'stamm', 'wieder'],
      'Termine nach 30 Tagen weg',
    ),
  );
  await hoch(A);
  await gut(op('testTag', { d: T.add(d, 200) }));
  a.deepEqual((await verwaltung()).beiseite, []);
  await gut(op('add', { d, s: zeit + 300, svc: 'bart', name: 'Wird gelöscht' }));
  await runter();
  await hoch(B);
  await gut(weiter({ alt: 'loeschen', wort: 'LÖSCHEN' }));
  v = await verwaltung();
  a.deepEqual([v.beiseite, v.rows.map(b => [b.s, b.src])], [[], [[zeit + 300, 'priv']]]);
  await runter();
  mitDb(db => a.equal(db.prepare('SELECT COUNT(*) n FROM beiseite').get().n, 0));
  console.log('Schlüsseltests ok');
} finally {
  await runter().catch(() => {});
  rmSync(daten, { recursive: true, force: true });
}
