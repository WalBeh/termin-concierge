#!/usr/bin/env node
// Startet einen Stand der App auf dem eigenen Rechner, mit Testdaten. Nichts geht zu Cloudflare, keine E-Mail und keine Zahlung verlässt den Rechner.
// Aufruf: npm run vorschau -- 13 (Pull Request) | <branch> | main     dazu --neu (Testdaten neu anlegen), --ki (echte Übersetzung)     npm run vorschau -- stopp
// Mit --ki übersetzt die echte KI über die eigene Anmeldung bei Cloudflare (npx wrangler login) und deren Tageskontingent. Dorthin gehen dann nur Texte der Angebote. Ohne --ki antworten feste Beispiele.
// Alles liegt unter .vorschau/, je Stand getrennt. Der eigene Arbeitsstand, .installation.json und .dev.vars in diesem Ordner bleiben unberührt.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url)),
  ORDNER = join(HIER, '.vorschau'),
  PID = join(ORDNER, 'pid');
const PORT = 8750,
  POST = 8751,
  PRUEF = 8752,
  APP = `http://localhost:${PORT}`,
  UEBERSICHT = `http://localhost:${POST}`;
const PASSWORT = 'vorschau-lokal'; // gilt nur für die Testdaten auf diesem Rechner
const args = process.argv.slice(2),
  neu = args.includes('--neu'),
  echteKi = args.includes('--ki'),
  wunsch = args.find(x => !x.startsWith('--')) || 'main';
const sag = (...t) => console.log(...t),
  warte = ms => new Promise(r => setTimeout(r, ms));
class Stopp extends Error {}
const stopp = t => {
  throw new Stopp(t);
};
const git = (...a) => {
  const r = spawnSync('git', a, { cwd: HIER, maxBuffer: 5e8 });
  if (r.status !== 0) stopp(`git ${a[0]} geht nicht:\n${r.stderr}`);
  return r.stdout;
};
// Zugangsdaten für Cloudflare gibt es in der Vorschau nicht, auch wenn sie im Terminal gesetzt sind
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLOUDFLARE|CF|WRANGLER)_/.test(k))),
  WRANGLER_SEND_METRICS: 'false',
  WRANGLER_HIDE_BANNER: 'true',
  CI: '1',
};
const belegt = port =>
  new Promise(r => {
    const s = connect(port, '127.0.0.1')
      .on('connect', () => {
        s.destroy();
        r(true);
      })
      .on('error', () => r(false));
  });

// Es läuft immer nur eine Vorschau. Beendet wird nur ein Prozess, der wirklich dieses Skript ist.
async function beenden() {
  const pid = existsSync(PID) && +readFileSync(PID, 'utf8');
  if (!pid || pid === process.pid) return false;
  const was = spawnSync('ps', ['-o', 'command=', '-p', pid], { encoding: 'utf8' }).stdout;
  if (!was.includes('vorschau.mjs')) {
    rmSync(PID);
    return false;
  }
  const lebt = () => {
    try {
      return process.kill(pid, 0);
    } catch {
      return false;
    }
  };
  process.kill(pid, 'SIGTERM');
  for (let i = 0; i < 40 && lebt(); i++) await warte(250);
  return true;
}

// Holt den Stand von GitHub in einen eigenen Ordner. Der Branch, auf dem hier gearbeitet wird, wechselt nicht.
function holen() {
  const pr = /^\d+$/.test(wunsch);
  git('fetch', '--quiet', 'origin', pr ? `refs/pull/${wunsch}/head` : `refs/heads/${wunsch}`);
  const sha = git('rev-parse', 'FETCH_HEAD').toString().trim(),
    name = pr ? 'pr-' + wunsch : 'branch-' + wunsch.replace(/[^\w.-]/g, '_'),
    stand = join(ORDNER, name),
    app = join(stand, 'app');
  mkdirSync(app, { recursive: true });
  for (const f of readdirSync(app)) if (f !== 'node_modules') rmSync(join(app, f), { recursive: true });
  execFileSync('tar', ['-x', '-C', app], { input: git('archive', '--format=tar', sha) });
  const lock = readFileSync(join(app, 'package-lock.json'), 'utf8'),
    merker = join(stand, 'package-lock.json');
  if (!existsSync(join(app, 'node_modules')) || !existsSync(merker) || readFileSync(merker, 'utf8') !== lock) {
    sag('Installiere, was die App braucht. Das dauert beim ersten Mal etwas.');
    rmSync(merker, { force: true });
    if (
      spawnSync('npm', ['ci', '--omit=dev', '--no-audit', '--no-fund', '--loglevel=error'], {
        cwd: app,
        env,
        stdio: ['ignore', 'inherit', 'inherit'],
      }).status !== 0
    )
      stopp('npm ci hat nicht geklappt.');
    writeFileSync(merker, lock);
  }
  return {
    titel: pr ? 'Pull Request ' + wunsch : wunsch,
    sha: sha.slice(0, 7),
    stand,
    app,
    version: JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')).version,
  };
}

// Eigene Testdaten und eigenes Geheimnis je Stand
function daten(z) {
  const datei = join(z.stand, 'geheim.json');
  let g = null;
  try {
    g = JSON.parse(readFileSync(datei, 'utf8'));
  } catch {}
  if (neu || !g?.fertig) {
    for (const f of ['daten', 'post.json', 'melden.json']) rmSync(join(z.stand, f), { recursive: true, force: true });
    g = { secret: randomBytes(48).toString('base64url'), code: randomBytes(24).toString('base64url') };
  }
  g.kunden ||= randomBytes(32).toString('base64url'); // ab 2.16 sind damit die Kundendaten verschlüsselt, muss zu den Daten passen
  const merke = () => writeFileSync(datei, JSON.stringify(g), { mode: 0o600 });
  merke();
  return {
    g,
    fertig() {
      g.fertig = true;
      merke();
    },
  };
}

function server(z, g) {
  const c = JSON.parse(readFileSync(join(z.app, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
  for (const k of ['account_id', 'routes', 'route', 'env', 'ai']) delete c[k];
  if (echteKi) c.ai = { binding: 'AI', remote: true };
  Object.assign(c, {
    name: 'vorschau-lokal',
    main: 'vorschau-eingang.js',
    vars: { NAME: 'vorschau', LOKAL: '1', TEST_DIENSTE: `http://127.0.0.1:${POST}/dienst` },
  });
  writeFileSync(join(z.app, 'wrangler.vorschau.json'), JSON.stringify(c, null, 2));
  writeFileSync(
    join(z.app, '.dev.vars'),
    `APP_SECRET=${g.secret}\nSETUP_CODE=${g.code}\nKUNDEN_SCHLUESSEL=${g.kunden}\n`,
    { mode: 0o600 },
  );
  // Safari nimmt Cookies mit „Secure“ ohne https nicht an, auch nicht von localhost
  writeFileSync(
    join(z.app, 'vorschau-eingang.js'),
    `import app from './src/worker.js';
export { Salon } from './src/worker.js';
export default { async fetch(request, env, ctx) {
  const r = await app.fetch(request, env, ctx), l = r.headers.getSetCookie(); if (!l.length) return r;
  const n = new Response(r.body, r); n.headers.delete('Set-Cookie'); for (const c of l) n.headers.append('Set-Cookie', c.replace(/; *Secure/i, '')); return n;
} };
`,
  );
  const p = spawn(
    process.execPath,
    [
      join(z.app, 'node_modules', 'wrangler', 'bin', 'wrangler.js'),
      'dev',
      '--config',
      'wrangler.vorschau.json',
      '--port',
      PORT,
      '--ip',
      '127.0.0.1',
      '--inspector-port',
      PRUEF,
      '--persist-to',
      join(z.stand, 'daten'),
      '--show-interactive-dev-session=false',
    ],
    { cwd: z.app, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  p.log = '';
  for (const s of [p.stdout, p.stderr])
    s.on('data', x => {
      p.log = (p.log + x).slice(-6000);
    });
  return p;
}

// Übersicht mit Postfach. Steht auch an der Stelle von Resend, Stripe und Meta: E-Mails landen hier, alles andere lehnt sie ab.
function postfach(z) {
  const datei = join(z.stand, 'post.json'),
    h = s => String(s ?? '').replace(/[&<>"]/g, x => `&#${x.charCodeAt(0)};`);
  let post = [];
  try {
    post = JSON.parse(readFileSync(datei, 'utf8'));
  } catch {}
  // Stellt die Meldungen von Resend nach: Die App trägt sich hier ein, danach meldet das Postfach zu jeder E-Mail, was daraus wurde. Die Adresse des Kunden entscheidet, was passiert.
  const hakenDatei = join(z.stand, 'melden.json');
  let haken = null;
  try {
    haken = JSON.parse(readFileSync(hakenDatei, 'utf8'));
  } catch {}
  const merkeHaken = x => {
    haken = x;
    writeFileSync(hakenDatei, JSON.stringify(x), { mode: 0o600 });
  };
  const ART = {
    da: ['email.delivered', 'zugestellt'],
    spaeter: ['email.delivery_delayed', 'verzögert'],
    nicht: [
      'email.bounced',
      'kam nicht an',
      { bounce: { type: 'Permanent', subType: 'General', message: 'Nachgestellt' } },
    ],
    sperre: [
      'email.suppressed',
      'gesperrt',
      { suppressed: { type: 'OnAccountSuppressionList', message: 'Nachgestellt' } },
    ],
  };
  const passt = an =>
    /kommtnichtan/.test(an) ? 'nicht' : /verzoegert/.test(an) ? 'spaeter' : /gesperrt/.test(an) ? 'sperre' : 'da';
  const melde = async (i, art) => {
    const m = post[i],
      [type, , mehr] = ART[art];
    if (!haken || !m) return;
    m.stand = art;
    writeFileSync(datei, JSON.stringify(post));
    const body = JSON.stringify({
        type,
        created_at: new Date().toISOString(),
        data: { email_id: m.id, to: [m.to].flat(), subject: m.subject, ...mehr },
      }),
      id = 'msg_' + randomBytes(9).toString('hex'),
      t = Math.floor(Date.now() / 1000);
    await fetch(haken.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'svix-id': id,
        'svix-timestamp': String(t),
        'svix-signature':
          'v1,' +
          createHmac('sha256', Buffer.from(haken.signing_secret.slice(6), 'base64'))
            .update(`${id}.${t}.${body}`)
            .digest('base64'),
      },
      body,
    }).catch(() => {});
  };
  const seite =
    () => `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Vorschau ${h(z.version)}</title><style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui;max-width:42rem;margin:3rem auto;padding:0 1rem}li{margin:.5rem 0}small{opacity:.7}</style>
<h1>Vorschau ${h(z.version)}</h1><p>${h(z.titel)}, Stand ${h(z.sha)}. Läuft nur auf diesem Rechner, mit erfundenen Daten.</p>
<ul><li><a href="${APP}/">Kundenseite</a></li><li><a href="${APP}/admin">Verwaltung</a>, Passwort: <code>${PASSWORT}</code></li><li><a href="${APP}/docs/">Hilfe</a></li></ul>
<h2>Postfach</h2><p>E-Mails der App landen hier und werden nicht verschickt. Zum Aktualisieren neu laden.</p>${haken ? '<p>Mit den Knöpfen meldest du der App, was aus einer E-Mail geworden ist, so wie es sonst Resend macht. Von selbst passiert das nach der Adresse: <code>kommtnichtan@</code>, <code>verzoegert@</code> oder <code>gesperrt@vorschau.test</code>, alles andere gilt als zugestellt.</p>' : ''}
<ul>${
      post
        .map(
          (m, i) =>
            `<li><a href="/post/${i}">${h(m.subject)}</a><br><small>an ${h(m.to)}, ${h(new Date(m.zeit).toLocaleString('de-AT'))}${m.stand ? ', ' + ART[m.stand][1] : ''}</small>${
              haken && m.id
                ? `<form method="post" action="/melde/${i}">${Object.entries(ART)
                    .map(([k, [, t]]) => `<button name="art" value="${k}">${t}</button>`)
                    .join(' ')}</form>`
                : ''
            }</li>`,
        )
        .reverse()
        .join('') || '<li>Noch keine E-Mails.</li>'
    }</ul></html>`;
  return createServer((q, r) => {
    let b = '';
    q.setEncoding('utf8')
      .on('data', x => (b += x))
      .on('end', () => {
        const json = (x, s = 200) => {
            r.writeHead(s, { 'Content-Type': 'application/json' });
            r.end(JSON.stringify(x));
          },
          html = x => {
            r.writeHead(200, {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
              'Content-Security-Policy':
                "default-src 'none'; style-src 'unsafe-inline'; img-src data: http://localhost:*",
            });
            r.end(x);
          };
        if (q.method === 'POST' && q.url === '/dienst/resend/emails') {
          const { to, subject, html, text } = JSON.parse(b);
          const id = 'lokal-' + randomBytes(9).toString('hex');
          post.push({ id, zeit: Date.now(), to, subject, html, text });
          writeFileSync(datei, JSON.stringify(post));
          const i = post.length - 1;
          setTimeout(() => post[i].stand || melde(i, passt(String(to))), 700);
          return json({ id });
        }
        if (q.url === '/dienst/resend/webhooks') {
          if (q.method === 'POST') {
            const x = JSON.parse(b);
            merkeHaken({
              id: 'lokal',
              status: 'enabled',
              endpoint: x.endpoint,
              events: x.events,
              signing_secret: 'whsec_' + randomBytes(24).toString('base64'),
            });
            return json({ id: haken.id, signing_secret: haken.signing_secret });
          }
          return json({ data: haken ? [{ ...haken, signing_secret: undefined }] : [] });
        }
        if (q.url === '/dienst/resend/webhooks/lokal' && haken) {
          const x = haken;
          if (q.method === 'DELETE') {
            haken = null;
            rmSync(hakenDatei, { force: true });
          }
          return json(x);
        }
        const mel = q.method === 'POST' && q.headers.origin === UEBERSICHT && q.url.match(/^\/melde\/(\d+)$/),
          art = mel && new URLSearchParams(b).get('art');
        if (mel && Object.hasOwn(ART, art))
          return melde(+mel[1], art).then(() => {
            r.writeHead(303, { Location: '/' });
            r.end();
          });
        if (q.url.startsWith('/dienst/ki/')) {
          // nachgestellte Übersetzung: feste Beispiele zu den Testdaten, was nicht dabei ist, bleibt im Original
          const m = JSON.parse(b).messages,
            i = SPRACHEN.findIndex(([, name]) => m[0].content.includes(`language: ${name}`));
          return json({
            response: Object.fromEntries(
              Object.entries(JSON.parse(m.at(-1).content)).flatMap(([k, { text }]) =>
                BEISPIELE[text]?.[i] ? [[k, BEISPIELE[text][i]]] : [],
              ),
            ),
          });
        }
        if (q.url.startsWith('/dienst/'))
          return json(
            { message: 'In der Vorschau gibt es das nicht.', error: { message: 'In der Vorschau gibt es das nicht.' } },
            400,
          );
        const m = post[q.url.match(/^\/post\/(\d+)$/)?.[1]];
        if (m) return html(m.html);
        if (q.url === '/') return html(seite());
        r.writeHead(404);
        r.end();
      });
  }).listen(POST, '127.0.0.1');
}

// Beispiele für die nachgestellte Übersetzung. Sie stammen aus einem echten Lauf vom 25.12.2026, samt kleiner Schwächen.
const SPRACHEN = [
    ['en', 'English'],
    ['tr', 'Turkish'],
    ['it', 'Italian'],
    ['es', 'Spanish'],
    ['fr', 'French'],
    ['bs', 'Bosnian'],
    ['ro', 'Romanian'],
    ['hu', 'Hungarian'],
  ],
  BEISPIELE = {
    Ansatzfarbe: [
      'Root touch-up',
      'Kök boyası',
      'Ritocco colore radici',
      'Retoque de raíz',
      'Retouche racines',
      'Boja na korijenu',
      'Colorare rădăcini',
      'Gyökérszín',
    ],
    'Ab 2 cm Nachwuchs, dauert etwa 90 Minuten.': [
      'For regrowth of at least 2 cm; takes approx. 90 minutes.',
      '2 cm uzamadan itibaren, yaklaşık 90 dakika sürer.',
      'Da 2 cm di ricrescita, durata circa 90 minuti.',
      'A partir de 2 cm de crecimiento, dura unos 90 minutos.',
      'À partir de 2 cm de repousse, durée environ 90 minutes.',
      'Od 2 cm rasta, traje oko 90 minuta.',
      'De la 2 cm de creștere, durează aproximativ 90 de minute.',
      '2 cm-nél több növekedés, kb. 90 perc.',
    ],
    'Hochsteckfrisur für die Braut': [
      'Bridal updo',
      'Gelin topuzu',
      'Acconciatura raccolta per la sposa',
      'Peinado recogido para novia',
      'Chignon de mariée',
      'Visoka frizura za mladu',
      'Coafură de mireasă',
      'Felsőfésű frizura a menyasszonynak',
    ],
  };

/* ---------- Testdaten ----------
   Die Nummern sind bei der Bundesnetzagentur für Film und Fernsehen reserviert (0171 39200 00 bis 99), sie gehören niemandem.
   Adressen enden auf .test, die gibt es im Internet nicht. */
async function fuellen(z, g) {
  await import(pathToFileURL(join(z.app, 'gemeinsam', 'logic.js')));
  const T = globalThis.Termin;
  let cookie = '',
    nr = 0;
  const ruf = async (path, body) => {
      const r = await fetch(APP + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          ...(body ? { 'Content-Type': 'application/json', Origin: APP } : {}),
          Cookie: cookie,
          'CF-Connecting-IP': `10.0.0.${++nr}`,
        },
        body: body && JSON.stringify(body),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(`${body?.op || path}: ${j.error}`);
      if (path === '/api/start') cookie = r.headers.get('set-cookie').split(';')[0];
      return j;
    },
    op = (o, x = {}) => ruf('/api/admin/op', { op: o, ...x });
  await ruf('/api/start', { code: g.code, password: PASSWORT });
  await op('branche', { branche: 'friseur' });
  const cfg = (await ruf('/api/admin')).cfg,
    takt = { herren: { n: 5, e: 'w' }, bart: { n: 10, e: 't' }, farbe: { n: 2, e: 'm' } };
  await op('cfg', {
    set: {
      salon: {
        name: 'Salon Vorschau',
        slogan: 'Nur zum Ausprobieren',
        owner: 'Erika Muster',
        street: 'Musterstraße 1',
        city: '6900 Musterstadt',
        phone: '+49 171 3920000',
        email: 'salon@vorschau.test',
      },
      services: cfg.services.map(s => (takt[s.id] ? { ...s, rhythmus: takt[s.id], erinnern: true } : s)),
      web: true,
      setup: 9,
    },
  });
  await op('secret', { name: 'resend', value: 're_vorschau_lokal' });
  await op('cfg', { set: { mail: { from: 'termine@vorschau.test' } } });
  await op('mailTest');
  // Was ein älterer Stand noch nicht kann, fehlt dort einfach
  const versuch = async f => {
    try {
      await f();
    } catch (e) {
      sag('  Ein Teil der Testdaten fehlt: ' + e.message);
    }
  };
  // Titelbild, Porträt und Text für die Designs „Persönlich“ und „Kräftig“ (ab 2.29). Die Bilder sind gezeichnet und zeigen niemanden.
  await versuch(async () => {
    const v = await ruf('/api/admin');
    if (v.cfg.look.titel === undefined) return;
    for (const art of ['titel', 'portrait'])
      await op('foto', {
        art,
        daten: 'data:image/jpeg;base64,' + readFileSync(join(z.app, 'vorschau-bilder', art + '.jpg'), 'base64'),
      });
    await op('cfg', {
      set: {
        salon: {
          ueber:
            'Seit 2009 schneide ich Haare in der Musterstraße, meistens allein und immer mit Zeit für ein Gespräch. Kaffee gibt es auch.',
        },
      },
    });
  });
  // Eigene Angebote in allen mitgelieferten Sprachen (ab 2.28)
  await versuch(async () => {
    const v = await ruf('/api/admin'),
      neu = (id, name, icon, price, info = '') => ({ id, name, icon, price, info, ort: 'hier' });
    if (v.cfg.uebersetzen === undefined) return;
    await op('cfg', {
      set: {
        sprachen: { std: 'de', an: ['de', ...SPRACHEN.map(x => x[0])] },
        services: [
          ...v.cfg.services,
          neu('ansatz', 'Ansatzfarbe', 'palette', 48, 'Ab 2 cm Nachwuchs, dauert etwa 90 Minuten.'),
          neu('braut', 'Hochsteckfrisur für die Braut', 'sparkles', 120),
        ],
      },
    });
  });
  await versuch(() =>
    op('cfg', { set: { sprachen: { std: 'de', an: ['de', 'en', 'tr', 'it', 'es', 'fr', 'bs', 'ro', 'hu'] } } }),
  ); // ab 2.27 alle dabei
  const tage = [];
  for (let d = T.add(T.wien(Date.now()).d, 1); tage.length < 4; d = T.add(d, 1)) if (T.hours(d)) tage.push(d);
  const wer = (n, name) => ({ name, phone: '+49 171 39200' + String(n).padStart(2, '0') }),
    buche = (n, name, d, s, svc, x = {}) =>
      ruf('/api/book', { ...wer(n, name), d, s, svc, via: 'wa', lang: 'de', ...x });
  // ohne: Die Bestätigung gilt als erledigt, damit „Zu erledigen“ übersichtlich bleibt
  const fest = async (...a) => {
    const { token } = await buche(...a),
      b = (await ruf('/api/admin')).rows.find(x => x.token === token);
    if (b.st === 'req') await op('confirm', { id: b.id, ohne: a[1] !== 'Greta Allewege' });
    return b;
  };
  // Zuerst eine Erinnerung an den nächsten Termin (ab 2.15) ins Postfach legen: Die App glaubt dafür kurz, es wäre später
  await versuch(async () => {
    const b = await fest(11, 'Anna Beispiel', tage[0], 540, 'bart', { wieder: true, wmail: 'anna@vorschau.test' });
    if (b.wieder) for (const n of [1, 10]) await op('testTag', { d: T.add(b.d, n), nurFolge: true });
  });
  // Ein Stammkunde, zweimal am selben Wochentag um 16 Uhr: Ab 2.19 schlägt die Erinnerung zuerst diese Zeit vor
  await versuch(async () => {
    let d = tage[3];
    while (![0, 7, 14].every(n => T.hours(T.add(d, n)))) d = T.add(d, 1);
    const x = { wieder: true, wmail: 'emil@vorschau.test' };
    await fest(16, 'Emil Stammkunde', d, 960, 'bart', x);
    const b = await fest(16, 'Emil Stammkunde', T.add(d, 7), 960, 'bart', x);
    if (b.wieder) for (const n of [1, 7]) await op('testTag', { d: T.add(b.d, n), nurFolge: true });
  });
  await versuch(() => fest(12, 'Bernd Muster', tage[0], 660, 'herren'));
  await versuch(() => buche(13, 'Clara Probe', tage[1], 600, 'damen'));
  await versuch(() => buche(14, 'David Test', tage[2], 840, 'kinder'));
  // Für „Zu erledigen“ jeder Weg einmal: nur Anruf (Festnetz, 030 23125 ist ebenfalls für Film reserviert), WhatsApp, SMS und E-Mail, dazu eine Absage, von der der Kunde noch nichts weiß
  await versuch(() => buche(17, 'Fritz Festnetz', tage[1], 540, 'herren', { phone: '+49 30 23125017' }));
  await versuch(() =>
    buche(23, 'Frida Festnetz', tage[2], 540, 'herren', { phone: '+49 30 23125023', email: 'frida@vorschau.test' }),
  );
  await versuch(() => buche(18, 'Hakan Anfrage', tage[2], 900, 'bart'));
  await versuch(async () => {
    await op('cfg', { set: { mail: { aus: true } } });
    try {
      await fest(19, 'Greta Allewege', tage[3], 600, 'herren', { email: 'greta@vorschau.test' });
      const b = await fest(20, 'Ingo Abgesagt', tage[3], 660, 'herren');
      await op('cancel', { id: b.id });
    } finally {
      await op('cfg', { set: { mail: { aus: false } } });
    }
  });
  // Zustellung (ab 2.23): Bestätigung zugestellt, verzögert und nicht angekommen, dazu eine Buchung, deren Link zum Bestätigen nie ankam. Sie wird von selbst zur Anfrage.
  const perMail = async (n, name, adresse, d, s, ja) => {
    const email = adresse + '@vorschau.test';
    if (!ja) return buche(n, name, d, s, 'bart', { via: 'mail', email });
    await buche(n, name, d, s, 'bart', { email });
    await op('confirm', { id: (await ruf('/api/admin')).rows.find(x => x.name === name).id });
  };
  if ((await ruf('/api/admin')).has.resendHook) {
    for (const x of [
      [31, 'Zora Zugestellt', 'zora', tage[3], 720, true],
      [32, 'Veit Verzögert', 'veit.verzoegert', tage[3], 780, true],
      [33, 'Rita Retour', 'rita.kommtnichtan', tage[3], 840, true],
      [34, 'Ute Unbestätigt', 'ute.kommtnichtan', tage[3], 900, false],
    ])
      await versuch(() => perMail(...x));
    await warte(2500); // bis alles gemeldet ist
  }
  // Zwei Neuigkeiten: Kunden, die selbst abgesagt haben
  for (const [n, name, s] of [
    [21, 'Jana Neuigkeit', 780],
    [22, 'Karl Neuigkeit', 840],
  ])
    await versuch(async () => {
      const b = await fest(n, name, tage[0], s, 'herren');
      await ruf(`/api/t/${b.token}/cancel`, {});
    });
  await versuch(() =>
    op('add', { ...wer(15, 'Eva Telefon'), d: tage[1], s: 780, svc: 'farbe', notiz: 'Hat angerufen' }),
  );
  // Anrufer für „Termin eintragen“ (ab 2.22), mit Besuchen in den letzten 30 Tagen: ein Stammgast mit festen Zeiten, ein zweiter Mehmet, zwei Personen mit einer Nummer,
  // eine Nummer ohne Namen, jemand, der zweimal nicht kam, und eine gesperrte Nummer
  await versuch(async () => {
    const heute = T.wien(Date.now()).d,
      war = (n, name, wd, wochen, s, svc = 'herren', x = {}) =>
        op('testBesuch', { ...wer(n, name), d: T.add(T.weekOf(heute), wd - 1 - 7 * wochen), s, svc, ...x });
    for (const w of [1, 2, 3]) await war(23, 'Mehmet Stammgast', 1, w, 960);
    for (const w of [2, 3]) await war(23, 'Mehmet Stammgast', 3, w, 720, 'bart', { notiz: 'Trinkt gern Tee' });
    await war(24, 'Mehmet Zweiter', 2, 1, 600);
    await war(25, 'Anna Familie', 4, 2, 540, 'damen');
    await war(25, 'Ben Familie', 4, 2, 600, 'kinder');
    await war(26, '', 5, 2, 660);
    for (const w of [1, 2]) await war(27, 'Nora Nichtda', 2, w, 840, 'herren', { st: 'no' });
    await war(28, 'Gerd Gesperrt', 2, 2, 900);
    await op('sperren', { phone: wer(28).phone, name: 'Gerd Gesperrt', grund: 'Sagt oft kurzfristig ab' });
  });
  // Zwei Stammkunden, die dem Merken zugestimmt haben: Ihre Besuche sind länger als 30 Tage her, übrig sind nur die gemerkten Zeiten
  await versuch(async () => {
    const heute = T.wien(Date.now()).d;
    for (const [name, nummer, wd, s, svc] of [
      ['Rosa Gemerkt', '176 04069090', 5, 900, 'farbe'],
      ['Hasan Gemerkt', '176 04069091', 2, 960, 'bart'],
    ]) {
      for (const w of [14, 10, 6])
        await op('testBesuch', { name, phone: '+49 ' + nummer, d: T.add(T.weekOf(heute), wd - 1 - 7 * w), s, svc });
      await op('testBesuch', { name, phone: '+49 ' + nummer, d: heute, s: 0, svc, st: 'off' });
      await op('merken', { id: (await ruf('/api/admin')).rows.find(b => b.name === name).id });
    }
    await op('testTag', { d: heute, nurLoeschen: true });
    const rosa = (await ruf('/api/admin')).stamm.find(k => k.name === 'Rosa Gemerkt');
    await op('stammTakt', { stamm: rosa.id, svc: 'farbe', takt: { n: 7, e: 'w' } }); // ab 2.26: eigener Rhythmus, geht vor dem des Angebots
  });
  // Viele Kunden für die unscharfe Suche: ähnlich klingende Namen, andere Schreibweisen, verschiedene Nummern. Dazu Wochentag, Uhrzeit, Zahl der Besuche und Angebot.
  // Auch diese Nummern stehen auf der Liste der Bundesnetzagentur für Medienproduktionen.
  await versuch(async () => {
    const heute = T.wien(Date.now()).d;
    for (const [name, nummer, wd, s, n, svc = 'herren'] of [
      ['Stefan Maier', '176 04069011', 1, 540, 3],
      ['Stephan Mayer', '176 04069012', 1, 600, 2],
      ['Steffi Meyer', '176 04069021', 2, 660, 1, 'damen'],
      ['Sophie Meier', '172 9925904', 3, 840, 3, 'farbe'],
      ['Sofie Mair', '172 9968532', 3, 900, 1, 'damen'],
      ['Thomas Müller', '152 28817386', 4, 960, 3],
      ['Tomas Mueller', '152 28895456', 4, 540, 1],
      ['Mathias Schmidt', '152 54599371', 5, 600, 2, 'bart'],
      ['Matthias Schmitt', '172 9973185', 5, 660, 3, 'bart'],
      ['Philipp Schmid', '172 9973186', 2, 960, 2],
      ['Filip Schmied', '172 9980752', 2, 900, 1],
      ['Christian Bauer', '174 9091317', 1, 720, 3],
      ['Kristian Baur', '174 9464308', 1, 780, 1],
      ['Christina Bauer', '176 04069034', 3, 540, 2, 'damen'],
      ['Katharina Huber', '176 04069035', 4, 660, 3, 'farbe'],
      ['Catarina Hueber', '176 04069043', 4, 720, 1, 'damen'],
      ['Yusuf Yılmaz', '176 04069050', 5, 960, 3],
      ['Yussuf Yildiz', '176 04069051', 5, 900, 2, 'bart'],
      ['Ayşe Yılmaz', '176 04069052', 2, 540, 2, 'damen'],
      ['Aische Özdemir', '176 04069060', 2, 600, 1, 'damen'],
      ['Mustafa Çelik', '176 04069061', 1, 900, 3, 'bart'],
      ['Mustapha Celik', '176 04069062', 3, 660, 1, 'bart'],
      ['Emre Öztürk', '176 04069070', 3, 960, 3],
      ['Emrah Oztürk', '176 04069071', 4, 780, 1],
      ['Jörg Köhler', '176 04069080', 4, 840, 2],
      ['Jürgen Koehler', '176 04069081', 5, 540, 1],
      ['Günther Weiß', '30 23125354', 1, 840, 3],
      ['Gunter Weiss', '30 23125453', 5, 720, 1],
      ['Lukas Hofer', '30 23125543', 2, 720, 2],
      ['Lucas Hoffer', '30 23125126', 3, 600, 1, 'kinder'],
      ['Anna-Lena Fink', '40 66969354', 3, 720, 3, 'damen'],
      ['Annalena Vink', '40 66969126', 4, 600, 1, 'damen'],
      ['Jean-Pierre Dubois', '40 66969777', 5, 840, 2],
      ['Zoë van der Berg', '69 90009100', 2, 780, 3, 'farbe'],
      ['Björn Svensson', '69 90009200', 1, 660, 2],
      ['Dragan Petrović', '89 99998300', 4, 900, 3, 'bart'],
      ['Dragana Petrovic', '89 99998400', 5, 780, 1, 'damen'],
      ['Giuseppe Rossi', '221 4710500', 3, 780, 2],
      ['Josef Gruber', '221 4710600', 5, 630, 3],
      ['Sepp Gruber', '', 2, 840, 1],
    ])
      for (let w = 1; w <= n; w++)
        await op('testBesuch', {
          name,
          phone: nummer && '+49 ' + nummer,
          d: T.add(T.weekOf(heute), wd - 1 - 7 * w),
          s,
          svc,
        });
  });
  await versuch(() => op('block', { from: tage[2], s: 720, e: 780, titel: 'Mittagessen' }));
  // Für den Kalender der Kunden: ein Tag, an dem nur am Ende noch etwas frei ist, und danach ein voller Tag
  await versuch(async () => {
    const spaeter = [];
    for (let d = T.add(tage[3], 1); spaeter.length < 2; d = T.add(d, 1)) if (T.hours(d)) spaeter.push(d);
    for (const [i, d] of spaeter.entries()) {
      const [auf, zu] = T.hours(d);
      await op('block', { from: d, s: auf, e: i ? zu : zu - 75, titel: 'Schulung' });
    }
  });
}

let proc, post;
const ende = async code => {
  proc?.removeAllListeners('exit');
  if (existsSync(PID) && +readFileSync(PID, 'utf8') === process.pid) rmSync(PID);
  post?.close();
  if (proc?.exitCode === null) {
    const aus = new Promise(r => proc.on('exit', r));
    try {
      process.kill(-proc.pid, 'SIGTERM');
    } catch {}
    await Promise.race([aus, warte(4000)]);
    try {
      process.kill(-proc.pid, 'SIGKILL');
    } catch {}
  }
  process.exit(code);
};
try {
  if (wunsch === 'stopp') {
    sag((await beenden()) ? 'Vorschau beendet.' : 'Es läuft keine Vorschau.');
    process.exit();
  }
  const z = holen();
  await beenden();
  for (const p of [PORT, POST, PRUEF])
    if (await belegt(p)) stopp(`Auf Port ${p} läuft schon ein anderes Programm. Es bleibt unangetastet.`);
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => ende(0));
  writeFileSync(PID, String(process.pid));
  const { g, fertig } = daten(z);
  post = postfach(z);
  proc = server(z, g);
  let da = false;
  for (let i = 0; i < 120 && !da && proc.exitCode === null; i++) {
    da = await fetch(APP + '/api/state').then(
      r => r.ok,
      () => false,
    );
    if (!da) await warte(500);
  }
  if (!da) stopp('Die App startet nicht:\n' + proc.log);
  if (!g.fertig) {
    sag('Lege Testdaten an.');
    await fuellen(z, g);
    fertig();
  }
  proc.on('exit', () => {
    console.error('Die App wurde beendet:\n' + proc.log);
    ende(1);
  });
  sag(
    `\nVorschau ${z.version} läuft (${z.titel}, Stand ${z.sha})\n  Übersicht und Postfach: ${UEBERSICHT}\n  Kundenseite:            ${APP}\n  Verwaltung:             ${APP}/admin   Passwort: ${PASSWORT}\n\nBeenden mit Strg+C oder: npm run vorschau -- stopp`,
  );
} catch (e) {
  console.error('\nAngehalten: ' + (e instanceof Stopp ? e.message : e.stack));
  await ende(1);
}
