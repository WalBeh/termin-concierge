// Der echte Server der App (src/salon.js), aber im Browser und mit erfundenen Daten. Nichts verlässt diese Seite, beim Neuladen beginnt alles von vorn.
import { Salon } from '../../src/salon.js';
import { DESIGNS } from '../../oberflaeche/designs/index.js';
const T = globalThis.Termin,
  HER = 'https://salon-muster.example';
crypto.subtle.timingSafeEqual ??= (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

function speicher(db) {
  const sql = {
    exec(q, ...a) {
      if (!a.length && q.includes(';')) {
        db.exec(q);
        return { toArray: () => [], rowsWritten: 0 };
      }
      const s = db.prepare(q),
        l = [];
      try {
        s.bind(a.map(x => x ?? null));
        while (s.step()) l.push(s.getAsObject());
      } finally {
        s.free();
      }
      return { toArray: () => l, one: () => l[0], rowsWritten: db.getRowsModified() };
    },
  };
  let wecker = null,
    tiefe = 0;
  return {
    sql,
    getAlarm: async () => wecker,
    setAlarm: async t => {
      wecker = t;
    },
    deleteAlarm: async () => {
      wecker = null;
    },
    transactionSync(f) {
      const n = 't' + tiefe++;
      db.run('SAVEPOINT ' + n);
      try {
        const r = f();
        db.run('RELEASE ' + n);
        return r;
      } catch (e) {
        db.run(`ROLLBACK TO ${n}; RELEASE ${n}`);
        throw e;
      } finally {
        tiefe--;
      }
    },
  };
}

const zufall = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => (x % 36).toString(36)).join(''),
  leitungen = [],
  keks = { kunde: {}, betrieb: {} };
let salon,
  nr = 0;
const cookies = r =>
  Object.entries(keks[r])
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
// Stellt eine Anfrage an den Server, so wie es sonst über das Netz ginge
async function anfrage(rolle, pfad, text, mehr = {}) {
  const kopf = {
    origin: HER,
    cookie: cookies(rolle),
    'cf-connecting-ip': `10.0.${++nr >> 8}.${nr & 255}`,
    'content-type': 'application/json',
    ...mehr,
  };
  const r = await salon.fetch({
    url: HER + pfad,
    method: text == null ? 'GET' : 'POST',
    headers: { get: k => kopf[k.toLowerCase()] ?? null },
    body: text == null ? null : new Blob([text]).stream(),
    text: async () => text,
    json: async () => JSON.parse(text),
  });
  for (const c of r.headers.cookies) {
    const [k, v] = c.split(';')[0].split(/=(.*)/s);
    if (/Max-Age=0/.test(c)) delete keks[rolle][k];
    else keks[rolle][k] = v;
  }
  return r;
}
async function leitung(rolle, empfang) {
  const r = await anfrage(rolle, '/api/live' + (rolle === 'betrieb' ? '?admin=1' : ''), null, { upgrade: 'websocket' });
  if (!r.webSocket) return () => {};
  r.webSocket.empfang = empfang;
  return () => {
    const i = leitungen.findIndex(l => l.ws === r.webSocket.server);
    if (i >= 0) leitungen.splice(i, 1);
  };
}

const bild = async f => {
  const b = await (await globalThis.fetch(f)).blob();
  return new Promise(r => {
    const l = new FileReader();
    l.onload = () => r(l.result);
    l.readAsDataURL(b);
  });
};

/* ---------- Erfundene Daten ----------
   Die Nummern sind bei der Bundesnetzagentur für Film und Fernsehen reserviert (0171 39200 00 bis 99), sie gehören niemandem. */
async function fuellen(code) {
  const ruf = async (rolle, pfad, x) => {
    const r = await anfrage(rolle, pfad, x && JSON.stringify(x)),
      j = JSON.parse(r.body);
    if (r.status !== 200) throw new Error(`${x?.op || pfad}: ${j.error}`);
    return j;
  };
  const op = (o, x = {}) => ruf('betrieb', '/api/admin/op', { op: o, ...x }),
    stand = () => ruf('betrieb', '/api/admin');
  await ruf('betrieb', '/api/start', { code, password: zufall(20) });
  await op('branche', { branche: 'friseur' });
  const { cfg } = await stand(),
    takt = { herren: { n: 5, e: 'w' }, bart: { n: 3, e: 'w' }, farbe: { n: 2, e: 'm' } };
  await op('cfg', {
    set: {
      salon: {
        name: 'Salon Muster',
        owner: 'Erika Muster',
        street: 'Musterstraße 1',
        city: '6900 Musterstadt',
        phone: '+49 171 3920000',
        email: 'salon@muster.example',
      },
      services: cfg.services.map(s => (takt[s.id] ? { ...s, rhythmus: takt[s.id] } : s)),
      uebersetzen: false,
      web: true,
      setup: 9,
    },
  });
  await op('cfg', { set: { sprachen: { std: 'de', an: ['de', 'en', 'tr', 'it', 'es', 'fr', 'bs', 'ro', 'hu'] } } });
  for (const art of ['titel', 'portrait']) await op('foto', { art, daten: await bild(art + '.jpg') });
  const heute = T.wien(Date.now()).d,
    tage = [];
  for (let d = T.add(heute, 1); tage.length < 5; d = T.add(d, 1)) if (T.hours(d)) tage.push(d);
  const wer = (n, name) => ({ name, phone: '+49 171 39200' + String(n).padStart(2, '0') });
  const war = (n, name, wd, wochen, s, svc) =>
    op('testBesuch', { ...wer(n, name), d: T.add(T.weekOf(heute), wd - 1 - 7 * wochen), s, svc });
  for (const w of [1, 2, 3]) await war(11, 'Mehmet Yıldız', 2, w, 960, 'bart');
  await war(12, 'Anna Huber', 3, 4, 600, 'damen');
  await war(13, 'Lukas Hofer', 4, 3, 720, 'herren');
  await war(14, 'Sofia Rossi', 5, 2, 840, 'farbe');
  for (const [n, name, t, s, svc] of [
    [12, 'Anna Huber', 0, 540, 'damen'],
    [15, 'Jonas Gruber', 0, 660, 'herren'],
    [16, 'Elif Demir', 0, 840, 'farbe'],
    [17, 'Paul Winkler', 1, 600, 'bartschnitt'],
    [18, 'Maria Leitner', 1, 780, 'damen'],
    [13, 'Lukas Hofer', 2, 720, 'herren'],
    [19, 'Ben Fuchs', 2, 900, 'kinder'],
    [14, 'Sofia Rossi', 3, 600, 'farbe'],
    [20, 'Tarik Kaya', 4, 540, 'bart'],
  ])
    await op('add', { ...wer(n, name), d: tage[t], s, svc, ohne: true });
  await op('block', { from: tage[1], s: 720, e: 780, titel: 'Mittagessen' });
  for (const b of (await stand()).rows.filter(b => b.src === 'tel' && b.d >= tage[0] && b.st === 'ok'))
    await op('mark', { id: b.id, kind: 'steht', how: 'weg' });
  for (const [n, name, t, s, svc] of [
    [21, 'Clara Berger', 1, 540, 'damen'],
    [22, 'David Moser', 2, 600, 'herren'],
  ])
    await ruf('kunde', '/api/book', { ...wer(n, name), d: tage[t], s, svc, via: 'wa', lang: 'de' });
  keks.kunde = {};
  return tage[0];
}

// Der Salon steht in Österreich. Wer seine Nummer ohne Vorwahl aus Deutschland oder der Schweiz tippt, soll trotzdem weiterkommen.
function landesweit(text) {
  const x = JSON.parse(text),
    p = String(x.phone || '').trim();
  if (T.mobil(p) || !/^0[^0]/.test(p)) return text;
  const da = ['+49', '+41'].map(v => v + p.slice(1)).find(T.mobil);
  return da ? JSON.stringify({ ...x, phone: da }) : text;
}

export async function starte(initSqlJs) {
  const SQL = await initSqlJs({ locateFile: f => f }),
    code = zufall(24);
  salon = new Salon(
    {
      storage: speicher(new SQL.Database()),
      waitUntil: p => p?.catch?.(() => {}),
      setWebSocketAutoResponse() {},
      acceptWebSocket: (ws, tags) => leitungen.push({ ws, tags }),
      getWebSockets: t => leitungen.filter(l => !t || l.tags.includes(t)).map(l => l.ws),
    },
    { LOKAL: '1', NAME: 'demo', APP_SECRET: zufall(40), SETUP_CODE: code, KUNDEN_SCHLUESSEL: 'demo' },
  );
  const tag = await fuellen(code);
  const op = async x => JSON.parse((await anfrage('betrieb', '/api/admin/op', JSON.stringify(x))).body);
  // Dasselbe wie unter „Einstellungen“, „Aussehen“
  const aussehen = async design => op({ op: 'cfg', set: { look: { design } } });
  return {
    HER,
    tag,
    leitung,
    aussehen,
    DESIGNS: DESIGNS.map(({ id, name }) => ({ id, name })),
    anfrage: async (rolle, pfad, text) => {
      const r = await anfrage(rolle, pfad, pfad === '/api/book' ? landesweit(text) : text);
      return { status: r.status, body: r.body, typ: r.headers.get('content-type') || 'application/json' };
    },
  };
}
