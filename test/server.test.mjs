// Prüft den Server mit einer echten lokalen Cloudflare-Umgebung. Fremde Dienste sind nachgestellt, es geht nichts nach draußen.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createHmac, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import a from 'node:assert/strict';
import { MELDUNGEN } from '../src/dienste.js';
import { T, freierPort, lausche } from './umgebung.mjs';
const PORT = await freierPort(),
  U = `http://127.0.0.1:${PORT}`,
  daten = mkdtempSync(join(tmpdir(), 'termine-'));
const SECRET = 'nur-fuer-tests-0123456789-0123456789',
  post = [],
  fehler = {};
let sessions = {};
if (!existsSync('public')) mkdirSync('public');

const mock = createServer((q, r) => {
  let b = '';
  q.on('data', x => (b += x));
  q.on('end', () => {
    const [, dienst, ...rest] = q.url.split('/'),
      path = '/' + rest.join('/');
    post.push({ dienst, path, method: q.method, body: b, head: q.headers });
    const out = (x, s = 200) => {
      r.writeHead(s, { 'Content-Type': 'application/json' });
      r.end(JSON.stringify(x));
    };
    if (fehler[dienst]) return out({ message: 'Testfehler', error: { message: 'Testfehler' } }, fehler[dienst]);
    if (dienst === 'stripe') {
      if (path === '/v1/webhook_endpoints') return out({ id: 'we_1', secret: 'whsec_test' });
      if (path === '/v1/refunds') return out({ id: 're_' + post.length });
      if (path === '/v1/checkout/sessions') {
        const p = new URLSearchParams(b),
          id = 'cs_' + post.length;
        sessions[id] = {
          id,
          url: 'https://zahlung.test/' + id,
          status: 'open',
          payment_status: 'unpaid',
          metadata: { termin: p.get('metadata[termin]') },
          amount_total: +p.get('line_items[0][price_data][unit_amount]'),
        };
        return out(sessions[id]);
      }
      const id = path.split('/')[4],
        s = sessions[id];
      if (path.endsWith('/expire')) {
        if (s.status !== 'open') return out({ error: { message: 'zu' } }, 400);
        s.status = 'expired';
      }
      return out(s);
    }
    if (dienst === 'resend' && path.startsWith('/webhooks')) {
      if (haken.nurSenden)
        return out({ name: 'restricted_api_key', message: 'This API key is restricted to only send emails' }, 401);
      const id = path.split('/')[2],
        h = haken.l.find(x => x.id === id);
      if (h && q.method === 'DELETE') {
        haken.l = haken.l.filter(x => x !== h);
        return out({ id });
      }
      if (h && q.method === 'PATCH') {
        Object.assign(h, JSON.parse(b));
        return out({ id });
      }
      if (h) return out(h);
      if (q.method === 'POST') {
        if (haken.l.length) return out({ name: 'validation_error', message: 'Nur ein Eintrag' }, 403);
        haken.l.push({ id: 'wh_1', status: 'enabled', signing_secret: HAKEN, ...JSON.parse(b) });
        return out({ id: 'wh_1', signing_secret: HAKEN });
      }
      return out({ object: 'list', data: haken.l.map(({ signing_secret, ...x }) => x) });
    }
    if (dienst === 'resend' && haken.schnell) {
      const id = 'schnell' + post.length;
      melde('email.delivered', id).then(() => {});
      return setTimeout(() => out({ id }), 400);
    }
    if (dienst === 'graph' && q.method === 'GET') return out({ data: vorlagen });
    out({ id: 'x' + post.length });
  });
});
const DIENSTE = await lausche(mock);
let vorlagen = [];
// Resend: höchstens ein Eintrag wie im kostenlosen Tarif, und Meldungen mit derselben Unterschrift wie dort
const HAKEN = 'whsec_' + randomBytes(24).toString('base64'),
  haken = { l: [], nurSenden: false, schnell: false };
const melde = (type, email_id, data = {}, { vor = 0, alt = 0, secret = HAKEN } = {}) => {
  const body = JSON.stringify({
      type,
      created_at: new Date(Date.now() - vor).toISOString(),
      data: { email_id, ...data },
    }),
    id = 'msg_' + randomBytes(6).toString('hex'),
    t = Math.floor(Date.now() / 1000) - alt;
  return fetch(U + '/api/resend', {
    method: 'POST',
    body,
    headers: {
      'svix-id': id,
      'svix-timestamp': String(t),
      'svix-signature':
        'v1,AAAA v1,' +
        createHmac('sha256', Buffer.from(secret.slice(6), 'base64'))
          .update(`${id}.${t}.${body}`)
          .digest('base64'),
    },
  }).then(r => r.status);
};

const KUNDEN = randomBytes(32).toString('base64url');
let proc;
async function hoch(code) {
  const inspector = await freierPort();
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
      inspector,
      '--persist-to',
      daten,
      '--var',
      'LOKAL:1',
      '--var',
      `TEST_DIENSTE:http://127.0.0.1:${DIENSTE}`,
      '--var',
      `APP_SECRET:${SECRET}`,
      '--var',
      `SETUP_CODE:${code}`,
      '--var',
      `KUNDEN_SCHLUESSEL:${KUNDEN}`,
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
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(U + '/api/version')).ok) return;
    } catch {}
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error('Server startet nicht:\n' + log);
}
// Der Notnagel gilt nur dem alten Server. Nach einem Neustart würde er sonst den neuen beenden.
const runter = () =>
  new Promise(r => {
    const p = proc,
      t = setTimeout(() => {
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
let cookie = '',
  ip = 1;
const req = async (path, body, { admin, from, origin = U } = {}) => {
  const r = await fetch(U + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body ? { 'Content-Type': 'application/json', Origin: origin } : {}),
      ...(admin ? { Cookie: cookie } : {}),
      'CF-Connecting-IP': from || `10.0.0.${ip}`,
    },
    body: body && JSON.stringify(body),
    redirect: 'manual',
  });
  const t = await r.text();
  let j;
  try {
    j = JSON.parse(t);
  } catch {
    j = t;
  }
  return { s: r.status, j, h: r.headers };
};
const op = (o, x = {}) => req('/api/admin/op', { op: o, ...x }, { admin: true }),
  gut = async p => {
    const r = await p;
    a.equal(r.s, 200, JSON.stringify(r.j));
    return r.j;
  };
const verwaltung = () => gut(req('/api/admin', null, { admin: true })),
  warte = ms => new Promise(r => setTimeout(r, ms));
const bis = async f => {
  for (let i = 0; i < 40; i++) {
    if (await f()) return;
    await warte(150);
  }
  throw new Error('Wartet vergeblich: ' + f);
};
let tag = T.add(T.wien(Date.now()).d, 7);
while (!T.hours(tag)) tag = T.add(tag, 1);
const tag2 = [1, 2, 3, 4, 5].map(i => T.add(tag, i)).find(d => T.hours(d));
const kunde = (n, d, s, x = {}) => ({
  d,
  s,
  svc: 'herren',
  name: 'Test Kunde' + n,
  phone: '066412345' + String(n).padStart(2, '0'),
  via: 'wa',
  lang: 'de',
  ...x,
});

try {
  await hoch('ersterCode-0123456789');
  // Vor der Einrichtung
  a.equal((await req('/api/admin')).s, 401);
  a.equal((await req('/api/book', kunde(1, tag, 540))).s, 403);
  a.equal((await req('/api/start', { code: 'falsch', password: 'geheim-geheim' })).s, 403);
  a.equal((await req('/api/start', { code: 'ersterCode-0123456789', password: 'kurz' })).s, 400);
  const st = await req('/api/start', { code: 'ersterCode-0123456789', password: 'geheim-geheim' });
  a.equal(st.s, 200, JSON.stringify(st.j));
  const sc = st.h.get('set-cookie');
  a.match(sc, /HttpOnly; Secure; SameSite=Lax/);
  cookie = sc.split(';')[0];
  a.equal(
    (await req('/api/start', { code: 'ersterCode-0123456789', password: 'geheim-zwei-2' })).s,
    403,
    'Code gilt nur einmal',
  );
  a.equal(
    (await req('/api/admin/op', { op: 'cfg', set: { web: true } }, { admin: true, origin: 'https://boese.test' })).s,
    403,
    'fremde Seite',
  );
  a.equal((await req('/api/login', { password: 'falschfalsch' })).s, 401);
  a.equal((await req('/api/login', { password: 'geheim-geheim' })).s, 200);
  const leer = (await req('/api/state')).j;
  a.equal(leer.neu, true);
  a.deepEqual([leer.look.design, leer.look.farbe], ['shadcn', '#2546c7'], 'Standard-Aussehen');
  await gut(op('branche', { branche: 'friseur' }));
  await gut(op('cfg', { set: { sprachen: { std: 'de', an: ['tr', 'quatsch'] } } }));
  a.deepEqual(
    (await req('/api/state')).j.sprachen.map(x => x.code + x.flagge),
    ['deat', 'trtr'],
  );
  await gut(
    op('cfg', {
      set: { salon: { name: 'Salon Test', phone: '05572 1', email: 'salon@test.at' }, web: true, setup: 9 },
    }),
  );
  a.equal((await op('cfg', { set: { open: { 1: [600, 540] } } })).s, 400);
  a.equal((await op('cfg', { set: { quatsch: 1 } })).s, 400);

  // Gleichzeitige Buchungen: genau eine gewinnt
  const alle = await Promise.all(
    Array.from({ length: 20 }, (_, i) => req('/api/book', kunde(i, tag, 540), { from: `10.1.0.${i}` })),
  );
  a.equal(alle.filter(r => r.s === 200).length, 1, 'eine Buchung');
  a.equal(alle.filter(r => r.s === 409).length, 19);
  const t1 = alle.find(r => r.s === 200).j;
  a.equal(t1.st, 'req');
  // Kunden sehen keine Daten anderer
  const pub = JSON.stringify((await req('/api/state')).j);
  a(!/Kunde|0664|token|note|re_|whsec/.test(pub), pub);
  // Reservieren hält die Zeit fest, für andere ist sie zu
  const h = await gut(req('/api/hold', { d: tag, s: 600, svc: 'herren' }, { from: '10.2.0.1' }));
  a(h.hid);
  a.equal((await req('/api/book', kunde(30, tag, 615), { from: '10.2.0.2' })).s, 409);
  a.equal((await req('/api/hold', { d: tag, s: 600, svc: 'herren' }, { from: '10.2.0.2' })).s, 409);
  const t2 = await gut(req('/api/book', { ...kunde(31, tag, 600), hid: h.hid }, { from: '10.2.0.1' }));
  // Am Telefon geklärt: bestätigt ohne Nachricht, und ein Rückgängig genügt
  {
    const hol = async () => (await verwaltung()).rows.find(x => x.token === t2.token),
      { id } = await hol(),
      r = await gut(op('confirm', { id, ohne: true }));
    let x = await hol();
    a.deepEqual([x.st, x.msg.steht], ['ok', 'weg']);
    await gut(op('undo', { undo: r.undo }));
    x = await hol();
    a.deepEqual([x.st, x.msg.steht], ['req', undefined]);
    // Geöffnet, aber nicht gesendet: Die Nachricht kommt wieder in die Liste, auch nach mehrmaligem Öffnen
    const r2 = await gut(op('confirm', { id }));
    for (const how of ['wa', 'sms']) await gut(op('mark', { id, kind: 'steht', how }));
    a.equal((await hol()).msg.steht, 'auf');
    await gut(op('mark', { id, kind: 'steht', how: 'offen' }));
    a.equal((await hol()).msg.steht, 'offen');
    a.equal((await op('mark', { id, kind: 'absage', how: 'offen' })).s, 400);
    a(r2.undo);
  }
  // E-Mail-Adresse nachtragen: geprüft, klein geschrieben, rückgängig zu machen, nur für den Betrieb
  {
    const hol = async () => (await verwaltung()).rows.find(x => x.token === t1.token),
      { id } = await hol();
    a.equal((await op('email', { id, email: 'quatsch' })).s, 400);
    a.equal((await req('/api/admin/op', { op: 'email', id, email: 'x@test.at' })).s, 401);
    const r = await gut(op('email', { id, email: ' Neu@Test.at ' }));
    a.equal((await hol()).email, 'neu@test.at');
    await gut(op('undo', { undo: r.undo }));
    a.equal((await hol()).email, '');
  }
  // Der Betrieb bestätigt, Nachricht steht in der Liste
  let v = await verwaltung(),
    b = v.rows.find(x => x.token === t1.token);
  await gut(op('confirm', { id: b.id }));
  v = await verwaltung();
  b = v.rows.find(x => x.id === b.id);
  a.equal(b.st, 'ok');
  a.equal(b.msg.steht, 'offen');
  let u = await gut(op('mark', { id: b.id, kind: 'steht' }));
  b = (await verwaltung()).rows.find(x => x.id === b.id);
  a.equal(b.msg.steht, 'auf');
  await gut(op('undo', { undo: u.undo }));
  a.equal((await verwaltung()).rows.find(x => x.id === b.id).msg.steht, 'offen');
  a.equal((await op('undo', { undo: u.undo })).s, 409);
  // Höchstens zwei offene Termine je Nummer
  await gut(req('/api/book', kunde(31, tag2, 540), { from: '10.2.0.3' }));
  a.equal((await req('/api/book', kunde(31, tag2, 660), { from: '10.2.0.4' })).s, 409);
  // Höchstens 20 offene Anfragen
  const offeneTage = Array.from({ length: 14 }, (_, i) => T.add(tag2, i + 1)).filter(T.hours),
    voll2 = i => offeneTage[(i / 6) | 0];
  let voll = 0;
  for (let i = 0; i < 24; i++) {
    const r = await req('/api/book', kunde(40 + i, voll2(i), 540 + (i % 6) * 60), { from: `10.3.0.${i}` });
    if (r.s === 429) voll++;
  }
  a(voll >= 5, 'Anfragen begrenzt, abgelehnt: ' + voll);
  // Kunde verschiebt und sagt ab
  a.equal((await req(`/api/t/${t1.token}/move`, { d: tag, s: 600 })).s, 409);
  a.equal((await gut(req(`/api/t/${t1.token}/move`, { d: tag, s: 780 }))).s, 780);
  a.match((await req(`/api/t/${t1.token}/termin.ics`)).j, /BEGIN:VEVENT[\s\S]*SUMMARY:Termin bei Salon Test/);
  a.equal((await gut(req(`/api/t/${t1.token}/cancel`, {}))).st, 'off');
  a.equal((await req('/api/t/abcdefghijklmnopqrstuvwx')).s, 404);
  // Telefontermin, Urlaub, Profil
  await gut(op('add', { d: tag, s: 840, svc: 'bart', name: 'Frau Telefon', phone: '0664 9998877' }));
  a.equal((await op('add', { d: tag, s: 855, svc: 'bart', name: 'X' })).s, 409);
  await gut(op('away', { from: tag2, to: tag2, note: 'Geheimer Urlaub' }));
  a(!JSON.stringify((await req('/api/state')).j).includes('Geheim'));
  a.equal((await req('/api/hold', { d: tag2, s: 780, svc: 'herren' }, { from: '10.4.0.1' })).s, 409);
  const v2 = await verwaltung();
  await gut(op('awayDel', { away: v2.cfg.away[0].id }));
  // Kalender-Abo
  a.match((await req(new URL(v2.abo).pathname)).j, /Frau Telefon/);
  a.equal((await req('/kalender/abcdefghijklmnopqrstuvwxyz.ics')).s, 404);

  // Neustart: alles noch da
  const vorher = JSON.stringify((await verwaltung()).rows);
  await runter();
  await hoch('zweiterCode-0123456789');
  a.equal(JSON.stringify((await verwaltung()).rows), vorher, 'Daten überstehen den Neustart');
  const neu = await gut(req('/api/start', { code: 'zweiterCode-0123456789', password: 'neues-passwort' }));
  a(neu.ok);
  a.equal((await req('/api/admin', null, { admin: true })).s, 401, 'alte Anmeldung ungültig');
  const li = await req('/api/login', { password: 'neues-passwort' });
  a.equal(li.s, 200);
  cookie = li.h.get('set-cookie').split(';')[0];
  {
    const neu = cookie;
    cookie = 'frueher_' + neu;
    a.equal((await req('/api/admin', null, { admin: true })).s, 200, 'Anmeldung aus älteren Versionen gilt weiter');
    cookie = neu;
  }

  // Alles absagen, Platz für die nächsten Prüfungen
  for (const r of (await verwaltung()).rows) if (['ok', 'req'].includes(r.st)) await gut(op('cancel', { id: r.id }));
  // E-Mail
  a.equal((await op('secret', { name: 'resend', value: 'quatschquatsch' })).s, 400);
  await gut(op('secret', { name: 'resend', value: 're_testtesttest' }));
  await gut(op('cfg', { set: { mail: { from: 'termine@test.at' } } }));
  a.equal((await gut(op('mailTest'))).eigene, true);
  {
    const h = JSON.parse(post.find(p => p.path === '/emails').body).html;
    a.match(h, /prefers-color-scheme:dark/);
    a.match(h, /class="box/);
    a(!/undefined|\{\w+\}|NaN/.test(h.replace(/<style>.*?<\/style>/s, '')), h);
  }
  v = await verwaltung();
  a.equal(v.on.mail, true);
  a(!JSON.stringify(v).includes('re_test'), 'Schlüssel kommt nie zurück');
  a.equal(
    (await req('/api/book', kunde(60, tag, 540, { via: 'mail', email: 'quatsch' }), { from: '10.5.0.1' })).s,
    400,
  );
  const m = await gut(
    req('/api/book', kunde(60, tag, 540, { via: 'mail', email: 'kunde@test.at' }), { from: '10.5.0.1' }),
  );
  a.equal(m.st, 'verify');
  a.equal(m.token, null, 'geheimer Link nur per E-Mail');
  const brief = () => post.find(p => p.path === '/emails' && p.body.includes('bestätige'));
  await bis(brief);
  m.token = brief().body.match(/#t=([\w-]+)/)[1];
  a((await verwaltung()).rows.find(x => x.token === m.token));
  a.equal((await gut(req(`/api/t/${m.token}`))).st, 'verify', 'nur öffnen bestätigt nicht');
  a.equal((await gut(req(`/api/t/${m.token}/confirm`, {}))).st, 'ok');
  await bis(() =>
    post.some(
      p =>
        p.path === '/emails' && p.body.includes('termin.ics') && p.body.includes(m.token) && p.head['idempotency-key'],
    ),
  );
  fehler.resend = 422;
  b = (await verwaltung()).rows.find(x => x.token === m.token);
  await gut(op('move', { id: b.id, d: tag, s: 660 }));
  await bis(async () => (await verwaltung()).rows.find(x => x.id === b.id).err);
  a.equal((await verwaltung()).rows.find(x => x.id === b.id).msg.verschoben, 'offen');
  delete fehler.resend;

  // Anzahlung
  await gut(op('secret', { name: 'stripe', value: 'sk_test_abcdefgh' }));
  await gut(op('cfg', { set: { dep: { on: true, amount: 20 } } }));
  a.equal((await req('/api/book', kunde(70, tag, 540), { from: '10.6.0.1' })).s, 400);
  const ok = { ok1: true, ok2: true },
    p1 = await gut(req('/api/book', kunde(70, tag, 540, ok), { from: '10.6.0.1' }));
  a.equal(p1.st, 'pay');
  const sid = p1.url.split('/').pop();
  Object.assign(sessions[sid], { status: 'complete', payment_status: 'paid', payment_intent: 'pi_1' });
  const hook = async (s, key = 'whsec_test') => {
    const body = JSON.stringify({ type: 'checkout.session.completed', data: { object: s } }),
      t = Math.floor(Date.now() / 1000);
    return (
      await fetch(U + '/api/stripe', {
        method: 'POST',
        body,
        headers: { 'Stripe-Signature': `t=${t},v1=${createHmac('sha256', key).update(`${t}.${body}`).digest('hex')}` },
      })
    ).status;
  };
  a.equal(await hook(sessions[sid], 'falsch'), 400);
  a.equal(await hook(sessions[sid]), 200);
  a.equal(await hook(sessions[sid]), 200);
  a.equal((await gut(req(`/api/t/${p1.token}`))).st, 'ok');
  const g = await gut(req(`/api/t/${p1.token}/cancel`, { how: 'voucher' }));
  a.equal(g.end.how, 'voucher');
  const p2 = await gut(
    req('/api/book', kunde(71, tag, 540, { ...ok, pay: 'voucher', code: g.end.code }), { from: '10.6.0.2' }),
  );
  a.equal(p2.st, 'ok');
  a.equal(
    (await req('/api/book', kunde(72, tag, 780, { ...ok, pay: 'voucher', code: g.end.code }), { from: '10.6.0.3' })).s,
    400,
    'Gutschein gilt einmal',
  );
  const p3 = await gut(req('/api/book', kunde(73, tag, 840, ok), { from: '10.6.0.4' })),
    s3 = p3.url.split('/').pop();
  Object.assign(sessions[s3], { status: 'complete', payment_status: 'paid', payment_intent: 'pi_3' });
  a.equal((await gut(req(`/api/t/${p3.token}`))).st, 'ok', 'ohne Webhook beim Zurückkommen');
  await gut(req(`/api/t/${p3.token}/cancel`, { how: 'money' }));
  await bis(() => post.some(p => p.path === '/v1/refunds' && p.body.includes('pi_3')));
  await gut(op('cfg', { set: { dep: { on: false, amount: 20 } } }));

  // Automatisches WhatsApp
  await gut(op('secret', { name: 'wa', value: 'EAAtesttesttest' }));
  await gut(op('cfg', { set: { wa: { phoneId: '12345678', wabaId: '87654321' } } }));
  a.equal((await op('cfg', { set: { wa: { on: true } } })).s, 400);
  await gut(op('waTemplates'));
  const an = post
    .filter(p => p.path.endsWith('/message_templates') && p.method === 'POST')
    .map(p => JSON.parse(p.body));
  a.equal(an.length, 16);
  vorlagen = an.map(x => ({ name: x.name, language: x.language, status: 'APPROVED' }));
  a.equal((await gut(op('waCheck'))).ok, 16);
  await gut(op('cfg', { set: { wa: { on: true } } }));
  await gut(req('/api/book', kunde(80, tag2, 600, { lang: 'tr' }), { from: '10.7.0.1' }));
  await bis(() => post.some(p => p.path.endsWith('/12345678/messages') && p.body.includes('termin_bestaetigen_tr_')));
  // Geänderter Text braucht eine neue Freigabe
  a.equal((await verwaltung()).on.wa, true);
  await gut(
    op('spracheText', {
      code: 'tr',
      key: 'nachricht.steht.text',
      text: 'Selam {name}, {betrieb}: {wann}, {leistung}.',
    }),
  );
  a.equal((await verwaltung()).on.wa, false);
  await gut(op('spracheText', { code: 'tr', key: 'nachricht.steht.text', text: '' }));
  a.equal((await verwaltung()).on.wa, true);
  await gut(op('cfg', { set: { wa: { on: false } } }));

  // Sprachpakete
  const sp = async (c, h) => (await fetch(`${U}/api/sprache/${c}`, { headers: h || {} })).json();
  a.equal((await sp('auto', { 'Accept-Language': 'tr-TR,tr;q=0.9' })).code, 'tr');
  a.equal((await sp('auto', { 'Accept-Language': 'fr' })).code, 'de');
  a.equal((await sp('tr')).texte['inhalt.leistung.bart'], 'Sakal');
  const pl = (await gut(req('/api/admin/sprache/de', null, { admin: true }))).md
    .replace('code: de', 'code: pl')
    .replace('name: Deutsch', 'name: Polski')
    .replace('flagge: at', 'flagge: pl')
    .replace('- app.weiter: Weiter', '- app.weiter: Dalej')
    .replace('- app.leeren: Leeren\n', '')
    .replace('Termin bei {betrieb}\n', 'Wizyta\n');
  const pr = await gut(op('sprache', { md: 'Gerne!\n```markdown\n' + pl + '\n- quatsch.x: y\n```', probe: true }));
  a.deepEqual(
    [pr.code, pr.fehlt, pr.unbekannt, pr.falsch, pr.da],
    ['pl', ['app.leeren'], ['quatsch.x'], ['start.titel'], false],
  );
  a.equal((await op('sprache', { md: 'Hallo' })).s, 400);
  await gut(op('sprache', { md: pl }));
  await gut(op('cfg', { set: { sprachen: { std: 'de', an: ['tr', 'pl'] } } }));
  let poln = await sp('pl');
  a.equal(poln.texte['app.weiter'], 'Dalej');
  a.equal(poln.texte['app.leeren'], 'Leeren');
  a.equal((await op('spracheText', { code: 'pl', key: 'start.titel', text: 'Cześć' })).s, 400);
  a.equal((await op('spracheWeg', { code: 'pl' })).s, 400);
  // Alle mitgelieferten Sprachen sind vollständig, mit denselben Platzhaltern. Kroatisch und Serbisch bekommen das gemeinsame Paket.
  const pakete = ['en', 'tr', 'es', 'fr', 'bs', 'ro', 'hu', 'it'],
    zuvor = (await verwaltung()).cfg.sprachen;
  for (const code of pakete) {
    const md = (await gut(req('/api/admin/sprache/' + code, null, { admin: true }))).md,
      q = await gut(op('sprache', { md, probe: true }));
    a.deepEqual([q.code, q.fehlt, q.unbekannt, q.falsch, q.da], [code, [], [], [], true]);
  }
  await gut(op('cfg', { set: { sprachen: { std: 'de', an: pakete } } }));
  for (const [h, code] of [
    ['hr-HR,hr;q=0.9', 'bs'],
    ['sr-Latn-RS', 'bs'],
    ['bs', 'bs'],
    ['fr-CH', 'fr'],
    ['pl', 'de'],
    ['de-AT,hr;q=0.5', 'de'],
  ])
    a.equal((await sp('auto', { 'Accept-Language': h })).code, code, h);
  a.equal((await sp('hu')).texte['app.weiter'], 'Tovább');
  await gut(op('cfg', { set: { sprachen: zuvor } }));
  // Umbenannte Leistung: alte Übersetzung gilt nicht mehr
  const cf = (await verwaltung()).cfg;
  await gut(
    op('cfg', { set: { services: cf.services.map(x => (x.id === 'bart' ? { ...x, name: 'Bart deluxe' } : x)) } }),
  );
  a.equal((await sp('tr')).texte['inhalt.leistung.bart'], 'Bart deluxe');

  // Verwaltung und Einrichtungsskript nennen dieselbe Version wie package.json
  {
    const soll = JSON.parse(readFileSync('package.json', 'utf8')).version;
    a.equal((await verwaltung()).version, soll);
    a.equal((await gut(req('/api/version'))).version, soll);
  }
  // Andere Branche: eigene Dauer, Puffer, Adresse, Fragen, Produkte, mehrere Plätze, Logo
  await gut(op('branche', { branche: 'handwerk' }));
  for (const leerPreis of [null, '', '   ', false, true, [], [5], {}]) {
    const r = await op('cfg', { set: { produkte: { an: true, liste: [{ name: 'Steckdose', price: leerPreis }] } } });
    a.equal(r.s, 400, `leerer oder ungültiger Artikelpreis (${JSON.stringify(leerPreis)}) muss abgelehnt werden`);
  }
  await gut(
    op('cfg', {
      set: {
        produkte: { an: true, liste: [{ name: 'Steckdose', price: 12.5, icon: 'plug' }] },
        look: { design: 'govuk', farbe: '#1D70B8' },
        land: 'DE',
      },
    }),
  );
  const hw = (await req('/api/state')).j,
    pid = hw.produkte[0].id;
  a.equal(hw.look.design, 'govuk');
  a.equal(hw.sprachen[0].flagge, 'de');
  const tag3 = [8, 9, 10, 11, 12, 13].map(i => T.add(tag, i)).find(d => T.hours(d) && T.wd(d) < 6 && T.wd(d) > 0);
  const hk = x => ({ ...kunde(90, tag3, 480, x), svc: 'stoerung' }),
    von = { from: '10.8.0.1' };
  a.equal((await req('/api/book', hk({}), von)).j.key, 'fehler.adresse');
  a.equal((await req('/api/book', hk({ adr: 'Marktplatz 1, Dornbirn' }), von)).j.field, 'f_anliegen');
  a.equal(
    (await req('/api/book', { ...hk({ adr: 'Marktplatz 1', felder: { anliegen: 'x' } }), s: 675 }, von)).s,
    409,
    'reicht in die Pause',
  );
  const hb = await gut(
      req(
        '/api/book',
        hk({ adr: 'Marktplatz 1, Dornbirn', felder: { anliegen: 'Kein Strom' }, prod: { [pid]: 2 } }),
        von,
      ),
    ),
    he = (await verwaltung()).rows.find(x => x.token === hb.token);
  a.deepEqual(
    [he.dur, he.puf, he.adr, he.felder[0].wert, he.prod[0].n, he.phone],
    [60, 30, 'Marktplatz 1, Dornbirn', 'Kein Strom', 2, '06641234590'],
  );
  a.equal(
    (
      await req(
        '/api/book',
        { ...hk({ adr: 'Marktplatz 1', felder: { anliegen: 'x' } }), s: 555, phone: '01511234567' },
        { from: '10.8.0.2' },
      )
    ).s,
    409,
    'Anfahrt gesperrt',
  );
  a.match((await req(new URL((await verwaltung()).abo).pathname)).j, /LOCATION:Marktplatz 1/);
  await gut(op('cfg', { set: { plaetze: 2 } }));
  a.equal((await op('add', { d: tag3, s: 480, svc: 'montage', name: 'Zweiter' })).s, 200);
  a.equal((await op('add', { d: tag3, s: 480, svc: 'montage', name: 'Dritter' })).s, 409);
  // Slotlänge und Sicherheit: 15 Minuten mit -20 % werden als 12 verplant, gebuchte Termine bleiben gleich
  await gut(op('branche', { branche: 'arzt' }));
  a.equal((await req('/api/state')).j.look.farbe, '#1d70b8', 'eine andere Vorlage lässt die eigene Farbe stehen');
  await gut(op('cfg', { set: { sicher: -20 } }));
  a.equal((await req('/api/state')).j.services.find(x => x.id === 'kontrolle').plan, 12);
  a((await verwaltung()).rows.find(x => x.token === hb.token).plan === 90);
  const tag4 = [15, 16, 17, 18].map(i => T.add(tag, i)).find(d => T.hours(d) && T.wd(d) < 6 && T.wd(d) > 0),
    ak = (n, s) =>
      req('/api/book', { ...kunde(n, tag4, s, { felder: { neu: 1 } }), svc: 'kontrolle' }, { from: `10.8.1.${n}` });
  a.equal((await ak(91, 480)).s, 200);
  a.equal((await ak(92, 490)).s, 409);
  a.equal((await ak(93, 492)).s, 200);
  a.equal((await op('cfg', { set: { sicher: -60 } })).s, 400);
  await gut(op('branche', { branche: 'handwerk' }));
  // Bild zu einem Angebot: speichern, ausliefern, beim Ändern behalten, mit dem Angebot löschen
  {
    const jpg = n => 'data:image/jpeg;base64,' + Buffer.from(n).toString('base64'),
      dienste = async () => (await verwaltung()).cfg.services,
      vorher = await dienste(),
      [erste, ...rest] = vorher,
      url = '/api/bild/' + erste.id,
      sichern = services => op('cfg', { set: { services } });
    a.equal((await fetch(U + url)).status, 404);
    a.equal(
      (await sichern([{ ...erste, bildNeu: { gross: 'data:image/svg+xml;base64,AAAA', klein: jpg('k') } }, ...rest])).s,
      400,
    );
    a.equal(
      (await sichern([{ ...erste, bildNeu: { gross: jpg('g'.repeat(310000)), klein: jpg('k') } }, ...rest])).s,
      400,
    );
    a.equal((await fetch(U + url)).status, 404, 'abgelehnte Bilder werden nicht gespeichert');
    a.ok(!(await gut(sichern([{ ...erste, bild: 5 }, ...rest]))).error);
    a.equal((await dienste())[0].bild, undefined, 'ohne Bild kein Stand');
    await gut(sichern([{ ...erste, bildNeu: { gross: jpg('gross'), klein: jpg('klein') } }, ...rest]));
    const neu = await dienste();
    a.ok(neu[0].bild);
    a.equal(neu[0].bildNeu, undefined);
    a.equal((await gut(req('/api/state'))).services.find(s => s.id === erste.id).bild, neu[0].bild);
    const r = await fetch(U + url);
    a.equal(r.headers.get('content-type'), 'image/jpeg');
    a.match(r.headers.get('cache-control'), /max-age=31536000/);
    a.equal(await r.text(), 'gross');
    a.equal(await (await fetch(U + url + '?k=1')).text(), 'klein');
    await gut(sichern(neu.map((s, i) => (i ? s : { ...s, info: 'Mit Bild' }))));
    a.equal((await dienste())[0].bild, neu[0].bild);
    a.equal((await fetch(U + url)).status, 200);
    await gut(sichern(rest));
    a.equal((await fetch(U + url)).status, 404, 'mit dem Angebot verschwindet das Bild');
    await gut(sichern(vorher));
  }
  a.equal((await op('logo', { daten: 'data:image/svg+xml;base64,AAAA' })).s, 400);
  await gut(op('logo', { daten: 'data:image/png;base64,iVBORw0KGgo=' }));
  // Titelbild, Porträt und Text für Designs mit eigenem Auftakt
  a.equal((await op('foto', { art: 'cfg', daten: 'data:image/png;base64,iVBORw0KGgo=' })).s, 400);
  a.equal((await op('foto', { art: 'titel', daten: 'data:image/svg+xml;base64,AAAA' })).s, 400);
  a.equal((await fetch(U + '/api/foto/titel')).status, 404);
  for (const art of ['titel', 'portrait']) await gut(op('foto', { art, daten: 'data:image/png;base64,iVBORw0KGgo=' }));
  await gut(op('cfg', { set: { look: { titelPos: 170 }, salon: { ueber: 'x'.repeat(600) } } }));
  {
    const s = (await req('/api/state')).j;
    a.ok(s.look.titel && s.look.portrait && s.look.logo);
    a.equal(s.look.titelPos, 100);
    a.equal(s.salon.ueber.length, 500);
    a.equal((await req('/api/sprache/' + s.sprache)).j.texte['inhalt.ueber'].length, 500);
  }
  a.equal((await fetch(U + '/api/foto/titel')).headers.get('content-type'), 'image/png');
  await gut(op('foto', { art: 'titel' }));
  a.equal((await fetch(U + '/api/foto/titel')).status, 404);
  a.equal((await req('/api/state')).j.look.titel, 0);
  await gut(op('cfg', { set: { salon: { ueber: '' } } }));
  a.equal((await fetch(U + '/api/logo')).headers.get('content-type'), 'image/png');

  // Eigene Zeiten: frei wählbar, mehrere Tage, wiederholt. Kunden sehen nur „belegt“, nie den Grund.
  {
    let mo = T.add(tag, 21);
    while (T.wd(mo) !== 1 || !T.hours(mo)) mo = T.add(mo, 1);
    const eigene = async () => (await verwaltung()).rows.filter(x => x.src === 'priv'),
      vorher = (await eigene()).length;
    const kd = await gut(op('add', { d: mo, s: 600, svc: 'angebot', name: 'Bleibt Stehen' }));
    const z1 = await gut(op('block', { from: mo, to: mo, s: 595, e: 737, titel: 'Zahnarzt geheim' }));
    a.equal(z1.anzahl, 1);
    a(
      (await verwaltung()).rows.some(x => x.id === kd.id && x.st === 'ok'),
      'Kundentermin bleibt',
    );
    const offen = await req('/api/state');
    a(!JSON.stringify(offen.j).includes('geheim'));
    a(offen.j.busy.some(x => x[0] === mo && x[1] === 595 && x[2] === 142));
    a.equal((await req('/api/hold', { d: mo, s: 660, svc: 'angebot' }, { from: '10.8.2.1' })).s, 409);
    const zb = (await eigene()).find(x => x.name === 'Zahnarzt geheim');
    await gut(op('block', { id: zb.id, from: mo, s: 1140, e: 1200, titel: 'Abend' }));
    a.deepEqual([(await verwaltung()).rows.find(x => x.id === zb.id)].map(x => [x.s, x.dur, x.name])[0], [
      1140,
      60,
      'Abend',
    ]);
    const zu2 = await gut(op('blockWeg', { id: zb.id }));
    a.equal((await eigene()).filter(x => T.active(x)).length, vorher);
    await gut(op('undo', { undo: zu2.undo }));
    a.equal((await eigene()).filter(x => T.active(x)).length, vorher + 1);
    const reihe = await gut(op('block', { from: mo, to: T.add(mo, 6), s: 780, e: 840, wdh: 2, monate: 3 })),
      tageOffen = [0, 1, 2, 3, 4, 5, 6].filter(i => T.OPEN[T.wd(T.add(mo, i))]).length;
    a.equal(reihe.anzahl, tageOffen * 7);
    const serie = (await eigene()).filter(x => x.serie).sort((x, y) => (x.d < y.d ? -1 : 1));
    await gut(op('blockWeg', { id: serie[1].id, alle: true }));
    a.equal((await eigene()).filter(x => x.serie && T.active(x)).length, 1);
    a.equal((await op('blockWeg', { id: kd.id })).s, 400);
    a.equal((await op('block', { from: T.add(tag, -40), s: 600, e: 660 })).s, 400);
    a.equal((await op('block', { from: mo, s: 660, e: 600 })).s, 400);
  }

  // Erinnerung für den nächsten offenen Tag und automatisches Löschen nach 30 Tagen
  const e = await gut(op('add', { d: tag, s: 900, svc: 'angebot', name: 'Erna Erinnerung', phone: '0664 7776655' }));
  await gut(op('mark', { id: e.id, kind: 'steht' }));
  let vortag = T.add(tag, -1);
  while (!T.hours(vortag)) vortag = T.add(vortag, -1);
  await gut(op('testTag', { d: vortag }));
  a.equal((await verwaltung()).rows.find(x => x.id === e.id).msg.erinnerung, 'offen');
  await gut(op('testTag', { d: T.add(tag, 30) }));
  a((await verwaltung()).rows.some(x => x.id === e.id));
  await gut(op('testTag', { d: T.add(tag, 31) }));
  a(!(await verwaltung()).rows.some(x => x.id === e.id), 'nach 30 Tagen gelöscht');

  // Absagen mit Folgetermin
  {
    await gut(op('branche', { branche: 'friseur' }));
    await gut(op('cfg', { set: { plaetze: 1, cancel: 48, prof: { max: 0 } } }));
    T.configure((await verwaltung()).cfg);
    const tage = [];
    for (let d = T.add(tag, 30); tage.length < 4; d = T.add(d, 1)) if (T.hours(d) && T.wd(d) < 6) tage.push(d);
    const [A, B, C] = tage,
      W = T.wien(Date.now()).d;
    let nr = 0;
    const z = async id => (await verwaltung()).rows.find(x => x.id === id),
      ich = (r, w, x) => req(`/api/t/${r.token}/${w}`, x),
      neu = async (d, s, x = {}) =>
        z(
          (
            await gut(
              op('add', {
                d,
                s,
                svc: 'herren',
                name: 'Mia ' + ++nr,
                phone: '0664 55500' + String(nr).padStart(2, '0'),
                ...x,
              }),
            )
          ).id,
        );
    const frei = async (d, s) => {
        const h = await req('/api/hold', { d, s, svc: 'herren' }, { from: `10.20.0.${++nr}` });
        if (h.j.hid) await req('/api/unhold', { hid: h.j.hid });
        return h.s === 200;
      },
      sperre = async d => (await verwaltung()).rows.filter(x => x.abs && x.d === d && T.active(x));
    // Vorschlag, Rückgängig, Zusage
    let k = await neu(A, 600),
      u = await gut(op('vorschlag', { id: k.id, d: B, s: 600 })),
      v = await z(k.id);
    a.deepEqual([v.st, v.d, v.s, v.alt, v.runde, v.msg.vorschlag], ['vor', B, 600, { d: A, s: 600 }, 1, 'offen']);
    a(!(await frei(A, 600)), 'alte Zeit gesperrt');
    a(!(await frei(B, 600)), 'neue Zeit gehalten');
    a.equal((await sperre(A)).length, 1);
    a.equal(v.until, T.toMs(B, 600) - 108e5, 'Frist läuft erst ab dem Öffnen');
    await gut(op('undo', { undo: u.undo }));
    v = await z(k.id);
    a.deepEqual([v.st, v.d, v.s, v.alt], ['ok', A, 600, undefined]);
    a.equal((await sperre(A)).length, 0);
    a(await frei(B, 600));
    u = await gut(op('vorschlag', { id: k.id, d: B, s: 600 }));
    await gut(op('mark', { id: k.id, kind: 'vorschlag' }));
    v = await z(k.id);
    a.equal(v.msg.vorschlag, 'auf');
    a(Math.abs(v.until - Date.now() - 48 * 36e5) < 16 * 6e4);
    let q = await gut(req('/api/t/' + k.token));
    a.deepEqual([q.st, q.alt.s, q.late, q.until], ['vor', 600, false, v.until]);
    a.match((await req(new URL((await verwaltung()).abo).pathname)).j, /noch offen/);
    // Der Betrieb ändert den Vorschlag, der Kunde tippt noch auf den alten
    await gut(op('vorschlag', { id: k.id, d: B, s: 720 }));
    a.equal((await ich(k, 'zusagen', { d: B, s: 600 })).j.key, 'fehler.vorschlag');
    a.equal((await sperre(A)).length, 1);
    a.equal((await z(k.id)).runde, 1);
    const undo = (await gut(op('mark', { id: k.id, kind: 'vorschlag' }))).undo;
    q = await gut(ich(k, 'zusagen', { d: B, s: 720 }));
    a.deepEqual([q.st, q.d, q.s], ['ok', B, 720]);
    a.equal((await ich(k, 'zusagen', { d: B, s: 720 })).s, 200, 'zweimal getippt');
    a.equal((await op('undo', { undo })).s, 409, 'nach der Zusage kein Rückgängig');
    v = await z(k.id);
    a.deepEqual([v.news, v.alt, v.until, v.kulant], ['zugesagt', undefined, null, false]);
    a(!(await frei(A, 600)), 'bleibt gesperrt');
    // Andere Zeit, belegte Zeit, gesperrte alte Zeit
    k = await neu(A, 780);
    await gut(op('vorschlag', { id: k.id, d: B, s: 840 }));
    a.equal((await ich(k, 'waehlen', { d: B, s: 720 })).s, 409);
    a.equal((await ich(k, 'waehlen', { d: A, s: 780 })).s, 409);
    a.equal((await gut(ich(k, 'waehlen', { d: C, s: 600 }))).st, 'ok');
    a(await frei(B, 840), 'Vorschlag wieder frei');
    a.equal((await z(k.id)).news, 'gewaehlt');
    // Kein neuer Termin: altes Datum zählt wieder
    k = await neu(A, 900);
    await gut(op('vorschlag', { id: k.id, d: B, s: 900 }));
    q = await gut(ich(k, 'cancel', {}));
    a.equal(q.st, 'off');
    a.equal(q.wahl, false);
    v = await z(k.id);
    a.deepEqual([v.d, v.s, v.news], [A, 900, 'ohne']);
    a.equal((await ich(k, 'waehlen', { d: B, s: 900 })).s, 409);
    // Frist vorbei: der Link gilt weiter
    k = await neu(A, 960);
    await gut(op('vorschlag', { id: k.id, d: B, s: 960, sperren: false }));
    a(await frei(A, 960), 'auf Wunsch frei');
    await gut(op('mark', { id: k.id, kind: 'vorschlag' }));
    await gut(op('testFrist', { id: k.id }));
    v = await z(k.id);
    a.deepEqual([v.st, v.d, v.news, v.msg.absage], ['off', A, 'still', undefined]);
    a(await frei(B, 960));
    a.equal((await gut(req('/api/t/' + k.token))).wahl, true);
    a.equal((await gut(ich(k, 'zusagen', { d: B, s: 960 }))).st, 'ok', 'kurz nach der Frist');
    // Frist vorbei, aber nie geschrieben: die Absage steht noch an
    k = await neu(C, 780);
    await gut(op('vorschlag', { id: k.id, d: C, s: 900 }));
    await gut(op('testFrist', { id: k.id }));
    v = await z(k.id);
    a.deepEqual([v.st, v.msg.absage, v.news], ['off', 'offen', '']);
    // Überschneidung: nur der Rest der alten Zeit bleibt zu. Danach doch wieder die alte Zeit.
    k = await neu(C, 1020 - 120);
    const plan = T.span(k);
    await gut(op('vorschlag', { id: k.id, d: C, s: 930 }));
    a.deepEqual(
      (await sperre(C)).filter(x => x.s === 900).map(x => x.dur),
      [30],
    );
    await gut(op('vorschlag', { id: k.id, d: C, s: 900 }));
    a.equal((await sperre(C)).filter(x => x.s >= 900).length, 0);
    a(plan > 30);
    // Am Telefon geklärt, aus einem offenen Vorschlag und direkt
    await gut(op('move', { id: k.id, d: C, s: 900 }));
    v = await z(k.id);
    a.deepEqual([v.st, v.alt, v.msg.steht], ['ok', undefined, 'offen']);
    await gut(op('move', { id: k.id, d: B, s: 840, tel: true, sperren: true }));
    a((await sperre(C)).some(x => x.s === 900));
    v = await z(k.id);
    a.deepEqual([v.msg.verschoben, v.msg.steht], ['weg', undefined], 'am Telefon geklärt braucht keine Nachricht');
    {
      let F = T.add(tage[3], 1);
      while (!T.hours(F) || T.wd(F) >= 6) F = T.add(F, 1);
      k = await neu(F, 600);
      await gut(op('vorschlag', { id: k.id, d: F, s: 720, sperren: false }));
      await gut(op('move', { id: k.id, d: F, s: 720, tel: true }));
      a.equal((await z(k.id)).msg.steht, 'weg', 'am Telefon zugesagt');
      await gut(op('cancel', { id: k.id }));
      // Eingetragen, dann verschoben: nur eine Nachricht offen. Geklärt räumt alles auf, auch die neue Dauer, und lässt sich zurücknehmen.
      k = await neu(F, 960, { phone: '+43 664 5550199' });
      a.equal(k.msg.steht, 'offen');
      await gut(op('move', { id: k.id, d: F, s: 900 }));
      v = await z(k.id);
      a.deepEqual([v.msg.steht, v.msg.verschoben], [undefined, 'offen']);
      await gut(op('dauer', { id: k.id, dur: v.dur + 10 }));
      const klar = await gut(op('mark', { id: k.id, kind: 'verschoben', how: 'weg' }));
      v = await z(k.id);
      a.deepEqual([v.st, v.msg.verschoben, v.msg.laenger, v.msg.erinnerung], ['ok', 'weg', 'weg', undefined]);
      await gut(op('undo', { undo: klar.undo }));
      a.deepEqual([(await z(k.id)).msg.verschoben, (await z(k.id)).msg.laenger], ['offen', 'offen']);
      await gut(op('cancel', { id: k.id }));
      k = await neu(F, 960, { phone: '+43 1 5551234' });
      a.equal(k.msg.steht, 'weg', 'ans Festnetz geht nichts');
      await gut(op('cancel', { id: k.id }));
    }
    // Ohne Vorschlag: Kunde wählt über seinen Link selbst
    k = await neu(C, 1020 - 60 * 6);
    await gut(op('cancel', { id: k.id, sperren: true }));
    a(!(await frei(C, 660)));
    a.equal((await z(k.id)).msg.absage, 'offen');
    const spaeter = tage[3];
    a.equal((await gut(ich(k, 'waehlen', { d: spaeter, s: 600 }))).st, 'ok');
    a.equal((await z(k.id)).msg.absage, undefined);
    // Ohne Nummer nur am Telefon, zu knapp gar nicht, belegt nicht
    k = await neu(spaeter, 780, { phone: '' });
    a.equal((await op('vorschlag', { id: k.id, d: spaeter, s: 900 })).s, 400);
    k = await neu(spaeter, 840);
    a.equal((await op('vorschlag', { id: k.id, d: spaeter, s: 600 })).s, 409);
    a.equal((await op('vorschlag', { id: k.id, d: W, s: 600 })).s >= 400, true);
    a.equal((await z(k.id)).st, 'ok');
    // Anzahlung zieht mit, geht bei Schweigen zurück, danach geht es ohne weiter. Nie automatisch doppelt.
    await gut(op('cfg', { set: { dep: { on: true, amount: 20 } } }));
    const zahle = async (n, d, s) => {
        const r = await gut(req('/api/book', kunde(n, d, s, { ok1: true, ok2: true }), { from: `10.21.0.${n}` })),
          id = r.url.split('/').pop();
        Object.assign(sessions[id], { status: 'complete', payment_status: 'paid', payment_intent: 'pi_f' + n });
        await gut(req('/api/t/' + r.token));
        return (await verwaltung()).rows.find(x => x.token === r.token);
      },
      rueck = n => post.filter(p => p.path === '/v1/refunds' && p.body.includes('pi_f' + n)).length;
    const E = T.add(spaeter, 1),
      tg = [0, 1, 2, 3, 4, 5].map(i => T.add(E, i)).filter(d => T.hours(d) && T.wd(d) < 6),
      [F, G] = tg;
    k = await zahle(71, F, 600);
    await gut(op('vorschlag', { id: k.id, d: G, s: 600 }));
    q = await gut(ich(k, 'zusagen', { d: G, s: 600 }));
    a.deepEqual([q.st, q.pay, q.amount], ['ok', 'card', 20]);
    a.equal(rueck(71), 0);
    k = await zahle(72, F, 780);
    await gut(op('vorschlag', { id: k.id, d: G, s: 780 }));
    q = await gut(ich(k, 'cancel', { how: 'voucher' }));
    a.match(q.end.code, /^GS-/);
    a.equal(rueck(72), 0);
    k = await zahle(73, F, 840);
    await gut(op('vorschlag', { id: k.id, d: G, s: 840 }));
    await gut(op('mark', { id: k.id, kind: 'vorschlag' }));
    await gut(op('testFrist', { id: k.id }));
    await bis(() => rueck(73));
    a.equal((await z(k.id)).msg.absage, 'offen', 'erfährt von der Rückzahlung');
    q = await gut(ich(k, 'waehlen', { d: G, s: 840 }));
    a.deepEqual([q.st, q.pay], ['ok', null]);
    await gut(ich(k, 'cancel', {}));
    a.equal(rueck(73), 1);
    const gs = q => q.end.code;
    {
      k = await zahle(75, F, 540);
      await gut(op('vorschlag', { id: k.id, d: G, s: 720 }));
      const code = gs(await gut(ich(k, 'cancel', { how: 'voucher' }))),
        g2 = await gut(
          req('/api/book', kunde(76, F, 720, { ok1: true, ok2: true, pay: 'voucher', code }), { from: '10.21.2.1' }),
        );
      k = (await verwaltung()).rows.find(x => x.token === g2.token);
      await gut(op('vorschlag', { id: k.id, d: G, s: 720 }));
      await gut(op('testFrist', { id: k.id }));
      q = await gut(req('/api/t/' + k.token));
      const neuer = q.end.code;
      a.match(neuer, /^GS-/);
      a.notEqual(neuer, code);
      q = await gut(ich(k, 'waehlen', { d: G, s: 720 }));
      a.deepEqual([q.gut.code, q.gut.wert, q.pay], [neuer, 20, null], 'neuer Gutschein bleibt sichtbar');
    }
    await gut(op('cfg', { set: { dep: { on: false, amount: 20 } } }));
    // Automatisch per E-Mail: Frist läuft sofort, Text nennt beide Zeiten, kein Rückgängig
    const em = await gut(
      req('/api/book', kunde(74, F, 960, { via: 'mail', email: 'mia@test.at' }), { from: '10.21.1.1' }),
    );
    a.equal(em.st, 'verify');
    k = (await verwaltung()).rows.find(x => x.email === 'mia@test.at');
    await gut(ich(k, 'confirm', {}));
    u = await gut(op('vorschlag', { id: k.id, d: G, s: 960 }));
    a.equal(u.undo, null);
    const brief = () =>
      post.find(p => p.path === '/emails' && p.body.includes('mia@test.at') && p.body.includes('verlegen'));
    await bis(brief);
    a(brief().body.includes(k.token) && !/\{\w+\}/.test(JSON.parse(brief().body).text), JSON.parse(brief().body).text);
    v = await z(k.id);
    a.equal(v.msg.vorschlag, 'auto');
    a(v.until - Date.now() <= 48 * 36e5);
    // Kurz vor dem Termin: kostenlos absagen bleibt möglich
    let nah = T.add(W, 1);
    while (!T.hours(nah)) nah = T.add(nah, 1);
    await gut(op('cfg', { set: { cancel: 72 } }));
    if (T.toMs(nah, 960) - Date.now() < 72 * 36e5) {
      k = await neu(F, 900);
      await gut(op('vorschlag', { id: k.id, d: nah, s: 960 }));
      q = await gut(ich(k, 'zusagen', { d: nah, s: 960 }));
      a.equal(q.late, false);
    }
    await gut(op('cfg', { set: { cancel: 48 } }));
    // Freigabe von Meta fehlt nur für die neue Vorlage: der Rest läuft weiter
    await gut(
      op('cfg', {
        set: {
          salon: { ...(await verwaltung()).cfg.salon, name: 'Salon Test' },
          services: (await verwaltung()).cfg.services,
        },
      }),
    );
    await gut(op('waTemplates'));
    const alle = post
      .filter(p => p.path.endsWith('/message_templates') && p.method === 'POST')
      .map(p => JSON.parse(p.body));
    vorlagen = alle
      .filter(x => !x.name.includes('_vorschlag_'))
      .map(x => ({ name: x.name, language: x.language, status: 'APPROVED' }));
    await gut(op('waCheck'));
    await gut(op('cfg', { set: { wa: { on: true } } }));
    let on = (await verwaltung()).on;
    a.equal(on.wa, true);
    a(!on.waFrei.includes('vorschlag') && on.waFrei.includes('steht'));
    k = await neu(F, 660);
    await gut(op('vorschlag', { id: k.id, d: G, s: 660 }));
    a.equal((await z(k.id)).msg.vorschlag, 'offen');
    await gut(op('cfg', { set: { wa: { on: false } } }));
  }

  // Beliebige Dauer und verlängern: nie in belegte Zeit, der Kunde erfährt es
  {
    let d = T.add(tag, 43);
    while (!T.hours(d) || T.wd(d) > 5) d = T.add(d, 1);
    let nr = 0;
    const z = async id => (await verwaltung()).rows.find(x => x.id === id),
      neu = async (s, dur, x = {}) =>
        z(
          (
            await gut(
              op('add', {
                d,
                s,
                svc: 'herren',
                dur,
                name: 'Lena ' + ++nr,
                phone: '0664 77700' + String(nr).padStart(2, '0'),
                ...x,
              }),
            )
          ).id,
        ),
      ruf = (s, x = {}) => req('/api/hold', { d, s, svc: 'herren' }, { from: `10.40.0.${++nr}`, ...x });
    const [auf, zu] = T.OPEN[T.wd(d)];
    a.equal((await op('add', { d, s: auf, svc: 'herren', dur: 7 })).s, 400);
    a.equal((await op('add', { d, s: auf, svc: 'herren', dur: 1445 })).s, 400);
    let k = await neu(auf, 10),
      w = await neu(auf + 60, 135),
      f;
    a.deepEqual([w.dur, T.span(w)], [135, 135]);
    await gut(op('mark', { id: k.id, kind: 'steht' }));
    // 10 auf 30, Nachricht zum Selberschicken, Rückgängig
    let u = await gut(op('dauer', { id: k.id, dur: 30 }));
    k = await z(k.id);
    a.deepEqual([k.dur, k.plan, k.bisher, k.dur0, k.s, k.seq, k.msg.laenger], [30, 30, 10, 10, auf, 1, 'offen']);
    a.equal((await ruf(auf + 15)).s, 409, 'neue Zeit ist zu');
    a.equal((await gut(req('/api/t/' + k.token))).dur, 30);
    a.match((await req(`/api/t/${k.token}/termin.ics`)).j, /SEQUENCE:1/);
    await gut(op('undo', { undo: u.undo }));
    k = await z(k.id);
    a.deepEqual([k.dur, k.msg.laenger], [10, undefined]);
    // Zweimal vor dem Schreiben: der Kunde rechnet noch mit 10. Zurück auf 10 heißt, es gibt nichts zu schreiben.
    await gut(op('dauer', { id: k.id, dur: 30 }));
    await gut(op('dauer', { id: k.id, dur: 45 }));
    a.equal((await z(k.id)).bisher, 10);
    await gut(op('dauer', { id: k.id, dur: 10 }));
    a.equal((await z(k.id)).msg.laenger, undefined);
    a.equal((await op('dauer', { id: k.id, dur: 5 })).s, 400);
    a.equal((await op('dauer', { id: k.id, dur: 10 })).s, 409);
    // Bis genau an den nächsten Termin, keine Minute weiter
    f = await op('dauer', { id: k.id, dur: 65 });
    a.equal(f.s, 409);
    a.match(f.j.error, /belegt: Lena 2/);
    a.equal((await z(k.id)).dur, 10, 'nichts geändert');
    await gut(op('dauer', { id: k.id, dur: 60 }));
    await gut(op('mark', { id: k.id, kind: 'laenger' }));
    a.equal((await z(k.id)).msg.laenger, 'auf');
    // Kunden buchen online: eine gehaltene Zeit sperrt, danach entscheidet, wer zuerst da ist
    const ende = auf + 60 + 135;
    let h = await ruf(ende);
    a.equal(h.s, 200);
    a(h.j.hid);
    f = await op('dauer', { id: w.id, dur: 150 });
    a.equal(f.s, 409);
    a.match(f.j.error, /bucht gerade/);
    await req('/api/unhold', { hid: h.j.hid });
    const [r1, r2] = await Promise.all([
      op('dauer', { id: w.id, dur: 150 }),
      req('/api/book', kunde(61, d, ende), { from: '10.41.0.1' }),
    ]);
    a.deepEqual([r1.s, r2.s].sort(), [200, 409], 'genau einer gewinnt');
    w = await z(w.id);
    const l = (await verwaltung()).rows.filter(x => x.d === d && T.active(x)).sort((x, y) => x.s - y.s);
    for (let i = 1; i < l.length; i++) a(l[i - 1].s + T.span(l[i - 1]) <= l[i].s, 'keine Überschneidung');
    // Vorgeschlagener Folgetermin und eigene Zeit sind auch belegt, über den Feierabend nur mit Ja
    const e = await neu(zu - 60, 30);
    await gut(op('block', { from: d, to: d, s: zu - 15, e: zu, titel: 'Arzt' }));
    a.equal((await op('dauer', { id: e.id, dur: 60, trotzdem: true })).s, 409);
    const priv = (await verwaltung()).rows.find(x => x.name === 'Arzt');
    a.equal((await op('dauer', { id: priv.id, dur: 60 })).s, 400);
    await gut(op('blockWeg', { id: priv.id }));
    f = await op('dauer', { id: e.id, dur: 90 });
    a.deepEqual([f.s, f.j.zu], [409, 'schluss']);
    await gut(op('dauer', { id: e.id, dur: 90, trotzdem: true }));
    a.equal((await z(e.id)).plan, 90);
    // Verschieben nimmt die neue Länge mit. Eine Anfrage muss erst bestätigt sein.
    let d3 = T.add(d, 1);
    while (!T.hours(d3) || T.wd(d3) > 5) d3 = T.add(d3, 1);
    await gut(op('move', { id: w.id, d: d3, s: T.OPEN[T.wd(d3)][0] }));
    a.equal((await z(w.id)).dur, w.dur);
    const q = await gut(req('/api/book', kunde(62, d3, T.OPEN[T.wd(d3)][1] - 120), { from: '10.41.0.2' }));
    a.equal((await op('dauer', { id: (await verwaltung()).rows.find(x => x.token === q.token).id, dur: 90 })).s, 409);
    // Per E-Mail automatisch, mit neuem Kalendereintrag und ohne Rückgängig
    let d4 = T.add(d3, 1);
    while (!T.hours(d4) || T.wd(d4) > 5) d4 = T.add(d4, 1);
    const s4 = T.OPEN[T.wd(d4)][0];
    await gut(req('/api/book', kunde(63, d4, s4, { via: 'mail', email: 'lang@test.at' }), { from: '10.41.0.3' }));
    k = (await verwaltung()).rows.find(x => x.email === 'lang@test.at');
    await gut(req(`/api/t/${k.token}/confirm`, {}));
    const dauer = k.dur + 65;
    u = await gut(op('dauer', { id: k.id, dur: dauer }));
    a.equal(u.undo, null);
    const mails = () =>
      post
        .filter(p => p.path === '/emails' && p.body.includes('lang@test.at') && p.body.includes('dauert jetzt'))
        .map(p => JSON.parse(p.body));
    await bis(() => mails().length);
    const m = mails()[0];
    a.match(m.subject, /Neue Dauer/);
    a(!/\{\w+\}|undefined/.test(m.text), m.text);
    a(m.text.includes(`bis ${T.hm(s4 + dauer)} Uhr`), m.text);
    const ics = Buffer.from(m.attachments[0].content, 'base64').toString();
    a(
      ics.includes(`UID:${k.id}@`) &&
        ics.includes('SEQUENCE:1') &&
        ics.includes('DTEND:' + new Date(T.toMs(d4, s4 + dauer)).toISOString().replace(/[-:]/g, '').slice(0, 15)),
      ics,
    );
    a.equal((await z(k.id)).msg.laenger, 'auto');
  }

  // Buchungsprofile: Standard, Ausnahmen je Tag, alle Termine zählen, der Betrieb darf immer mehr
  {
    const W = T.wien(Date.now()).d,
      set = x => op('cfg', { set: x }),
      cfg = async () => (await verwaltung()).cfg,
      halb = async d => (await req('/api/state')).j.halb[d],
      voll = new Set((await verwaltung()).rows.map(b => b.d)),
      tage = [];
    for (let d = T.add(W, 4); tage.length < 3; d = T.add(d, 1))
      if (T.hours(d) && T.wd(d) < 6 && !voll.has(d)) tage.push(d);
    const [A, B, C] = tage;
    let nr = 0;
    const buche = (d, s, x) => req('/api/book', kunde(40 + ++nr, d, s, x), { from: `10.50.0.${nr}` }),
      neu = (d, s) =>
        gut(op('add', { d, s, svc: 'herren', name: 'Pia ' + ++nr, phone: '0664 88800' + String(nr).padStart(2, '0') })),
      hat = async r => (await verwaltung()).rows.find(x => x.token === r.j.token);
    await gut(set({ services: (await cfg()).services.map(s => ({ ...s, dur: 60 })) }));
    a.deepEqual([(await cfg()).std, (await cfg()).profile.length, await halb(A)], ['offen', 4, undefined]);
    // Ein selbst eingetragener und ein online gebuchter Termin füllen den Nachmittag
    const u = await gut(op('profil', { from: A, to: A, profil: 'ruhig' }));
    await neu(A, 780);
    const r1 = await buche(A, 840);
    a.equal(r1.s, 200, JSON.stringify(r1.j));
    a.deepEqual(await halb(A), [0, 1]);
    a.equal(await halb(B), undefined);
    a.equal((await buche(A, 900)).s, 409, 'dritter am Nachmittag');
    a.equal((await req('/api/hold', { d: A, s: 900, svc: 'herren' }, { from: '10.50.1.1' })).s, 409);
    a.equal((await buche(A, 600)).s, 200, 'Vormittag bleibt offen');
    const st = JSON.stringify((await req('/api/state')).j);
    a(!/Ruhiger|"profile"|"tage"|"std"/.test(st), 'Kunden sehen keine Profile');
    // Zwei gleichzeitig um den letzten Platz an einem anderen Tag
    await gut(op('profil', { from: B, to: B, profil: 'ruhig' }));
    await neu(B, 780);
    a.deepEqual((await Promise.all([buche(B, 840), buche(B, 900)])).map(r => r.s).sort(), [200, 409]);
    // Verschieben durch den Kunden: im selben Nachmittag ja, in einen vollen nein
    const k1 = await hat(r1);
    await gut(op('confirm', { id: k1.id }));
    a.deepEqual((await gut(req('/api/t/' + k1.token))).halb, [0, 0]);
    a.equal((await req(`/api/t/${k1.token}/move`, { d: A, s: 900 })).s, 200);
    a.equal((await req(`/api/t/${k1.token}/move`, { d: B, s: 960 })).s, 409);
    // Der Betrieb darf immer mehr. Nach seiner Absage wählt der Kunde frei, aber nur, was das Profil zulässt. Einen Vorschlag nimmt er immer an.
    const k = await neu(C, 600),
      z = (await verwaltung()).rows.find(x => x.id === k.id);
    await gut(op('vorschlag', { id: k.id, d: A, s: 960 }));
    a.equal((await req(`/api/t/${z.token}/waehlen`, { d: B, s: 960 })).s, 409);
    a.equal((await req(`/api/t/${z.token}/zusagen`, { d: A, s: 960 })).s, 200);
    await neu(A, 840);
    // Rückgängig, ganze Woche, zurück zum Standard
    a.equal((await op('undo', { undo: u.undo })).s, 409, 'nur der letzte Schritt');
    const u2 = await gut(op('profil', { from: C, to: C, profil: 'vormittag' }));
    a.deepEqual(await halb(C), [0, 2]);
    a.equal((await buche(C, 780)).s, 409);
    await gut(op('undo', { undo: u2.undo }));
    a.equal(await halb(C), undefined);
    const mo = T.add(T.weekOf(C), 7);
    await gut(op('profil', { from: mo, to: T.add(mo, 6), profil: 'nachmittag' }));
    a.equal(Object.values((await cfg()).tage).filter(x => x === 'nachmittag').length, 7);
    await gut(op('profil', { from: mo, to: T.add(mo, 6), profil: null }));
    await gut(op('profil', { from: C, to: C, profil: 'offen' }));
    a.deepEqual((await cfg()).tage, { [A]: 'ruhig', [B]: 'ruhig' });
    for (const x of [
      { from: T.add(W, -3), to: T.add(W, -2), profil: 'ruhig' },
      { from: A, to: T.add(A, 90), profil: 'ruhig' },
      { from: 'x', to: A, profil: 'ruhig' },
    ])
      a.equal((await op('profil', x)).s, 400);
    a.equal((await op('profil', { from: A, to: A, profil: 'quatsch' })).s, 409);
    // Standard wechseln, Hinweis für Kunden, Profile prüfen und löschen
    await gut(op('profil', { from: A, to: B, profil: null }));
    await gut(set({ std: 'vormittag' }));
    a.equal((await req('/api/state')).j.part, 'am');
    await gut(op('profil', { from: C, to: C, profil: 'offen' }));
    a.equal((await req('/api/state')).j.part, 'all');
    a.equal(await halb(C), undefined);
    const p = (await cfg()).profile,
      eins = { id: '', name: 'Nur Telefon', farbe: 'rot', vm: 0, nm: 0 };
    for (const x of [
      { std: 'quatsch' },
      { profile: [] },
      { profile: p.filter(x => x.id !== 'vormittag') },
      { profile: [...p, { ...eins, vm: 1.5 }] },
      { profile: [...p, { ...eins, farbe: 'x' }] },
      { profile: [...p, { ...eins, name: '' }] },
      { profile: [...p, p[0]] },
    ])
      a.equal((await set(x)).s, 400, JSON.stringify(x));
    await gut(set({ profile: [...p, eins] }));
    const tel = (await cfg()).profile.at(-1);
    a.match(tel.id, /^b/);
    await gut(op('profil', { from: A, to: A, profil: tel.id }));
    a.deepEqual(await halb(A), [2, 2]);
    await gut(set({ profile: p }));
    a.deepEqual((await cfg()).tage, { [C]: 'offen' });
    // Vergangene Ausnahmen verschwinden, die Einstellung aus Version 2.7 bleibt als Standard
    await gut(op('testAlt', { part: 'pm', max: 5 }));
    const alt = await cfg();
    a.deepEqual([alt.std, alt.prof, alt.tage, alt.profile.length], ['nachmittag', { max: 5 }, {}, 4]);
    await gut(set({ prof: { max: 0 } }));
    a.equal((await cfg()).std, 'nachmittag', 'bleibt nach dem Speichern');
    await gut(set({ std: 'offen' }));
  }

  // Eigene kommende Termine auf der Startseite: Schlüssel nur im Browser, Stand immer vom Server
  {
    let glas = '';
    const ruf = async (p, body) => {
      const r = await fetch(U + p, {
        method: body ? 'POST' : 'GET',
        headers: {
          ...(body ? { 'Content-Type': 'application/json', Origin: U } : {}),
          Cookie: glas,
          'CF-Connecting-IP': '10.30.0.1',
        },
        body: body && JSON.stringify(body),
      });
      const n = r.headers.getSetCookie().find(x => x.startsWith('meine_termine='));
      if (n) {
        a.match(n, /HttpOnly/);
        glas = n.split(';')[0];
      }
      return r.json();
    };
    let d1 = T.add(T.wien(Date.now()).d, 33);
    while (!T.hours(d1) || T.wd(d1) > 5) d1 = T.add(d1, 1);
    const mein = async () => (await ruf('/api/mein')).termine;
    a.deepEqual(await mein(), []);
    const x = await gut(req('/api/book', kunde(81, d1, 600), { from: '10.30.0.2' })),
      y = await gut(req('/api/book', kunde(82, d1, 780), { from: '10.30.0.3' }));
    await ruf('/api/last', { d: d1, s: 780, svc: 'herren', t: y.token });
    await ruf('/api/last', { d: d1, s: 600, svc: 'herren', t: x.token });
    await ruf('/api/last', { d: d1, s: 600, svc: 'herren', t: 'erfunden-0123456789-0123456789' });
    let m = await mein();
    a.deepEqual(
      m.map(b => [b.token, b.s, b.st]),
      [
        [x.token, 600, 'req'],
        [y.token, 780, 'req'],
      ],
    );
    a.deepEqual(
      Object.keys(m[0]).filter(k => ['name', 'phone', 'email', 'notiz'].includes(k)),
      [],
    );
    const [bx, by] = await Promise.all([x, y].map(async q => (await verwaltung()).rows.find(r => r.token === q.token)));
    await gut(op('confirm', { id: bx.id }));
    a.equal((await mein())[0].st, 'ok');
    await gut(op('vorschlag', { id: bx.id, d: d1, s: 900 }));
    m = await mein();
    a.deepEqual([m[1].st, m[1].s, m[1].alt.s], ['vor', 900, 600]);
    await gut(op('cancel', { id: by.id }));
    a.equal((await mein())[0].st, 'off', 'vom Betrieb abgesagt bleibt sichtbar');
    await gut(req('/api/t/' + x.token + '/cancel', {}));
    a.deepEqual(
      (await mein()).map(b => b.token),
      [y.token],
      'selbst abgesagt verschwindet',
    );
    await ruf('/api/last', { alles: true });
    a.deepEqual(await mein(), []);
  }

  // E-Mail abschalten, obwohl Schlüssel und Absender gespeichert sind
  {
    const an = async () => (await verwaltung()).on.mail;
    a.equal(await an(), true);
    const von = (await verwaltung()).cfg.mail.from;
    await gut(op('cfg', { set: { mail: { aus: true } } }));
    let v = await verwaltung();
    a.deepEqual([v.on.mail, v.has.resend, v.cfg.mail.from, v.cfg.mail.ok], [false, true, von, true]);
    a.equal((await req('/api/state')).j.mail, false);
    const belegt = new Set((await req('/api/state')).j.busy.map(b => b[0]));
    let d2 = T.add(T.wien(Date.now()).d, 40);
    while (!T.hours(d2) || T.wd(d2) > 5 || belegt.has(d2)) d2 = T.add(d2, 1);
    a.equal(
      (await req('/api/book', kunde(91, d2, 600, { via: 'mail', email: 'aus@test.at' }), { from: '10.31.0.1' })).s,
      400,
    );
    await gut(op('mailTest'));
    a.equal(await an(), false, 'Testmail schaltet nicht ein');
    await gut(op('cfg', { set: { mail: { from: von } } }));
    a.equal(await an(), false);
    await gut(op('cfg', { set: { mail: { aus: false } } }));
    a.equal(await an(), true);
    a.equal(
      (await gut(req('/api/book', kunde(91, d2, 600, { via: 'mail', email: 'aus@test.at' }), { from: '10.31.0.1' })))
        .st,
      'verify',
    );
    const r = (await verwaltung()).rows.find(x => x.email === 'aus@test.at');
    await gut(req(`/api/t/${r.token}/confirm`, {}));
    await gut(op('cfg', { set: { mail: { aus: true } } }));
    const vorher = post.length;
    await gut(op('cancel', { id: r.id }));
    a.equal(
      (await verwaltung()).rows.find(x => x.id === r.id).msg.absage,
      'offen',
      'Absage steht zum Selberschicken bereit',
    );
    await warte(300);
    a.equal(post.slice(vorher).filter(p => p.path === '/emails').length, 0);
    await gut(op('cfg', { set: { mail: { aus: false } } }));
  }

  // Leistungen mit Zeitraum und Schalter
  {
    await gut(op('branche', { branche: 'friseur' }));
    await gut(op('cfg', { set: { plaetze: 1 } }));
    const heute = T.wien(Date.now()).d,
      alle = (await verwaltung()).cfg.services,
      offen = d => {
        while (!T.hours(d) || T.wd(d) > 5) d = T.add(d, 1);
        return d;
      };
    T.configure((await verwaltung()).cfg);
    const von = offen(T.add(heute, 200)),
      bis = T.add(von, 6),
      tour = { ...alle[0], id: 'berlin', name: 'Berlin', wo: 'Teststraße 5, Berlin' },
      setze = (x, rest = alle) => op('cfg', { set: { services: [...rest, { ...tour, ...x }] } }),
      da = async id => (await req('/api/state')).j.services.find(s => s.id === id),
      s = T.OPEN[T.wd(von)][0];
    const buche = (n, d, svc = 'berlin') => req('/api/book', { ...kunde(n, d, s), svc }, { from: `10.42.0.${n}` });
    a.equal((await setze({ von, bis: null })).s, 400);
    a.equal((await setze({ von: bis, bis: von })).s, 400);
    a.equal((await setze({ von: T.add(heute, 400), bis: T.add(heute, 401) })).s, 400);
    a.equal((await setze({ pause: { von, ab: von } })).s, 400);
    await gut(setze({ von, bis }));
    a.deepEqual([(await da('berlin')).von, (await da('berlin')).bis], [von, bis]);
    a.equal((await buche(70, offen(T.add(heute, 10)))).s, 409, 'vor dem Zeitraum');
    a.equal((await buche(70, offen(T.add(bis, 1)))).s, 409, 'nach dem Zeitraum');
    a.equal((await buche(70, von, 'herren')).s, 409, 'ohne Zeitraum weiter nur acht Wochen');
    const k = await gut(buche(70, von)),
      id = (await verwaltung()).rows.find(x => x.token === k.token).id;
    await gut(op('confirm', { id }));
    {
      const t = await gut(req('/api/t/' + k.token));
      a.deepEqual([t.regel, t.adr], [{ von, bis }, tour.wo]);
      a.match((await req(`/api/t/${k.token}/termin.ics`)).j, /LOCATION:Teststraße 5\\, Berlin/);
    }
    // Buchungsprofile gelten auch weit voraus, und die Kundenseite weiß davon
    {
      const vorher = (await verwaltung()).cfg.std;
      await gut(op('cfg', { set: { std: 'nachmittag' } }));
      a.deepEqual((await req('/api/state')).j.halb[von], [2, 0]);
      a.equal((await buche(73, offen(T.add(von, 1)))).s, 409);
      await gut(op('cfg', { set: { std: vorher } }));
    }
    // Verschieben nur im Zeitraum, auch wenn die Leistung inzwischen gelöscht ist
    const wohin = d => req(`/api/t/${k.token}/move`, { d, s }),
      zwei = offen(T.add(von, 1)),
      da2 = zwei <= bis ? zwei : von;
    a.equal((await wohin(offen(T.add(bis, 1)))).s, 409);
    await gut(op('cfg', { set: { services: alle } }));
    a.equal((await wohin(offen(T.add(heute, 12)))).s, 409);
    if (da2 !== von) await gut(wohin(da2));
    // Vorbei oder abgeschaltet: für Kunden weg, für den Betrieb noch da. Die Einstellungen bleiben speicherbar.
    await gut(setze({ von: T.add(heute, -9), bis: T.add(heute, -1) }));
    a.equal(await da('berlin'), undefined);
    a((await verwaltung()).cfg.services.some(x => x.id === 'berlin'));
    const v = await buche(71, von);
    a.deepEqual([v.s, v.j.key], [409, 'fehler.leistung']);
    await gut(setze({ pause: { von: heute, ab: null } }));
    a.equal(await da('berlin'), undefined);
    const frueh = offen(T.add(heute, 9)),
      ab = T.add(frueh, 1),
      spaet = offen(ab);
    a.equal((await buche(71, spaet)).s, 409);
    a.equal(
      (await op('add', { d: spaet, s: T.OPEN[T.wd(spaet)][1] - 60, svc: 'berlin', name: 'Am Telefon' })).s,
      200,
      'der Betrieb darf trotzdem',
    );
    await gut(setze({ pause: { von: heute, ab } }));
    a((await da('berlin')).pause);
    a.equal((await buche(71, frueh)).s, 409);
    a.equal((await buche(71, spaet)).s, 200, 'ab dem Datum wieder buchbar');
    a.equal((await buche(72, frueh, 'herren')).s, 200, 'andere Leistungen unberührt');
    // Alles aus: die Seite bleibt erreichbar
    await gut(op('cfg', { set: { services: alle.map(x => ({ ...x, pause: { von: heute, ab: null } })) } }));
    a.deepEqual((await req('/api/state')).j.services, []);
    await gut(op('cfg', { set: { services: alle } }));
  }

  // Diskret: Sperre, Adresse erst mit dem Termin, neutraler Kalender, Concierge
  {
    for (const r of (await verwaltung()).rows)
      if (['ok', 'req'].includes(r.st) && r.src !== 'priv' && T.toMs(r.d, r.s) > Date.now())
        await gut(op('cancel', { id: r.id }));
    await gut(
      op('cfg', {
        set: { mail: { aus: true }, web: true, prof: { max: 0 }, plaetze: 1, std: 'offen', felder: [], land: 'AT' },
      }),
    );
    const alt = (await verwaltung()).cfg,
      d = [20, 21, 22, 23, 24, 25, 26, 27]
        .map(i => T.add(T.wien(Date.now()).d, i))
        .find(x => T.hours(x) && !alt.away.some(w => w.from <= x && x <= w.to)),
      zeit = T.OPEN[T.wd(d)][0];
    const svcs = alt.services.map(x => (x.id === 'herren' ? { ...x, ort: 'hier', wo: 'Treffpunkt 7, Wien' } : x)),
      geheim = /Treffpunkt|Hauptgasse/,
      buche = (n, s, x) => req('/api/book', kunde(n, d, s, x), { from: `10.8.0.${n}` });
    await gut(
      op('cfg', {
        set: { services: svcs, salon: { street: 'Hauptgasse 1', city: '1010 Wien', owner: 'Vorname Nachname' } },
      }),
    );
    a.match(JSON.stringify((await req('/api/state')).j), geheim);
    await gut(op('cfg', { set: { adrSpaet: true } }));
    a(
      !/Treffpunkt|Hauptgasse|Nachname/.test(JSON.stringify((await req('/api/state')).j)),
      'Adresse steht nicht auf der Seite',
    );
    a.equal((await req('/api/impressum')).j.salon.street, 'Hauptgasse 1');
    const k = await gut(buche(80, zeit)),
      w = `/api/t/${k.token}`;
    a.equal(k.st, 'req');
    a(!geheim.test(JSON.stringify((await req(w)).j) + (await req(w + '/termin.ics')).j), 'Anfrage zeigt keine Adresse');
    const id = (await verwaltung()).rows.find(x => x.token === k.token).id;
    await gut(op('confirm', { id }));
    a.equal((await req(w)).j.adr, 'Treffpunkt 7, Wien');
    a.match((await req(w + '/termin.ics')).j, /Treffpunkt 7/);
    // Concierge
    a.equal((await op('cfg', { set: { concierge: { an: true } } })).s, 400);
    a.equal((await op('cfg', { set: { concierge: { an: true, phone: 'x' } } })).s, 400);
    await gut(op('cfg', { set: { concierge: { an: true, phone: '0664 5554443', adr: false, weg: 'sms' } } }));
    a.deepEqual((await verwaltung()).cfg.concierge, { an: true, phone: '0664 5554443', adr: false, weg: 'sms' });
    a(!JSON.stringify((await req('/api/state')).j).includes('5554443'), 'Nummer bleibt geheim');
    a.equal((await op('concierge', { id, was: 'ende' })).s, 409);
    const c1 = await gut(op('concierge', { id, was: 'beginn' }));
    await gut(op('undo', { undo: c1.undo }));
    a.equal((await verwaltung()).rows.find(x => x.id === id).concierge, undefined);
    await gut(op('concierge', { id, was: 'beginn' }));
    await gut(op('concierge', { id, was: 'ende' }));
    {
      const c = (await verwaltung()).rows.find(x => x.id === id).concierge;
      a(c.beginn && c.ende >= c.beginn);
    }
    // Neutraler Kalender
    const abo = async () => (await req(new URL((await verwaltung()).abo).pathname)).j;
    a.match(await abo(), /Test Kunde80/);
    await gut(op('cfg', { set: { aboNeutral: true } }));
    {
      const t = await abo();
      a.match(t, /SUMMARY:Termin\r/);
      a(!/Kunde|LOCATION|DESCRIPTION|Salon|Herren|0664/.test(t), t);
    }
    await gut(op('cfg', { set: { aboNeutral: false } }));
    // Sperre: gleiche Nummer in anderer Schreibweise, auch kein Verschieben, sonst niemand betroffen
    await gut(op('sperren', { id, grund: 'Geheimer Grund' }));
    {
      const r = await buche(80, zeit + 120, { phone: '+43 664 12345 80' });
      a.deepEqual([r.s, r.j.key], [403, 'fehler.gesperrt']);
    }
    a.equal((await req(w + '/move', { d, s: zeit + 120 })).s, 403);
    a(!JSON.stringify((await req('/api/state')).j).includes('Geheimer'));
    a.equal((await buche(81, zeit + 120)).s, 200);
    await gut(op('entsperren', { phone: (await verwaltung()).cfg.sperrliste[0].phone }));
    a.equal((await req(w + '/move', { d, s: zeit + 60 })).s, 200);
    a.equal((await op('sperren', { phone: 'abc' })).s, 400);
    // E-Mail vor der Bestätigung ohne Adresse, danach mit
    await gut(op('cfg', { set: { mail: { aus: false } } }));
    const von = post.length;
    await gut(buche(82, zeit + 240, { via: 'mail', email: 'spaet@test.at' }));
    const an = () => post.slice(von).filter(p => p.path === '/emails' && p.body.includes('spaet@test.at'));
    await bis(() => an().length === 1);
    a(!geheim.test(an()[0].body), 'erste E-Mail ohne Adresse');
    await gut(req(`/api/t/${an()[0].body.match(/#t=([\w-]+)/)[1]}/confirm`, {}));
    await bis(() => an().length === 2);
    a.match(an()[1].body, /Treffpunkt 7/);
    await gut(op('cfg', { set: { adrSpaet: false, services: alt.services } }));
  }

  // Rhythmus und Erinnerung an den nächsten Termin: nur mit Häkchen, genau eine E-Mail, danach ist nichts mehr gespeichert
  {
    for (const r of (await verwaltung()).rows)
      if (['ok', 'req', 'verify', 'vor'].includes(r.st) && r.src !== 'priv' && T.toMs(r.d, r.s) > Date.now())
        await op('cancel', { id: r.id });
    await gut(op('branche', { branche: 'friseur' }));
    await gut(
      op('cfg', {
        set: { mail: { aus: false }, web: true, prof: { max: 0 }, plaetze: 1, std: 'offen', felder: [], land: 'AT' },
      }),
    );
    T.configure((await verwaltung()).cfg);
    const alle = (await verwaltung()).cfg.services,
      setze = (x, weg) =>
        op('cfg', {
          set: { services: alle.filter(s => s.id !== weg).map(s => (s.id === 'herren' ? { ...s, ...x } : s)) },
        }),
      zehn = { n: 10, e: 't' },
      belegt = new Set((await verwaltung()).rows.filter(T.active).map(b => b.d));
    for (const r of [
      { n: 6, e: 't' },
      { n: 0, e: 'w' },
      { n: 25, e: 'm' },
      { n: 1.5, e: 'w' },
      { n: 5, e: 'toString' },
      { n: '5', e: 'w' },
    ])
      a.equal((await setze({ rhythmus: r, erinnern: true })).s, 400, JSON.stringify(r));
    await gut(setze({ rhythmus: zehn, erinnern: true }));
    {
      const s = (await req('/api/state')).j.services.find(s => s.id === 'herren');
      a.deepEqual([s.rhythmus, s.erinnern], [zehn, true]);
    }
    let d = T.add(T.wien(Date.now()).d, 5);
    const naechster = () => {
      do d = T.add(d, 1);
      while (!T.hours(d) || T.wd(d) > 5 || belegt.has(d));
      return d;
    };
    let nr = 0;
    const tagX = x => gut(op('testTag', { d: x, nurFolge: true })),
      mails = an =>
        post
          .filter(
            p =>
              p.path === '/emails' &&
              p.method === 'POST' &&
              JSON.parse(p.body).to[0] === an &&
              p.body.includes('List-Unsubscribe'),
          )
          .map(p => JSON.parse(p.body)),
      zeile = async t => (await verwaltung()).rows.find(x => x.token === t);
    const buche = async (n, x = {}, s = 600) => {
      const r = await gut(req('/api/book', kunde(n, naechster(), s, x), { from: `10.60.0.${++nr}` })),
        b = (await verwaltung()).rows.find(x => x.phone.endsWith('12345' + n) && x.d === d);
      if (b.st === 'req') await gut(op('confirm', { id: b.id }));
      return { ...b, tok: r.token };
    };
    // Über WhatsApp gebucht: Die Adresse gilt nur für die Erinnerung. Ohne Häkchen oder ohne Angebot wird nichts gemerkt.
    a.equal(
      (await req('/api/book', kunde(20, T.add(d, 7), 600, { wieder: true, wmail: 'quatsch' }), { from: '10.60.1.1' })).j
        .field,
      'wmail',
    );
    let k = await buche(20, { wieder: true, wmail: 'Anna@Test.at' });
    a.deepEqual([k.email, k.wieder.email], ['', 'anna@test.at']);
    a.equal((await zeile(k.token)).msg.steht, 'offen', 'Bestätigung bleibt bei WhatsApp');
    a.equal((await gut(req('/api/t/' + k.token))).wieder, true);
    {
      // Freiwilliges erst nach dem Buchen: früher kommen und erinnern
      const w = await buche(26),
        pfad = `/api/t/${w.token}`,
        v = await gut(req(pfad));
      a.deepEqual([v.mehr, v.wait, v.wieder], [{ frueher: true, erinnern: true, mail: false }, false, false]);
      a.equal((await gut(req(pfad + '/wunsch', { wait: true }))).wait, true);
      a.equal((await zeile(w.token)).wait, true);
      a.equal((await gut(req(pfad + '/wunsch', { wait: false }))).wait, false);
      a.equal((await req(pfad + '/wunsch', { wieder: true, wmail: 'quatsch' })).j.field, 'wmail');
      a.equal((await zeile(w.token)).wieder, undefined);
      const e = await gut(req(pfad + '/wunsch', { wieder: true, wmail: 'Finn@Test.at' }));
      a.deepEqual([e.wieder, e.mehr.erinnern], [true, false]);
      a.deepEqual([(await zeile(w.token)).wieder.email, (await zeile(w.token)).email], ['finn@test.at', '']);
      await gut(op('cancel', { id: w.id }));
      a.equal((await req(pfad + '/wunsch', { wait: true })).s, 409, 'abgesagt');
    }
    {
      // Probebuchung: nur angemeldet, auch bei ausgeschalteter Online-Buchung, und es bleibt nichts zurück
      const AD = { admin: true },
        d = naechster(),
        x = { ...kunde(27, d, 600), probe: true },
        stand = async () => (await verwaltung()).rows.length,
        vorher = await stand(),
        nachrichten = post.length,
        ohne = p =>
          fetch(U + p, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Origin: U },
            body: JSON.stringify(x),
          });
      a.equal((await fetch(U + '/api/probe')).status, 401);
      for (const p of ['/api/hold', '/api/book']) a.equal((await ohne(p)).status, 401, p);
      await gut(op('cfg', { set: { web: false } }));
      a.equal((await req('/api/book', { ...x, probe: false })).s, 403);
      await gut(req('/api/probe', null, AD));
      a.equal((await gut(req('/api/hold', x, AD))).hid, null);
      const r = await gut(req('/api/book', x, AD));
      a.deepEqual([r.probe.d, r.probe.s, r.token], [d, 600, undefined]);
      a.equal((await req('/api/t/' + r.probe.token)).s, 404);
      a.equal((await req('/api/book', { ...x, phone: '1' }, AD)).j.field, 'phone', 'prüft wie echt');
      a.deepEqual([await stand(), post.length], [vorher, nachrichten]);
      await gut(op('cfg', { set: { web: true } }));
    }
    a.equal((await buche(21, { wmail: 'ohne@test.at' })).wieder, undefined, 'ohne Häkchen');
    a.equal(
      (await buche(22, { svc: 'bart', wieder: true, wmail: 'bart@test.at' })).wieder,
      undefined,
      'Angebot ohne Erinnerung',
    );
    await tagX(k.d);
    a((await zeile(k.token)).wieder, 'am Tag selbst noch nichts');
    await tagX(T.add(k.d, 1));
    a.equal((await zeile(k.token)).wieder, undefined);
    a.equal((await gut(req('/api/t/' + k.token))).wieder, true, 'vorgemerkt');
    // Zu früh, ausgeschaltet, dann genau eine
    await tagX(T.add(k.d, 6));
    await gut(setze({ rhythmus: zehn, erinnern: false }));
    await tagX(T.add(k.d, 7));
    await warte(300);
    a.equal(mails('anna@test.at').length, 0);
    await gut(setze({ rhythmus: zehn, erinnern: true }));
    fehler.resend = 422;
    await tagX(T.add(k.d, 7));
    await bis(() => mails('anna@test.at').length);
    await warte(300);
    delete fehler.resend;
    a.equal((await gut(req('/api/t/' + k.token))).wieder, true, 'bei einem Fehler bleibt sie vorgemerkt');
    await tagX(T.add(k.d, 7));
    await bis(() => mails('anna@test.at').length === 2);
    await bis(async () => !(await gut(req('/api/t/' + k.token))).wieder);
    await tagX(T.add(k.d, 8));
    await warte(300);
    const [, m] = mails('anna@test.at');
    a.equal(mails('anna@test.at').length, 2);
    a(!/\{\w+\}|undefined|NaN/.test(m.text + m.subject + m.html.replace(/<style>.*?<\/style>/s, '')), m.text);
    a.match(m.text, /etwa 10 Tagen/);
    a.equal((m.html.match(/#buchen=herren\./g) || []).length, 3, 'drei freie Zeiten');
    a.equal(new Set(m.text.match(/(?<=#buchen=herren\.)\d{4}-\d\d-\d\d/g)).size, 3, 'an verschiedenen Tagen');
    const [, bd, bs] = m.text.match(/#buchen=herren\.(\d{4}-\d\d-\d\d)\.(\d+)/);
    {
      const h = await gut(req('/api/hold', { d: bd, s: +bs, svc: 'herren' }, { from: '10.60.1.2' }));
      await req('/api/unhold', { hid: h.hid });
    }
    // Hat schon einen neuen Termin, auch über WhatsApp ohne E-Mail: keine Erinnerung. War inzwischen da: Der Rhythmus beginnt neu.
    k = await buche(23, { wieder: true, wmail: 'ben@test.at' });
    await tagX(T.add(k.d, 1));
    const k2 = await buche(23);
    a(k2.d <= T.add(k.d, 9));
    await tagX(k2.d);
    await warte(300);
    a.equal(mails('ben@test.at').length, 0);
    await tagX(T.add(k2.d, 6));
    await warte(300);
    a.equal(mails('ben@test.at').length, 0, 'zählt ab dem zweiten Termin');
    await tagX(T.add(k2.d, 7));
    await bis(() => mails('ben@test.at').length === 1);
    // Nicht gekommen, selbst abgesagt, auf der eigenen Seite abbestellt, zu lange nichts möglich, Angebot weg
    const still = async (n, an, f) => {
      const k = await buche(n, { wieder: true, wmail: an });
      await f(k);
      await tagX(T.add(k.d, 1));
      await tagX(T.add(k.d, 7));
      await warte(200);
      a.equal(mails(an).length, 0, an);
      a.equal((await gut(req('/api/t/' + k.token))).wieder && (await zeile(k.token)).st === 'ok', false, an);
    };
    await still(24, 'weg1@test.at', async k => {
      await tagX(T.add(k.d, 1));
      await gut(op('noshow', { id: k.id }));
    });
    await still(25, 'weg2@test.at', k => gut(req(`/api/t/${k.token}/cancel`, {})));
    await still(26, 'weg3@test.at', k => gut(req(`/api/t/${k.token}/vergessen`, {})));
    await still(27, 'weg4@test.at', async k => {
      await tagX(T.add(k.d, 1));
      await gut(req(`/api/t/${k.token}/vergessen`, {}));
    });
    await still(28, 'weg5@test.at', async k => {
      await tagX(T.add(k.d, 1));
      await tagX(T.add(k.d, 25));
    });
    await still(29, 'weg6@test.at', async k => {
      await tagX(T.add(k.d, 1));
      await gut(setze({}, 'herren'));
      await tagX(T.add(k.d, 2));
      await gut(setze({ rhythmus: zehn, erinnern: true }));
    });
    // Mit E-Mail gebucht, Abmelden mit einem Klick aus dem Mailprogramm. Danach gibt es auch für spätere Termine nichts mehr.
    k = await buche(32, { via: 'mail', email: 'cora@test.at', wieder: true });
    a.equal(k.wieder.email, 'cora@test.at');
    await gut(req(`/api/t/${k.token}/confirm`, {}));
    await tagX(T.add(k.d, 1));
    await tagX(T.add(k.d, 7));
    await bis(() => mails('cora@test.at').length);
    const h = mails('cora@test.at')[0].headers,
      aus = h['List-Unsubscribe'].match(/<https?:\/\/[^/]+(\/api\/aus\/[0-9a-f]{32})>/)[1];
    a.equal(h['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    k = await buche(33, { wieder: true, wmail: 'cora@test.at' });
    a((await fetch(U + aus)).status >= 400, 'nur öffnen meldet nicht ab');
    a((await zeile(k.token)).wieder);
    const ein = await fetch(U + aus, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'List-Unsubscribe=One-Click',
    });
    a.equal(ein.status, 200);
    a.equal((await zeile(k.token)).wieder, undefined);
    // Kundendaten löschen findet auch die Adresse der Erinnerung und vorgemerkte ohne Termin. Eine geteilte Nummer lässt sich trennen.
    k = await buche(37, { wieder: true, wmail: 'dora@test.at' });
    a.deepEqual(
      (await gut(op('kundeSuche', { email: 'dora@test.at' }))).termine.map(x => x.id),
      [k.id],
    );
    await tagX(T.add(k.d, 1));
    {
      let f = await gut(op('kundeSuche', { phone: '066412345' + 37 }));
      const [w, g] = f.erinnerungen,
        sehen = { gesehen: [k.id, w.id, g.id] };
      a.deepEqual(
        [w.email, w.d, w.sname, g.email, g.d, g.zeiten],
        ['dora@test.at', k.d, 'Herrenschnitt', undefined, undefined, [[T.wd(k.d), 600]]],
      );
      a.equal(f.erinnerungen.length, 2);
      a.equal(
        (await op('kundeLoeschen', { email: 'dora@test.at', ids: [k.id], gesehen: [k.id] })).s,
        409,
        'Erinnerung stand nicht in der Vorschau',
      );
      await gut(op('kundeLoeschen', { email: 'dora@test.at', ids: [k.id], ...sehen }));
      f = await gut(op('kundeSuche', { phone: '+4366412345' + 37 }));
      a.deepEqual([f.termine.length, f.erinnerungen.length], [0, 2], 'abgewählt bleibt, auch ohne Termin auffindbar');
      await gut(op('kundeLoeschen', { email: 'dora@test.at', ids: [w.id], gesehen: [w.id, g.id] }));
      await tagX(T.add(k.d, 7));
      await warte(200);
      a.equal(mails('dora@test.at').length, 0);
      // Übrig sind nur die üblichen Zeiten, ohne Adresse. Die genaue Nummer oder E-Mail findet sie trotzdem.
      for (const q of ['DORA@test.at', '+4366412345' + 37]) {
        const [t] = (await gut(op('kundeFinden', { q }))).treffer;
        a.deepEqual([t.gewohnt, t.erinnerung, t.genau], [true, false, true], q);
        a.deepEqual(
          (await gut(op('kundeSuche', t.wer))).erinnerungen.map(x => x.id),
          [g.id],
        );
      }
      await gut(op('kundeLoeschen', { email: 'dora@test.at', ids: [g.id], gesehen: [g.id] }));
      a.equal((await gut(op('kundeSuche', { email: 'dora@test.at' }))).erinnerungen.length, 0);
    }
    // Übliche Zeiten: zweimal am selben Wochentag um 15 Uhr, also schlägt die E-Mail den wieder vor. Danach bleiben nur Wochentag und Uhrzeit.
    {
      const zeiten = async q => (await gut(op('kundeSuche', q))).erinnerungen,
        um3 = async (d, x = {}) => {
          const r = await gut(req('/api/book', kunde(38, d, 900, x), { from: `10.60.2.${++nr}` })),
            b = await zeile(r.token);
          if (b.st === 'req') await gut(op('confirm', { id: b.id }));
          return b;
        },
        ja = { wieder: true, wmail: 'emil@test.at' },
        q = { email: 'emil@test.at' };
      // Vier Wochen hintereinander derselbe Wochentag um 15 Uhr: ohne Feiertag, noch frei und innerhalb der acht Wochen, die online buchbar sind
      const voll = (await verwaltung()).rows
          .filter(b => T.active(b) && b.s < 960 && b.s + T.span(b) > 900)
          .map(b => b.d),
        frei15 = x => T.hours(x) && T.wd(x) <= 5 && !voll.includes(x);
      let d1 = T.add(T.wien(Date.now()).d, 6);
      while (![0, 7, 14, 21].every(n => frei15(T.add(d1, n)))) d1 = T.add(d1, 1);
      const d2 = T.add(d1, 7);
      await um3(d1, ja);
      const b2 = await um3(d2, ja);
      await tagX(T.add(d2, 1));
      await tagX(T.add(d2, 7));
      await bis(() => mails('emil@test.at').length);
      const [m] = mails('emil@test.at'),
        l = [...m.text.matchAll(/#buchen=herren\.(\S+)\.(\d+)/g)];
      a.match(m.text, /auch deine übliche:/);
      a(
        l.some(x => x[1] === T.add(d2, 7) && x[2] === '900'),
        m.text,
      );
      a.equal(l.length, 3);
      await bis(async () => (await zeiten(q)).every(w => !w.email));
      let [g] = await zeiten(q);
      {
        const t = (await gut(op('kundeFinden', { q: q.email }))).treffer[0];
        a.deepEqual([t.name, t.phone, t.namen, t.anzahl, t.gewohnt], ['Test Kunde38', '066412345' + 38, [], 2, true]);
      }
      a.deepEqual([g.zeiten, g.email, g.d], [[[T.wd(d1), 900]], undefined, undefined]);
      a(!(await gut(req('/api/t/' + b2.token))).wieder, 'E-Mail ist verschickt');
      // Bucht der Kunde nicht mehr, ist nach dem Rhythmus plus 30 Tagen alles weg
      await tagX(T.add(d2, 40));
      a.equal((await zeiten(q)).length, 1);
      await tagX(T.add(d2, 41));
      a.equal((await zeiten(q)).length, 0);
      {
        const l = (await gut(op('kundeSuche', { phone: '066412345' + 38 }))).termine.map(x => x.id);
        a.equal(l.length, 2);
        await gut(op('kundeLoeschen', { phone: '066412345' + 38, ids: l, gesehen: l }));
      }
      const e = await um3(T.add(d2, 7), ja);
      await tagX(T.add(e.d, 1));
      a.equal((await zeiten(q)).length, 2);
      await gut(req(`/api/t/${e.token}/vergessen`, {}));
      a.equal((await zeiten(q)).length, 0, 'abbestellt');
      const f = await um3(T.add(d2, 14), ja);
      await tagX(T.add(f.d, 1));
      a.equal((await zeiten(q)).length, 2);
      const aus = m.headers['List-Unsubscribe'].match(/\/api\/aus\/[0-9a-f]{32}/)[0];
      await gut(req(aus, {}));
      a.equal((await zeiten(q)).length, 0, 'abgemeldet');
    }
    a.equal((await req('/api/aus/' + '0'.repeat(32), {})).s, 200, 'verrät nicht, ob es die Adresse gibt');
    a(!/(anna|ben|cora|dora|emil)@test/.test(JSON.stringify((await req('/api/state')).j)));
    await gut(op('cfg', { set: { services: alle } }));
  }

  // Kundendaten auf Wunsch löschen
  {
    await gut(op('cfg', { set: { mail: { aus: true }, dep: { on: false, amount: 20 } } }));
    const c = (await verwaltung()).cfg,
      belegt = new Set((await req('/api/state')).j.busy.map(b => b[0])),
      d = Array.from({ length: 28 }, (_, i) => T.add(T.wien(Date.now()).d, i + 28)).find(
        x => T.hours(x) && !belegt.has(x) && !c.away.some(w => w.from <= x && x <= w.to),
      ),
      zeit = T.OPEN[T.wd(d)][0];
    const wer = n => ({ name: 'Lösch Person' + n, phone: '0676 55500' + n }),
      buche = async (n, i, x) => {
        const { token } = await gut(
          req('/api/book', kunde(n, d, zeit + i * 60, { ...wer(n), ...x }), { from: `10.8.1.${n}` }),
        );
        return (await verwaltung()).rows.find(r => r.token === token);
      },
      ids = async () => (await verwaltung()).rows.map(r => r.id),
      suche = async x => await gut(op('kundeSuche', x)),
      weg = (x, l, mehr) => op('kundeLoeschen', { ...x, ids: l, gesehen: l, ...mehr });
    a.equal((await req('/api/admin/op', { op: 'kundeSuche', phone: '0676 5550090' })).s, 401);
    a.equal((await op('kundeSuche', {})).s, 400);
    a.equal((await op('kundeSuche', { phone: 'abc' })).s, 400);
    a.equal((await op('kundeSuche', { email: 'abc' })).s, 400);
    const k = await buche(90, 0, { email: 'weg@test.at' }),
      k2 = await buche(91, 1, { email: 'Weg@test.at' }),
      fremd = await buche(92, 2);
    await gut(op('add', { d, s: zeit + 180, svc: 'bart', name: 'Ohne Nummer' }));
    await gut(op('add', { d, s: zeit + 240, svc: 'bart', name: 'Auch ohne' }));
    // Andere Schreibweise der Nummer, und über die E-Mail auch der Termin mit der zweiten Nummer
    const l = (await suche({ phone: '+43 676 555 00 90' })).termine;
    a.deepEqual(l.map(x => x.id).sort(), [k.id, k2.id].sort());
    a(l.every(x => x.kommt && !x.token));
    a.equal((await suche({ email: 'WEG@test.at' })).termine.length, 2);
    a.deepEqual((await suche({ phone: '0664 0000000' })).termine, []);
    // Unscharf suchen: Name mit Tippfehler, Teil der Nummer, Teil der E-Mail. Ein Kunde steht nur einmal da, auch mit zwei Nummern.
    {
      const finde = async q => (await gut(op('kundeFinden', { q }))).treffer;
      let f = await finde('losch persno90');
      a.deepEqual([f[0].name, f[0].anzahl, f[0].genau, f[0].wer], ['Lösch Person90', 2, false, { id: k.id }]);
      a(!JSON.stringify(f).includes(k.token));
      a.equal(f.filter(t => ['Lösch Person90', 'Lösch Person91'].includes(t.name)).length, 1);
      f = await finde('0676 5550090');
      a.deepEqual([f[0].name, f[0].genau, f[0].namen], ['Lösch Person90', true, ['Lösch Person91']]);
      a.equal((await finde('5550092'))[0].name, 'Lösch Person92');
      a.equal((await finde('weg@tset.at'))[0].anzahl, 2);
      a.deepEqual(
        (await finde('ohne nummer')).map(t => [t.name, t.genau]),
        [['Ohne Nummer', true]],
      );
      a.deepEqual(await finde('Xaverl Unbekannt'), []);
      a.equal((await op('kundeFinden', { q: 'x' })).s, 400);
      a.equal((await req('/api/admin/op', { op: 'kundeFinden', q: 'Person' })).s, 401);
      await gut(op('sperren', { phone: '0676 7770001', name: 'Gesperrte Gerda' }));
      a.deepEqual(
        (await finde('gerda')).map(t => [t.wer, t.gesperrt, t.anzahl]),
        [[{ phone: '+436767770001' }, true, 0]],
      );
      await gut(op('entsperren', { phone: '+436767770001' }));
    }
    // Nur was die Vorschau gezeigt hat, und nie ein fremder Termin
    a.equal((await op('kundeLoeschen', { id: k.id, ids: [k.id], gesehen: [k.id] })).s, 409);
    a.equal((await op('kundeLoeschen', { id: k.id, ids: [fremd.id], gesehen: [k.id, k2.id] })).s, 409);
    a.equal((await weg({ phone: '0664 0000000' }, [])).s, 400);
    a((await ids()).includes(k.id));
    // Sperre bleibt nur als Nummer, Rückgängig holt nichts zurück, die Zeit ist frei, der Link führt ins Leere
    await gut(op('sperren', { id: k.id, grund: 'Geheim' }));
    await gut(op('confirm', { id: k.id }));
    const u = await gut(op('done', { id: k.id })),
      alle = l.map(x => x.id);
    a.equal((await gut(weg({ id: k.id }, alle))).anzahl, 2);
    a.equal((await op('undo', { undo: u.undo })).s, 409);
    {
      const s = JSON.stringify(await verwaltung());
      a(!/Person9[01]|weg@test|Geheim/i.test(s));
      a((await ids()).includes(fremd.id));
      a.deepEqual(
        (await verwaltung()).cfg.sperrliste.map(x => [x.phone, x.name, x.grund]),
        [['+436765550090', '', '']],
      );
      a.equal((await req(`/api/t/${k.token}`)).s, 404);
      a((await req('/api/state')).j.busy.every(([t, m]) => t !== d || m >= zeit + 120));
    }
    await gut(weg({ phone: '0676 5550090' }, [], { entsperren: true }));
    a.deepEqual((await verwaltung()).cfg.sperrliste, []);
    // Ohne Nummer trifft es genau diesen einen Termin
    {
      const o = (await verwaltung()).rows.find(r => r.name === 'Ohne Nummer');
      a.deepEqual(
        (await suche({ id: o.id })).termine.map(x => x.id),
        [o.id],
      );
      await gut(weg({ id: o.id }, [o.id]));
      a((await verwaltung()).rows.some(r => r.name === 'Auch ohne'));
    }
    // Was noch im Ausgang wartet, geht nicht mehr raus
    {
      await gut(op('cfg', { set: { mail: { aus: false } } }));
      const m = await buche(93, 5, { email: 'ausgang@test.at' }),
        mails = () => post.filter(p => p.path === '/emails' && p.body.includes('ausgang@test.at')).length;
      fehler.resend = 500;
      await gut(op('confirm', { id: m.id }));
      await bis(() => mails() > 0);
      await gut(weg({ id: m.id }, [m.id]));
      delete fehler.resend;
      const n = mails();
      await warte(6500);
      a.equal(mails(), n, 'keine Nachricht nach dem Löschen');
    }
    // Anzahlung: erst absagen, dann löschen. Die offene Rückzahlung läuft trotzdem weiter.
    {
      await gut(op('cfg', { set: { mail: { aus: true }, dep: { on: true, amount: 20 } } }));
      const p = await gut(
          req('/api/book', kunde(94, d, zeit + 360, { ...wer(94), ok1: true, ok2: true }), { from: '10.8.1.94' }),
        ),
        sid = p.url.split('/').pop(),
        id = (await verwaltung()).rows.find(r => r.token === p.token).id;
      a.equal((await suche({ id })).termine[0].geld, 'zahlt');
      a.equal((await weg({ id }, [id])).s, 409);
      Object.assign(sessions[sid], { status: 'complete', payment_status: 'paid', payment_intent: 'pi_94' });
      a.equal(await hook(sessions[sid]), 200);
      a.equal((await suche({ id })).termine[0].geld, 'anzahlung');
      a.equal((await weg({ id }, [id])).s, 409);
      fehler.stripe = 500;
      const erste = post.length,
        zurueck = () => post.slice(erste).filter(x => x.path === '/v1/refunds').length;
      await gut(op('cancel', { id }));
      await bis(() => zurueck() > 0);
      await gut(weg({ id }, [id]));
      a(!(await ids()).includes(id));
      a.equal((await verwaltung()).offen, 1, 'Rückzahlung bleibt');
      delete fehler.stripe;
      await gut(op('cfg', { set: { dep: { on: false, amount: 20 } } }));
    }
  }

  // Zustellung: Resend meldet, was aus einer E-Mail wurde
  {
    const url = U + '/api/resend',
      set = x => gut(op('cfg', { set: x })),
      rows = async () => (await verwaltung()).rows,
      perm = { bounce: { type: 'Permanent', subType: 'General', message: 'geheim@test.at unbekannt' } };
    let n = 0,
      d = T.add(tag, 21);
    const hol = async name => (await rows()).find(b => b.name === name),
      stand = async (name, kind) => {
        const b = await hol(name);
        return [b.post?.[kind]?.st, b.msg?.[kind]];
      };
    // Was die anderen Tests schon belegt haben, wird übersprungen
    const buche = async (name, x = {}) => {
      for (;;) {
        const s = 540 + 60 * (n % 8),
          dd = T.add(d, Math.floor(n / 8));
        a(n++ < 80, 'keine freie Zeit');
        const r = await req(
          '/api/book',
          {
            ...kunde(1, dd, s),
            name,
            phone: '0660 88800' + String(n).padStart(2, '0'),
            email: name.toLowerCase() + '@post.test',
            ...x,
          },
          { from: '10.7.7.' + n },
        );
        if (r.s === 409) continue;
        a.equal(r.s, 200, JSON.stringify(r.j));
        return hol(name);
      }
    };
    const fest = async (name, x) => {
      const b = await buche(name, x);
      await gut(op('confirm', { id: b.id }));
      await bis(async () => (await hol(name)).post?.steht);
      return hol(name);
    };
    await gut(op('secret', { name: 'resend', value: 're_test_zustellung' }));
    await gut(op('secret', { name: 'resendHook', value: '' }));
    haken.l = [];
    await set({
      mail: { from: 'termine@post.test', aus: false },
      dep: { on: false, amount: 20 },
      prof: { max: 0 },
      salon: { ...(await verwaltung()).cfg.salon, email: 'ich@post.test' },
    });
    // Nur-senden-Schlüssel und voller Tarif: verständlicher Grund, die E-Mail geht trotzdem, fremde Einträge bleiben
    haken.nurSenden = true;
    a.equal((await gut(op('mailTest'))).melden, false);
    a.equal((await gut(op('mailMelden'))).melden.grund, 'recht');
    haken.nurSenden = false;
    const fremd = {
      id: 'wh_fremd',
      endpoint: 'https://anderswo.test/x',
      status: 'enabled',
      events: ['email.sent'],
      signing_secret: 'whsec_fremd',
    };
    haken.l = [fremd];
    a.equal((await gut(op('mailMelden'))).melden.grund, 'voll');
    a.deepEqual(haken.l, [fremd]);
    a.equal(await melde('email.delivered', 'x'), 400, 'ohne Einrichtung wird nichts angenommen');
    const o = await buche('Ohnemeldung');
    await gut(op('confirm', { id: o.id }));
    await warte(400);
    a.equal((await hol('Ohnemeldung')).post, undefined, 'dann wird auch nichts gemerkt');
    // Von Hand mit dem Schlüssel aus Resend, danach von selbst. Beim zweiten Mal wird derselbe Eintrag benutzt.
    a.equal((await op('secret', { name: 'resendHook', value: 'quatschquatsch' })).s, 400);
    await gut(op('secret', { name: 'resendHook', value: HAKEN }));
    a.equal((await verwaltung()).has.resendHook, true);
    a.equal((await gut(op('secret', { name: 'resendHook', value: '' }))).weg, true);
    a.deepEqual(haken.l, [fremd]);
    haken.l = [];
    a.equal((await gut(op('mailTest'))).melden, true);
    a.deepEqual([haken.l[0].endpoint, haken.l[0].events], [url, MELDUNGEN]);
    haken.l[0].status = 'disabled';
    await gut(op('mailMelden'));
    a.deepEqual([haken.l.length, haken.l[0].status], [1, 'enabled']);
    a(!JSON.stringify(await verwaltung()).includes(HAKEN));
    // Testmail
    a.equal((await verwaltung()).probe.st, 'raus');
    const probe = 'x' + (post.findLastIndex(p => p.path === '/emails' && p.body.includes('ich@post.test')) + 1);
    a.equal(await melde('email.delivered', probe), 200);
    a.equal((await verwaltung()).probe.st, 'da');
    // Fälschungen: falscher Schlüssel, zu alt, ohne Unterschrift
    let b = await fest('Dana');
    const id = b.post.steht.id;
    a.equal(b.post.steht.st, 'raus');
    a.equal(await melde('email.delivered', id, {}, { secret: 'whsec_' + randomBytes(24).toString('base64') }), 400);
    a.equal(await melde('email.delivered', id, {}, { alt: 400 }), 400);
    a.equal((await fetch(url, { method: 'POST', body: '{}' })).status, 400);
    a.equal((await stand('Dana', 'steht'))[0], 'raus');
    // Verzögert, dann zugestellt. Eine verspätete Meldung „verzögert“ ändert nichts mehr, Unbekanntes wird nur bestätigt.
    await melde('email.delivery_delayed', id);
    a.deepEqual(await stand('Dana', 'steht'), ['spaeter', 'auto']);
    await melde('email.delivered', id);
    await melde('email.delivery_delayed', id);
    await melde('email.delivered', id);
    a.deepEqual(await stand('Dana', 'steht'), ['da', 'auto']);
    a.equal(await melde('email.bounced', 'unbekannt', perm), 200);
    a.equal(await melde('email.opened', id), 200);
    // Kommt nicht an: steht zum Selberschicken in der Liste, der Wortlaut wird nicht gespeichert, die nächste Nachricht geht nicht mehr an diese Adresse
    b = await fest('Rolf');
    await melde('email.bounced', b.post.steht.id, perm);
    b = await hol('Rolf');
    a.deepEqual(
      [b.post.steht.st, b.post.steht.grund, b.msg.steht, b.mailTot, b.err],
      ['nicht', 'adresse', 'offen', true, undefined],
    );
    a(!JSON.stringify(b).includes('geheim@'));
    {
      const vor = post.length;
      await gut(op('cancel', { id: b.id }));
      await warte(500);
      a.equal((await hol('Rolf')).msg.absage, 'offen');
      a(!post.slice(vor).some(p => p.path === '/emails' && p.body.includes('rolf@')));
    }
    // Neue Adresse: ab dann geht es wieder von selbst
    b = await fest('Nele');
    await melde('email.suppressed', b.post.steht.id);
    a.equal((await hol('Nele')).post.steht.grund, 'sperre');
    await gut(op('email', { id: b.id, email: 'nele2@post.test' }));
    a.equal((await hol('Nele')).mailTot, undefined);
    await gut(op('cancel', { id: b.id }));
    await bis(async () => (await hol('Nele')).post.absage);
    a.equal((await hol('Nele')).msg.absage, 'auto');
    // Volles Postfach und Höchstzahl: melden, aber die Adresse gilt weiter
    b = await fest('Vera');
    await melde('email.bounced', b.post.steht.id, { bounce: { type: 'Transient', subType: 'MailboxFull' } });
    b = await hol('Vera');
    a.deepEqual([b.post.steht.grund, b.msg.steht, b.mailTot], ['voll', 'offen', undefined]);
    b = await fest('Lena');
    await melde('email.failed', b.post.steht.id, { failed: { reason: 'reached_daily_quota' } });
    a.equal((await hol('Lena')).post.steht.grund, 'limit');
    // Späte Meldung nach einer Absage oder wenn schon am Telefon geklärt: keine Aufgabe mehr
    b = await fest('Otto');
    await gut(op('cancel', { id: b.id }));
    await melde('email.bounced', b.post.steht.id, perm);
    a.deepEqual(await stand('Otto', 'steht'), ['nicht', undefined]);
    // Beim Verschieben zählt nur die jüngere Nachricht
    b = await fest('Mona');
    {
      let ziel = b.d,
        r;
      do {
        ziel = T.add(ziel, 1);
        r = await op('move', { id: b.id, d: ziel, s: b.s });
      } while (r.s === 409 && T.diff(b.d, ziel) < 30);
      a.equal(r.s, 200);
    }
    await bis(async () => (await hol('Mona')).post?.verschoben);
    await melde('email.bounced', b.post.steht.id, perm);
    a.deepEqual(await stand('Mona', 'steht'), ['nicht', 'auto']);
    await melde('email.bounced', (await hol('Mona')).post.verschoben.id, perm);
    a.deepEqual(await stand('Mona', 'verschoben'), ['nicht', 'offen']);
    // Der Link zum Bestätigen kam nicht an: Aus der Buchung wird eine Anfrage, die nicht nach 30 Minuten verfällt
    b = await buche('Uwe', { via: 'mail' });
    a.equal(b.st, 'verify');
    await bis(async () => (await hol('Uwe')).post?.bestaetigen);
    await melde('email.bounced', (await hol('Uwe')).post.bestaetigen.id, perm);
    b = await hol('Uwe');
    a.deepEqual([b.st, b.until > Date.now(), b.mailTot], ['req', true, true]);
    await gut(op('confirm', { id: b.id }));
    a.deepEqual([(await hol('Uwe')).st, (await hol('Uwe')).msg.steht], ['ok', 'offen']);
    // Die Meldung ist schneller als die Antwort auf das Verschicken
    haken.schnell = true;
    b = await buche('Flora');
    await gut(op('confirm', { id: b.id }));
    await bis(async () => (await hol('Flora')).post?.steht?.st === 'da');
    haken.schnell = false;
    // Löschen nimmt den Stand mit, eine spätere Meldung legt nichts neu an. Wird der Resend-Schlüssel entfernt, verschwindet auch der Eintrag dort.
    const l = await gut(op('kundeSuche', { id: b.id })),
      ids = l.termine.map(x => x.id);
    await gut(op('kundeLoeschen', { id: b.id, ids, gesehen: ids }));
    a.equal(await melde('email.bounced', b.post?.steht?.id || 'weg', perm), 200);
    a.equal(await hol('Flora'), undefined);
    await gut(op('secret', { name: 'resend', value: '' }));
    a.deepEqual(haken.l, []);
    a.equal((await verwaltung()).has.resendHook, false);
    a.equal((await verwaltung()).probe, undefined);
  }

  // Zu viele Passwortversuche
  let gesperrt = 0;
  for (let i = 0; i < 10; i++)
    if ((await req('/api/login', { password: 'falschfalsch' }, { from: '10.9.0.1' })).s === 429) gesperrt++;
  a(gesperrt >= 2);
  // Zeiten merken, nur mit Zustimmung. Steht am Schluss, weil dabei alte Termine gelöscht werden.
  {
    const heute = T.wien(Date.now()).d,
      H = '0664 7000001',
      war = (name, tage, s, x = {}) =>
        gut(op('testBesuch', { name, phone: H, svc: 'herren', d: T.add(heute, -tage), s, ...x })),
      stamm = async () => (await verwaltung()).stamm,
      weg = d => gut(op('testTag', { d, nurLoeschen: true })),
      zeile = async name => (await verwaltung()).rows.filter(b => b.name === name).at(-1);
    await war('Anna Stamm', 20, 1080);
    await war('Anna Stamm', 13, 720);
    await war('Anna Stamm', 6, 600, { st: 'no' });
    await war('Ben Stamm', 10, 600);
    await war('', 9, 660);
    await gut(op('testBesuch', { name: 'Ohne Nummer Zwei', svc: 'herren', d: T.add(heute, -5), s: 600 }));
    a.equal((await op('merken', { id: (await zeile('Ohne Nummer Zwei')).id })).s, 400);
    a.equal(
      (await op('merken', { id: (await verwaltung()).rows.find(b => b.phone === H && b.name === 'Telefonkunde').id }))
        .s,
      400,
    );
    a.equal((await req('/api/admin/op', { op: 'merken', id: 'x' })).s, 401);
    const id = (await zeile('Anna Stamm')).id;
    await gut(op('merken', { id }));
    await gut(op('merken', { id }));
    let l = await stamm();
    a.deepEqual(
      l.map(k => [k.name, k.seit, k.war, k.zeiten]),
      [['Anna Stamm', heute, null, []]],
      'nur einmal, und solange der Termin da ist, nichts doppelt',
    );
    a(!/Anna Stamm|0664 7000001/.test(JSON.stringify((await req('/api/state')).j)));
    const letzter = T.add(heute, -13);
    await weg(T.add(heute, 11));
    a.deepEqual((await stamm())[0].zeiten, [[T.wd(T.add(heute, -20)), 1080, 'herren']]);
    await weg(T.add(heute, 11));
    a.equal((await stamm())[0].zeiten.length, 1, 'zählt nur einmal');
    await weg(T.add(heute, 60));
    [l] = await stamm();
    a.deepEqual(
      [l.war.d, l.war.s, l.zeiten],
      [
        letzter,
        720,
        [
          [T.wd(letzter), 720, 'herren'],
          [T.wd(T.add(heute, -20)), 1080, 'herren'],
        ],
      ],
      'nicht gekommen und Ben zählen nicht',
    );
    a(!(await verwaltung()).rows.some(b => b.phone === H));
    // Auf Wunsch löschen findet auch, was nur noch gemerkt ist
    {
      const [t] = (await gut(op('kundeFinden', { q: 'Ana Stamm' }))).treffer;
      a.deepEqual([t.name, t.stamm, t.anzahl, t.gewohnt], ['Anna Stamm', true, 0, false]);
      const f = (await gut(op('kundeSuche', t.wer))).erinnerungen;
      a.deepEqual(
        f.map(w => [w.id, w.name, w.d]),
        [[l.id, 'Anna Stamm', letzter]],
      );
      a.equal(
        (await gut(op('kundeSuche', { phone: '0664 7999999' }))).erinnerungen.length,
        0,
        'fremde Nummer findet nichts',
      );
      await gut(op('kundeLoeschen', { ...t.wer, ids: [l.id], gesehen: [l.id] }));
      a.deepEqual(await stamm(), []);
    }
    // Widerruf, zwölf Monate nach dem letzten Besuch, und ohne je da gewesen zu sein
    await war('Cora Stamm', 3, 600);
    const c = (await zeile('Cora Stamm')).id;
    await gut(op('merken', { id: c }));
    await gut(op('merkenWeg', { stamm: (await stamm())[0].id }));
    a.deepEqual(await stamm(), []);
    await gut(op('merken', { id: c }));
    const ende = T.wiederAm(T.add(heute, -3), { n: 12, e: 'm' });
    await weg(ende);
    a.equal((await stamm()).length, 1);
    await weg(T.add(ende, 1));
    a.deepEqual(await stamm(), []);
    await war('Dora Stamm', 2, 600, { st: 'no' });
    await gut(op('merken', { id: (await zeile('Dora Stamm')).id }));
    await weg(T.add(heute, 28));
    a.equal((await stamm()).length, 1);
    await weg(T.add(heute, 29));
    a.deepEqual(await stamm(), [], 'nie da gewesen');
    // Familie mit einer Nummer: Zustimmung, Widerruf und Löschen gelten nur für die eine Person
    {
      const namen = async () => (await stamm()).map(k => k.name).sort(),
        merken = async name => gut(op('merken', { id: (await zeile(name)).id }));
      await war('Eva Huber', 12, 1080);
      await war('Eva Huber-Mayer', 11, 720);
      await war('Eva', 10, 600);
      await war('Fritz Huber', 9, 540);
      await merken('Eva Huber');
      a.deepEqual(await namen(), ['Eva Huber']);
      await merken('Eva Huber-Mayer');
      await merken('Fritz Huber');
      a.deepEqual(await namen(), ['Eva Huber', 'Eva Huber-Mayer', 'Fritz Huber'], 'jede für sich');
      await gut(op('merkenWeg', { stamm: (await stamm()).find(k => k.name === 'Eva Huber-Mayer').id }));
      a.deepEqual(await namen(), ['Eva Huber', 'Fritz Huber']);
      const eva = (await zeile('Eva Huber')).id,
        f = await gut(op('kundeSuche', { id: eva })),
        alle = [...f.termine, ...f.erinnerungen].map(x => x.id),
        merk = f.erinnerungen.find(w => w.name === 'Eva Huber').id;
      a.equal(alle.length, 6, 'die Vorschau zeigt die ganze Familie');
      await war('Fritz Huber', 8, 540);
      a.equal((await op('kundeLoeschen', { id: eva, ids: [eva, merk], gesehen: alle })).s, 409, 'veraltete Vorschau');
      a.deepEqual(await namen(), ['Eva Huber', 'Fritz Huber']);
      const neu = await gut(op('kundeSuche', { id: eva }));
      await gut(
        op('kundeLoeschen', {
          id: eva,
          ids: [eva, merk],
          gesehen: [...neu.termine, ...neu.erinnerungen].map(x => x.id),
        }),
      );
      a.deepEqual(await namen(), ['Fritz Huber']);
      a.deepEqual(
        (await verwaltung()).rows
          .filter(b => b.phone === H)
          .map(b => b.name)
          .sort(),
        ['Eva', 'Eva Huber-Mayer', 'Fritz Huber', 'Fritz Huber'],
      );
      await weg(T.add(heute, 60));
      a.deepEqual(
        (await stamm()).map(k => [k.name, k.zeiten]),
        [
          [
            'Fritz Huber',
            [
              [T.wd(T.add(heute, -8)), 540, 'herren'],
              [T.wd(T.add(heute, -9)), 540, 'herren'],
            ],
          ],
        ],
        'nur die eigenen Besuche',
      );
    }
    // Vereinbarter Rhythmus: nur mit Zustimmung, je Person und Angebot, bleibt über das Löschen der Termine hinaus und verschwindet mit dem Widerruf
    {
      for (const k of await stamm()) await gut(op('merkenWeg', { stamm: k.id }));
      const J = { n: 24, e: 'm' },
        takt = (id, svc, takt) => op('stammTakt', { stamm: id, svc, takt }),
        holen = async name => (await stamm()).find(k => k.name === name);
      await war('Gabi Rhythmus', 4, 720);
      await war('Hugo Rhythmus', 5, 720);
      for (const name of ['Gabi Rhythmus', 'Hugo Rhythmus']) await gut(op('merken', { id: (await zeile(name)).id }));
      const { id } = await holen('Gabi Rhythmus');
      a.equal((await takt('gibtsnicht', 'herren', J)).s, 409);
      a.equal((await takt(id, 'gibtsnicht', J)).s, 400);
      a.equal((await takt(id, 'herren', { n: 25, e: 'm' })).s, 400);
      a.equal((await req('/api/admin/op', { op: 'stammTakt', stamm: id, svc: 'herren', takt: J })).s, 401);
      await gut(takt(id, 'herren', J));
      await gut(takt(id, 'bart', { n: 2, e: 'w' }));
      a.deepEqual((await holen('Gabi Rhythmus')).je, { herren: { takt: J }, bart: { takt: { n: 2, e: 'w' } } });
      await gut(takt(id, 'bart', null));
      a.deepEqual((await holen('Hugo Rhythmus')).je, {}, 'gilt nur für Gabi');
      a(!JSON.stringify((await req('/api/state')).j).includes('Gabi'));
      const da = T.add(heute, -4);
      await weg(T.add(heute, 60));
      a.deepEqual((await holen('Gabi Rhythmus')).je, { herren: { takt: J, d: da, s: 720 } });
      a(!(await verwaltung()).rows.some(b => b.phone === H));
      {
        const {
          erinnerungen: [w],
        } = await gut(op('kundeSuche', { phone: H }));
        a.deepEqual(
          w.je.map(x => [x.d, x.takt]),
          [[da, J]],
          'steht in der Löschvorschau',
        );
      }
      await weg(T.add(T.wiederAm(da, { n: 12, e: 'm' }), 5));
      a.deepEqual(
        (await stamm()).map(k => k.name),
        ['Gabi Rhythmus'],
        'Hugo hat keinen langen Rhythmus',
      );
      const ende = T.wiederAm(T.wiederAm(da, J), { n: 3, e: 'm' });
      await weg(ende);
      a.equal((await stamm()).length, 1);
      await weg(T.add(ende, 1));
      a.deepEqual(await stamm(), []);
      await war('Gabi Rhythmus', 4, 720);
      await gut(op('merken', { id: (await zeile('Gabi Rhythmus')).id }));
      const neu = await holen('Gabi Rhythmus');
      await gut(takt(neu.id, 'herren', J));
      await gut(op('merkenWeg', { stamm: neu.id }));
      a.deepEqual(await stamm(), [], 'Widerruf löscht auch den Rhythmus');
      a.equal((await takt(neu.id, 'herren', J)).s, 409);
    }
  }
  console.log('Servertests ok');
} finally {
  await runter().catch(() => {});
  mock.close();
  rmSync(daten, { recursive: true, force: true });
}
