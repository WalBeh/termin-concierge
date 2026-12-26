// Eine leere, isolierte Installation nur auf diesem Rechner: eigener Speicher, zufällige Schlüssel, kein Dienst erreichbar. Schlüssel werden nie ausgegeben.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import a from 'node:assert/strict';
import '../gemeinsam/logic.js';
export const T = globalThis.Termin,
  zufall = () => randomBytes(32).toString('base64url'),
  warte = ms => new Promise(r => setTimeout(r, ms));

const vergeben = new Set();
export const freierPort = () =>
  new Promise((ok, nein) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(e => {
        if (e) return nein(e);
        if (vergeben.has(port)) return freierPort().then(ok, nein);
        vergeben.add(port);
        ok(port);
      });
    }).on('error', nein);
  });
export const lausche = server =>
  new Promise((ok, nein) => {
    server.once('error', nein);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', nein);
      ok(server.address().port);
    });
  });

export async function installation(port, opt) {
  if (port && typeof port === 'object') {
    opt = port;
    port = 0;
  }
  const { schluessel = zufall(), appSecret = zufall(), dienste = 'http://127.0.0.1:9' } = opt || {};
  port = port || (await freierPort());
  const inspector = await freierPort(),
    daten = mkdtempSync(join(tmpdir(), 'termine-')),
    U = `http://127.0.0.1:${port}`,
    code = 'code-' + zufall();
  let cookie = '',
    nr = 0;
  const proc = spawn(
    'npx',
    [
      'wrangler',
      'dev',
      '--port',
      port,
      '--ip',
      '127.0.0.1',
      '--inspector-port',
      inspector,
      '--persist-to',
      daten,
      '--var',
      'LOKAL:1',
      '--var',
      'NAME:test-app',
      '--var',
      'TEST_DIENSTE:' + dienste,
      '--var',
      'APP_SECRET:' + appSecret,
      '--var',
      'SETUP_CODE:' + code,
      '--var',
      'KUNDEN_SCHLUESSEL:' + schluessel,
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
  const signal = s => {
    try {
      process.kill(-proc.pid, s);
    } catch {}
  };
  const beende = () =>
    new Promise(r => {
      if (proc.exitCode !== null || proc.signalCode) return r();
      const t = setTimeout(() => signal('SIGKILL'), 4000);
      proc.on('exit', () => {
        clearTimeout(t);
        r();
      });
      signal('SIGTERM');
    });
  const req = async (path, body, admin) => {
    const r = await fetch(U + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          ...(body ? { 'Content-Type': 'application/json', Origin: U } : {}),
          ...(admin ? { Cookie: cookie } : {}),
          'CF-Connecting-IP': `10.70.${++nr >> 8}.${nr & 255}`,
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
      a.equal(r.s, 200, JSON.stringify(r.j).slice(0, 400));
      return r.j;
    },
    op = (o, x = {}) => req('/api/admin/op', { op: o, ...x }, true),
    verwaltung = () => gut(req('/api/admin', null, true));
  const app = {
    U,
    req,
    gut,
    op,
    verwaltung,
    schluessel,
    appSecret,
    log: () => log,
    zeile: async token => (await verwaltung()).rows.find(b => b.token === token),
    // Erst nach dem Beenden aufrufen, dann gehört die Datenbank dem Test
    db: f => {
      for (const x of readdirSync(daten, { recursive: true, withFileTypes: true }))
        if (x.name.endsWith('.sqlite')) {
          const db = new DatabaseSync(join(x.parentPath, x.name), { timeout: 8000 });
          /* der beendete Server gibt die Datei manchmal erst kurz danach frei */ try {
            if (db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'termine'").get()) return f(db);
          } finally {
            db.close();
          }
        }
      throw new Error('Datenbank nicht gefunden');
    },
    runter: async () => {
      await beende();
      for (let i = 0; i < 40; i++) {
        try {
          await fetch(U + '/api/version');
          await warte(100);
        } catch {
          return;
        }
      }
    },
    weg: async () => {
      await app.runter();
      rmSync(daten, { recursive: true, force: true });
    },
  };
  let da = false;
  for (let i = 0; i < 240 && !da; i++) {
    try {
      da = (await fetch(U + '/api/version')).ok;
    } catch {}
    if (!da) await warte(250);
  }
  if (!da) {
    await app.weg();
    throw new Error('Server startet nicht:\n' + log);
  }
  const r = await req('/api/start', { code, password: 'geheim-geheim' });
  a.equal(r.s, 200);
  cookie = r.h.get('set-cookie').split(';')[0];
  return app;
}
