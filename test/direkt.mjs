// Der echte Server aus src/salon.js direkt in Node, ohne wrangler: startet in Millisekunden und öffnet jede Datenbank, die man ihm gibt.
// Für alles, was an der Umgebung von Cloudflare hängt (Wecker, Live-Verbindung, Worker), sind die Tests mit umgebung.mjs da.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { build } from 'esbuild';

const QUELLE = fileURLToPath(new URL('../src/salon.js', import.meta.url)),
  U = 'https://termine.example';
globalThis.WebSocketRequestResponsePair ??= class {};
crypto.subtle.timingSafeEqual ??= (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

export async function ladeSalon() {
  const ordner = mkdtempSync(join(tmpdir(), 'salon-')),
    ziel = join(ordner, 'salon.mjs');
  try {
    await build({
      entryPoints: [QUELLE],
      outfile: ziel,
      bundle: true,
      format: 'esm',
      platform: 'node',
      loader: { '.md': 'text' },
      logLevel: 'error',
      plugins: [
        {
          name: 'cloudflare',
          setup(b) {
            b.onResolve({ filter: /^cloudflare:workers$/ }, () => ({ path: 'cloudflare', namespace: 'nachgestellt' }));
            b.onLoad({ filter: /.*/, namespace: 'nachgestellt' }, () => ({
              contents: 'export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }',
            }));
          },
        },
      ],
    });
    return (await import(pathToFileURL(ziel).href)).Salon;
  } finally {
    rmSync(ordner, { recursive: true, force: true });
  }
}

const speicher = db => ({
  sql: {
    exec(q, ...a) {
      if (!a.length && q.includes(';')) {
        db.exec(q);
        return { toArray: () => [], rowsWritten: 0 };
      }
      const s = db.prepare(q);
      if (!s.columns().length) return { toArray: () => [], rowsWritten: Number(s.run(...a).changes) };
      const l = s.all(...a).map(r => ({ ...r }));
      return { toArray: () => l, one: () => l[0], rowsWritten: 0 };
    },
  },
  getAlarm: async () => null,
  setAlarm: async () => {},
  transactionSync(f) {
    db.exec('BEGIN');
    try {
      const r = f();
      db.exec('COMMIT');
      return r;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  },
});

// Öffnet eine Datenbank. Zweimal mit derselben db aufgerufen ist es wie ein Neustart.
export function oeffne(Salon, { db = new DatabaseSync(':memory:'), schluessel, appSecret, code = '' }) {
  const arbeit = [],
    salon = new Salon(
      { storage: speicher(db), setWebSocketAutoResponse() {}, getWebSockets: () => [], waitUntil: p => arbeit.push(p) },
      { LOKAL: '1', NAME: 'test-app', APP_SECRET: appSecret, KUNDEN_SCHLUESSEL: schluessel, SETUP_CODE: code },
    );
  let cookie = '';
  const req = async (pfad, body, kopf = {}) => {
    const r = await salon.fetch(
      new Request(U + pfad, {
        method: body ? 'POST' : 'GET',
        headers: { Origin: U, Cookie: cookie, ...kopf },
        body: body && JSON.stringify(body),
      }),
    );
    await Promise.all(arbeit.splice(0));
    cookie = r.headers.get('set-cookie')?.split(';')[0] || cookie;
    const t = await r.text();
    let j;
    try {
      j = JSON.parse(t);
    } catch {
      j = t;
    }
    return { s: r.status, j, h: r.headers };
  };
  return { salon, db, req, op: (op, x = {}) => req('/api/admin/op', { op, ...x }) };
}
