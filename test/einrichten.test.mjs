// Prüft, wie das Einrichtungsskript mit dem Schlüssel für die Kundendaten umgeht. Wrangler und die laufende App sind nachgestellt, es geht nichts nach draußen.
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import a from 'node:assert/strict';

const tmp = mkdtempSync(join(tmpdir(), 'einrichten-')),
  app = join(tmp, 'app'),
  heim = join(tmp, 'heim'),
  welt = join(tmp, 'welt.json'),
  konto = 'abcdef0123456789';
try {
  for (const d of [app, heim, join(app, 'src'), join(app, 'public/docs')]) mkdirSync(d, { recursive: true });
  for (const f of ['einrichten.mjs', 'wrangler.jsonc', 'src/kennung.js']) copyFileSync(f, join(app, f));
  writeFileSync(join(app, 'package.json'), '{"type":"module"}');
  for (const f of ['index.html', 'docs/index.html']) writeFileSync(join(app, 'public', f), '');
  // Die Welt: Secrets bei Cloudflare und welcher Schlüssel zu den gespeicherten Daten passt
  const setze = x => writeFileSync(welt, JSON.stringify(x)),
    lies = () => JSON.parse(readFileSync(welt, 'utf8'));
  writeFileSync(
    join(tmp, 'wrangler.mjs'),
    `import { readFileSync, writeFileSync } from 'node:fs'; const w = JSON.parse(readFileSync(${JSON.stringify(welt)}, 'utf8')), [x, y, z] = process.argv.slice(2), ende = () => writeFileSync(${JSON.stringify(welt)}, JSON.stringify(w));
    if (x === 'whoami') console.log(JSON.stringify({ accounts: [{ id: '${konto}', name: 'Test' }] }));
    else if (x === 'secret' && y === 'list') { if (!w.secrets) { console.error('does not exist [code: 10007]'); process.exit(1); } console.log(JSON.stringify(Object.keys(w.secrets).map(name => ({ name })))); }
    else if (x === 'secret' && y === 'put') { w.secrets[z] = readFileSync(0, 'utf8'); ende(); }
    else if (x === 'deploy') { const i = process.argv.indexOf('--secrets-file'); w.secrets = { ...w.secrets, ...(i > 0 ? JSON.parse(readFileSync(process.argv[i + 1], 'utf8')) : {}) }; w.neu = true; w.daten ||= w.secrets.KUNDEN_SCHLUESSEL; w.hoch = (w.hoch || 0) + 1; ende(); console.log('https://selfservice.test.workers.dev'); }`,
  );
  writeFileSync(
    join(tmp, 'netz.mjs'),
    `import { readFileSync } from 'node:fs'; const st = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...r) => st(f, Math.min(ms, 1), ...r);
    globalThis.fetch = async () => { const w = JSON.parse(readFileSync(${JSON.stringify(welt)}, 'utf8')), k = w.secrets?.KUNDEN_SCHLUESSEL, kundendaten = !k ? w.daten ? 'fehlt' : 'neu' : k === w.daten ? 'ok' : 'falsch'; if (w.weg) throw new Error('weg'); return Response.json({ app: 'termin-concierge', kennung: 'termin-concierge', name: 'selfservice', version: w.neu ? '2.16.0' : '2.15.0', ...(w.neu ? { speicher: kundendaten === 'ok', kundendaten } : { speicher: true }) }); };`,
  );
  const alleAusgaben = [];
  const ruf = (...args) => {
    const r = spawnSync(process.execPath, ['--import', join(tmp, 'netz.mjs'), join(app, 'einrichten.mjs'), ...args], {
        encoding: 'utf8',
        env: { ...process.env, HOME: heim, USERPROFILE: heim, TERMIN_WRANGLER: join(tmp, 'wrangler.mjs') },
      }),
      t = r.stdout + r.stderr;
    alleAusgaben.push(t);
    return { s: r.status, t };
  };
  const datei = join(heim, 'termin-schluessel-selfservice-abcdef.txt'),
    schluessel = () => readFileSync(datei, 'utf8').match(/^[A-Za-z0-9_-]{43}$/m)[0],
    ziel = ['--konto', konto, '--domain', 'keine'],
    geheim = [];

  // Neu installieren: der Plan legt nichts an, danach steht der Schlüssel in der Datei und bei Cloudflare
  setze({});
  a.equal(ruf('installieren', ...ziel).s, 0);
  a(!existsSync(datei));
  let r = ruf('installieren', ...ziel, '--ja');
  a.equal(r.s, 0, r.t);
  a(r.t.includes(datei));
  geheim.push(schluessel());
  a.equal(lies().secrets.KUNDEN_SCHLUESSEL, geheim[0]);
  a.deepEqual(
    JSON.parse(readFileSync(join(app, 'wrangler.installation.json'), 'utf8')).ai,
    { binding: 'AI' },
    'Anschluss für die Übersetzung',
  );
  a.notEqual(lies().secrets.APP_SECRET, geheim[0]);
  if (process.platform !== 'win32') a.equal(statSync(datei).mode & 0o777, 0o600);
  a.match(ruf('status').t, /der Schlüssel passt/);
  a.equal(ruf('aktualisieren').s, 0, 'spätere Updates fragen nicht mehr');
  a.equal(lies().secrets.KUNDEN_SCHLUESSEL, geheim[0]);
  // Secret verloren: kein neuer Schlüssel von selbst, sondern der gesicherte
  {
    const w = lies();
    delete w.secrets.KUNDEN_SCHLUESSEL;
    setze(w);
    r = ruf('aktualisieren', '--ja');
    a.equal(r.s, 1);
    a.match(r.t, /schluessel --datei/);
    a.equal(lies().hoch, w.hoch);
    a.equal(ruf('status').s, 1);
  }
  const sicherung = join(tmp, 'sicherung.txt');
  writeFileSync(sicherung, 'zu kurz\n');
  a.equal(ruf('schluessel', '--datei', sicherung).s, 1);
  writeFileSync(sicherung, 'x'.repeat(43));
  r = ruf('schluessel', '--datei', sicherung);
  a.equal(r.s, 1);
  a.match(r.t, /passt auch nicht/);
  writeFileSync(sicherung, `Mein Schlüssel\n${geheim[0]}\n`);
  r = ruf('schluessel', '--datei', sicherung);
  a.equal(r.s, 0, r.t);
  a.match(r.t, /passt/);
  writeFileSync(sicherung, 'x'.repeat(43));
  a.match(ruf('schluessel', '--datei', sicherung).t, /nichts zu tun/);
  a.equal(lies().secrets.KUNDEN_SCHLUESSEL, geheim[0], 'ein passender Schlüssel wird nie ersetzt');
  // Update von 2.15: erst sichern, dann mit --ja
  rmSync(datei);
  const alt = { secrets: { APP_SECRET: 'x', SETUP_CODE: 'x' }, hoch: 0 };
  setze({ ...alt, weg: true });
  a.equal(ruf('aktualisieren').s, 1);
  a(!existsSync(datei), 'antwortet die App nicht, passiert nichts');
  setze(alt);
  r = ruf('aktualisieren', '--ja');
  a.equal(r.s, 0, r.t);
  a.match(r.t, /noch ist nichts hochgeladen/i, 'auch mit --ja erst nach dem Sichern');
  a.equal(lies().hoch, 0);
  geheim.push(schluessel());
  r = ruf('aktualisieren');
  a.equal(lies().hoch, 0);
  a.equal(schluessel(), geheim[1], 'die Datei wird nie überschrieben');
  r = ruf('aktualisieren', '--ja');
  a.equal(r.s, 0, r.t);
  a.deepEqual([lies().hoch, lies().secrets.KUNDEN_SCHLUESSEL, lies().secrets.APP_SECRET], [1, geheim[1], 'x']);
  // Der Schlüssel steht nie in der Ausgabe und in keiner Datei der App
  for (const k of geheim) {
    a(!alleAusgaben.join().includes(k));
    for (const f of readdirSync(app, { recursive: true, withFileTypes: true }))
      if (f.isFile()) a(!readFileSync(join(f.parentPath, f.name), 'utf8').includes(k), f.name);
  }
  console.log('Einrichtung ok');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
