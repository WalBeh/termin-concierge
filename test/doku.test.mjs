// Prüft, wie die Dokumentation unter /docs/ ausgeliefert wird, mit einer echten lokalen Cloudflare-Umgebung.
// Zweimal: wie nach einer normalen Installation und wie bei Beta oder Umzug, wo jede Seite durch src/worker.js läuft.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import a from 'node:assert/strict';
import { freierPort } from './umgebung.mjs';

const DOCS = 'public/docs';
a(existsSync(DOCS + '/index.html'), 'Die Dokumentation fehlt. Bitte „npm run doku“ ausführen.');
const alle = readdirSync(DOCS, { recursive: true, withFileTypes: true })
    .filter(x => x.isFile())
    .map(x => join(x.parentPath, x.name)),
  seiten = alle.filter(f => f.endsWith('.html'));

// Die Version steht nur in package.json. Changelog, Lockdatei und die gebaute Dokumentation müssen dazu passen.
const { version } = JSON.parse(readFileSync('package.json', 'utf8')),
  lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
a.deepEqual([lock.version, lock.packages[''].version], [version, version], 'package-lock.json hat eine andere Version');
a.equal(
  readFileSync('docs-site/src/content/docs/changelog.mdx', 'utf8').match(/^## (\S+)/m)[1],
  version,
  'Der oberste Eintrag in changelog.mdx ist nicht die Version aus package.json',
);
a(
  readFileSync(DOCS + '/index.html', 'utf8').includes('Stand Version ' + version),
  'Die Dokumentation ist nicht neu gebaut. Bitte „npm run doku“ ausführen.',
);

// Links zwischen den Seiten: Ziel und Abschnitt müssen da sein
const datei = pfad => (pfad.endsWith('/') ? pfad + 'index.html' : pfad),
  ids = f => new Set([...readFileSync(f, 'utf8').matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
for (const f of seiten)
  for (const [, ziel] of readFileSync(f, 'utf8').matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:|data:|mailto:)/.test(ziel)) continue;
    const [pfad, anker] = ziel.split('#'),
      z = pfad ? datei('public' + pfad) : f;
    if (['/', '/admin', '/impressum', '/datenschutz'].includes(pfad)) continue;
    a(existsSync(z), `${f}: ${ziel} gibt es nicht`);
    if (anker) a(ids(z).has(decodeURIComponent(anker)), `${f}: Abschnitt ${ziel} gibt es nicht`);
  }

// Auch die Links aus der Verwaltung in die Hilfe müssen einen Abschnitt treffen, und jede Seite kennt den Weg zurück
for (const f of readdirSync('oberflaeche/verwaltung'))
  for (const [, seite, anker] of readFileSync(join('oberflaeche/verwaltung', f), 'utf8').matchAll(
    /<Hilfe zu="([^"#]+)#([^"]+)"/g,
  )) {
    const z = `${DOCS}/${seite}/index.html`;
    a(existsSync(z) && ids(z).has(anker), `${f}: Hilfe zu ${seite}#${anker} gibt es nicht`);
  }
for (const f of seiten) a.match(readFileSync(f, 'utf8'), /<a href="\/admin"[^>]*id="zurueck"[^>]*hidden/, f);

// „Seite bearbeiten“ muss auf eine Quelldatei zeigen, die es gibt
const bearbeiten = seiten
  .filter(f => !f.endsWith('404.html'))
  .map(f => [f, readFileSync(f, 'utf8').match(/href="https:\/\/github\.com\/[^"]+\/edit\/main\/([^"]+)"/)?.[1]]);
for (const [f, quelle] of bearbeiten) a(quelle && existsSync(quelle), `${f}: „Seite bearbeiten“ zeigt auf ${quelle}`);

// Ohne fetch, denn das räumt „..“ schon vor dem Abschicken weg
const hole = (port, path) =>
  new Promise((ok, nein) =>
    get({ host: '127.0.0.1', port, path }, r => {
      let b = '';
      r.setEncoding('utf8')
        .on('data', x => (b += x))
        .on('end', () => ok({ s: r.statusCode, h: r.headers, b }));
    }).on('error', nein),
  );
async function pruefe(name, extra) {
  const port = await freierPort(),
    inspector = await freierPort(),
    tmp = mkdtempSync(join(tmpdir(), 'doku-')),
    config = `wrangler.doku-${port}.json`,
    c = JSON.parse(readFileSync('wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, ''));
  if (extra) {
    c.assets.run_worker_first = true;
    c.vars = extra;
  }
  writeFileSync(config, JSON.stringify(c));
  const proc = spawn(
    'npx',
    [
      'wrangler',
      'dev',
      '--config',
      config,
      '--port',
      port,
      '--ip',
      '127.0.0.1',
      '--inspector-port',
      inspector,
      '--persist-to',
      tmp,
      '--var',
      'LOKAL:1',
      '--show-interactive-dev-session=false',
    ],
    {
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', CI: '1' },
    },
  );
  let log = '';
  for (const s of [proc.stdout, proc.stderr]) s.on('data', x => (log += x));
  try {
    let da = false;
    for (let i = 0; i < 120 && !da; i++) {
      da = await hole(port, '/docs/').then(
        r => r.s === 200,
        () => false,
      );
      if (!da) await new Promise(r => setTimeout(r, 250));
    }
    a(da, `${name}: Server startet nicht\n${log}`);
    const um = await hole(port, '/docs');
    a.equal(um.s, 308, name);
    a.equal(um.h.location, '/docs/');
    // Eigene Regel für /docs/, und zwar nur diese eine. Zwei würden zusammen gelten und die Suche blockieren.
    const start = await hole(port, '/docs/'),
      csp = start.h['content-security-policy'];
    a.match(start.h['content-type'], /text\/html/);
    a.match(csp, /'wasm-unsafe-eval'/);
    a.equal(csp.match(/default-src/g).length, 1, csp);
    a.match(csp, /frame-ancestors 'none'/);
    a.equal(start.h['x-robots-tag'], 'noindex, nofollow');
    a.equal(start.h['x-content-type-options'], 'nosniff');
    for (const p of ['/', '/admin']) {
      const r = await hole(port, p);
      a.equal(r.s, 200);
      a(
        !/unsafe-eval|script-src[^;]*unsafe-inline/.test(r.h['content-security-policy']),
        p + ' behält die strenge Regel',
      );
      a.match(r.h['content-security-policy'], /object-src 'none'/);
    }
    const innen = await hole(port, '/docs/absagen/betrieb/');
    a.equal(innen.s, 200);
    a.match(innen.b, /Du sagst ab/);
    const typ = {
      js: /javascript/,
      css: /text\/css/,
      woff2: /font\/woff2/,
      png: /image\/png/,
      json: /application\/json/,
    };
    for (const [endung, soll] of Object.entries(typ)) {
      const f = alle.find(x => x.endsWith('.' + endung));
      a(f, 'keine Datei mit .' + endung);
      const r = await hole(port, f.slice('public'.length));
      a.equal(r.s, 200, f);
      a.match(r.h['content-type'], soll, f);
    }
    a.equal((await hole(port, '/docs/pagefind/pagefind.js')).s, 200);
    // Unbekannte Seite: die Fehlerseite der Dokumentation, außerhalb die der App
    const weg = await hole(port, '/docs/gibt-es-nicht/');
    a.equal(weg.s, 404);
    a.match(weg.b, /starlight/i);
    const fremd = await hole(port, '/gibt-es-nicht');
    a.equal(fremd.s, 404);
    a.doesNotMatch(fremd.b, /starlight/i);
    // Aus dem Ordner kommt niemand heraus. Es gibt nur, was hochgeladen wurde.
    for (const p of [
      '/docs/../../package.json',
      '/docs/..%2f..%2fpackage.json',
      '/docs/%2e%2e/%2e%2e/package.json',
      '/docs/%252e%252e/package.json',
      '/docs/..%5c..%5cpackage.json',
      '/docs/.astro/',
      '/docs/.env',
      '/docs/%00',
      '/docs/index.html%00.js',
      '/docs/../src/worker.js',
    ]) {
      const r = await hole(port, p);
      a(r.s >= 300, `${p}: ${r.s}`);
      a(!/"wrangler"|APP_SECRET/.test(r.b), p);
    }
  } finally {
    await new Promise(r => {
      if (proc.exitCode !== null || proc.signalCode) return r();
      const t = setTimeout(() => {
        try {
          process.kill(-proc.pid, 'SIGKILL');
        } catch {}
      }, 4000).unref();
      proc.on('exit', () => {
        clearTimeout(t);
        r();
      });
      try {
        process.kill(-proc.pid, 'SIGTERM');
      } catch {
        clearTimeout(t);
        r();
      }
    });
    rmSync(config, { force: true });
    rmSync(tmp, { recursive: true, force: true });
  }
}
const l = await Promise.allSettled([pruefe('normal'), pruefe('Beta', { BETA: '1' })]);
for (const r of l) if (r.status === 'rejected') throw r.reason;
console.log(`Dokumentation ok, ${seiten.length} Seiten`);
