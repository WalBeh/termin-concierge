// Prüft die Übersetzung der Angebote. Die KI ist nachgestellt: Sie antwortet richtig, langsam, mit Unsinn oder gar nicht. Buchen und Speichern müssen immer gehen.
import { createServer } from 'node:http';
import a from 'node:assert/strict';
import { brauchbar, lies } from '../src/uebersetzer.js';
import { T, installation, lausche, warte } from './umgebung.mjs';

// Was als Übersetzung durchgeht
for (const [q, t, code, ok] of [
  ['Ansatzfarbe', 'Ritocco radice', 'it', 1],
  ['Ab 2 cm, 90 Minuten', 'Da 2 cm, 90 minuti', 'it', 1],
  ['Ab 2 cm, 90 Minuten', 'Da 3 cm, 90 minuti', 'it', 0],
  ['Bart', 'Barba. '.repeat(20), 'it', 0],
  ['Bart', 'Barba <b>', 'it', 0],
  ['Bart', 'Barba\nBaffi', 'it', 0],
  ['Bart', 'Barba, vedi www.esempio.it', 'it', 0],
  ['Kopfmassage', 'Fejmasszázs is 포함', 'hu', 0],
  ['Bart', 'Брада', 'bs', 0],
  ['Bart', 'Борода', 'uk', 1],
  ['Bart', ' ', 'it', 0],
  ['Bart', 5, 'it', 0],
])
  a.equal(!!brauchbar(q, t, code), !!ok, `${q} → ${t}`);
const zwei = { x: 'Bart', y: 'Haare' },
  soll = { x: 'Barba', y: 'Capelli' };
for (const r of [
  { response: '{"1":"Barba","2":"Capelli"}' },
  { response: { 1: 'Barba', 2: 'Capelli' } },
  {
    choices: [
      { message: { content: 'Ecco:\n```json\n{"1":{"kind":"name","text":"Barba"},"2":{"text":"Capelli"}}\n```' } },
    ],
  },
  { response: '<think>{"1":"nein"}</think>{"1":"Barba","2":"Capelli"}' },
])
  a.deepEqual(lies(r, zwei, 'it'), soll);
for (const r of [
  null,
  undefined,
  {},
  { response: '' },
  { response: 'Leider nicht möglich' },
  { response: '{"1":' },
  { response: [] },
])
  a.deepEqual(lies(r, zwei, 'it'), {});
a.deepEqual(lies({ response: '{"1":"Barba"}' }, zwei, 'it'), { x: 'Barba' }, 'was fehlt, fehlt');

let art = 'gut',
  rufe = [],
  alle = '';
const ki = createServer((q, r) => {
  let b = '';
  q.on('data', x => (b += x)).on('end', async () => {
    const x = JSON.parse(b),
      texte = JSON.parse(x.messages.at(-1).content),
      wie = art,
      code = x.messages[0].content
        .match(/language: (\w+)/)[1]
        .slice(0, 2)
        .toLowerCase();
    alle += b;
    rufe.push({ modell: q.url, texte: Object.values(texte).map(t => t.text) });
    const out = (j, s = 200) => {
      r.writeHead(s, { 'Content-Type': 'application/json' });
      r.end(JSON.stringify(j));
    };
    if (wie === 'kaputt') return out({ message: 'Capacity temporarily exceeded' }, 500);
    if (wie === 'leer')
      return out({ error: { message: '3036: you have used up your daily free allocation of 10,000 neurons' } }, 429);
    if (wie === 'ersatz' && q.url.includes('gemma')) return out({ message: '5028 deprecated' }, 410);
    if (wie === 'ohnePruefer' && !q.url.includes('gemma')) return out({ message: 'weg' }, 500);
    if (wie === 'unsinn') return out({ response: 'Das kann ich leider nicht.' });
    if (wie === 'langsam') await warte(2500);
    out({
      choices: [
        {
          message: {
            content: JSON.stringify(
              Object.fromEntries(Object.entries(texte).map(([k, t]) => [k, t.draft || `${code}:${t.text}`])),
            ),
          },
        },
      ],
    });
  });
});
const kiPort = await lausche(ki);
let app;
try {
  app = await installation({ dienste: `http://127.0.0.1:${kiPort}` });
  const { gut, op, req, verwaltung } = app;
  const sprache = async c => gut(req('/api/sprache/' + c)),
    text = async (c, k) => (await sprache(c)).texte['inhalt.leistung.' + k],
    setze = (services, x = {}) => op('cfg', { set: { services }, ...x }),
    dienste = async () => (await verwaltung()).cfg.services;
  const bis = async (f, was) => {
      for (let i = 0; i < 80; i++) {
        if (await f()) return;
        await warte(100);
      }
      throw new Error('Kam nicht: ' + was);
    },
    ruhe = () => bis(async () => !(await verwaltung()).ki.offen, 'alles übersetzt');
  await gut(op('branche', { branche: 'friseur' }));
  await gut(op('cfg', { set: { web: true, setup: 9 } }));
  await warte(300);
  a.equal(rufe.length, 0, 'mit einer Sprache geht nichts an die KI');

  // Neues Angebot: nur was fehlt wird übersetzt, die mitgelieferten Namen bleiben
  await gut(op('cfg', { set: { sprachen: { std: 'de', an: ['de', 'de-sie', 'it', 'tr'] } } }));
  await warte(300);
  a.equal(rufe.length, 0, 'mitgelieferte Namen sind schon übersetzt');
  a.equal((await sprache('it')).ki, false, 'ohne KI kein Hinweis');
  const neu = { id: 'ansatz', name: 'Ansatzfarbe', info: 'Ab 2 cm Nachwuchs', icon: 'palette', price: 40, ort: 'hier' };
  await gut(setze([...(await dienste()), neu]));
  await ruhe();
  a.equal(await text('it', 'ansatz'), 'it:Ansatzfarbe');
  a.equal(await text('it', 'ansatz.info'), 'it:Ab 2 cm Nachwuchs');
  a.equal(await text('tr', 'ansatz'), 'tu:Ansatzfarbe');
  a.equal(await text('de-sie', 'ansatz'), 'Ansatzfarbe');
  a.equal(await text('it', 'herren'), 'Taglio uomo');
  a.deepEqual([rufe.length, rufe[0].texte], [4, ['Ansatzfarbe', 'Ab 2 cm Nachwuchs']]);
  a.deepEqual(
    [(await sprache('it')).ki, (await sprache('de')).ki],
    [true, false],
    'Hinweis nur, wo die KI übersetzt hat',
  );
  a.equal((await sprache('it')).texte['wahl.ki'], 'Tradotto in parte con l’IA');
  a.equal((await verwaltung()).luecken.it, 0);
  const b = await gut(req('/api/admin/angebot/ansatz', null, true));
  a.deepEqual(
    b.sprachen.map(s => [s.code, s.texte.map(t => t.art)]),
    [
      ['it', ['ki', 'ki']],
      ['tr', ['ki', 'ki']],
    ],
  );
  a.equal((await req('/api/admin/angebot/ansatz')).s, 401);

  // Ausgebessert: bleibt, auch wenn das Original geändert wird und der Betrieb es so will. Gefragt wird, bevor etwas gespeichert ist.
  await gut(op('spracheText', { code: 'it', key: 'inhalt.leistung.ansatz', text: 'Ritocco radice' }));
  a.equal(await text('it', 'ansatz'), 'Ritocco radice');
  const anders = async (name, x) =>
    gut(
      setze(
        (await dienste()).map(s => (s.id === 'ansatz' ? { ...s, name } : s)),
        x,
      ),
    );
  a.deepEqual((await anders('Ansatz färben', { fragen: true })).frage, ['Italiano']);
  a.equal(await text('de', 'ansatz'), 'Ansatzfarbe', 'noch nichts gespeichert');
  await anders('Ansatz färben', { behalten: true });
  await ruhe();
  a.deepEqual(
    [await text('de', 'ansatz'), await text('it', 'ansatz'), await text('tr', 'ansatz')],
    ['Ansatz färben', 'Ritocco radice', 'tu:Ansatz färben'],
  );
  await anders('Ansatz auffrischen', { behalten: false });
  await ruhe();
  a.equal(await text('it', 'ansatz'), 'it:Ansatz auffrischen');
  a.equal((await anders('Ansatz auffrischen', { fragen: true })).frage, undefined);
  // Herunterladen und wieder einfügen macht aus der KI keinen eigenen Text
  await gut(op('sprache', { md: (await gut(req('/api/admin/sprache/it', null, true))).md }));
  a.deepEqual((await gut(req('/api/admin/sprache/it', null, true))).eigen, []);

  // Langsam: Speichern wartet nicht, bis dahin steht das Original da. Wird währenddessen weitergearbeitet, zählt der letzte Stand.
  art = 'langsam';
  const t0 = Date.now();
  await anders('Erste Fassung');
  a(Date.now() - t0 < 1500, 'Speichern wartet nicht auf die KI');
  a.equal(await text('it', 'ansatz'), 'Erste Fassung');
  await anders('Zweite Fassung');
  art = 'gut';
  await ruhe();
  a.equal(await text('it', 'ansatz'), 'it:Zweite Fassung');

  // Eines der beiden Modelle fort: das andere reicht
  art = 'ohnePruefer';
  await anders('Ohne Prüfer');
  await ruhe();
  a.equal(await text('it', 'ansatz'), 'it:Ohne Prüfer');
  art = 'ersatz';
  rufe = [];
  await anders('Mit Ersatz');
  await ruhe();
  a.equal(await text('it', 'ansatz'), 'it:Mit Ersatz');
  a.deepEqual([...new Set(rufe.map(r => r.modell.split('/').at(-1)))], ['gemma-4-26b-a4b-it', 'gpt-oss-120b']);

  // Ausfall: Original, Buchen geht, die Verwaltung sagt warum
  art = 'kaputt';
  await anders('Während Ausfall');
  await bis(async () => (await verwaltung()).ki.grund === 'dienst', 'Ausfall gemeldet');
  a.equal(await text('it', 'ansatz'), 'Während Ausfall');
  a((await verwaltung()).luecken.it > 0);
  let d = T.add(T.wien(Date.now()).d, 1);
  while (!T.hours(d)) d = T.add(d, 1);
  await gut(
    req('/api/book', { name: 'Anna Test', phone: '0664 1234567', d, s: 600, svc: 'ansatz', via: 'wa', lang: 'it' }),
  );
  rufe = [];
  for (let i = 0; i < 5; i++) await verwaltung();
  await warte(300);
  a.equal(rufe.length, 0, 'wartet, statt ständig neu zu fragen');
  // Kontingent verbraucht: auch neues Speichern fragt heute nicht mehr nach, auf Wunsch schon
  art = 'leer';
  await gut(op('kiJetzt'));
  await bis(async () => (await verwaltung()).ki.grund === 'kontingent', 'Kontingent gemeldet');
  rufe = [];
  await anders('Morgen dann');
  await warte(300);
  a.equal(rufe.length, 0);
  a.equal(await text('it', 'ansatz'), 'Morgen dann');
  art = 'gut';
  await gut(op('kiJetzt'));
  await ruhe();
  a.equal(await text('it', 'ansatz'), 'it:Morgen dann');
  a.equal((await verwaltung()).ki.grund, null);

  // Unsinn: nach drei Versuchen ist Schluss, das Original bleibt, und der Betrieb sieht, was fehlt
  art = 'unsinn';
  rufe = [];
  await anders('Unübersetzbar');
  await ruhe();
  a.equal(await text('it', 'ansatz'), 'Unübersetzbar');
  a.equal((await verwaltung()).luecken.it, 1);
  a.equal(rufe.length, 12, 'zwei Sprachen, drei Versuche, zwei Modelle');
  art = 'gut';
  await gut(op('kiJetzt'));
  await ruhe();
  a.equal(await text('it', 'ansatz'), 'it:Unübersetzbar');

  // Ausgeschaltet: nur noch Original und eigene Texte, kein Hinweis. Wieder an: ohne neue Anfrage da.
  rufe = [];
  await gut(op('cfg', { set: { uebersetzen: false } }));
  a.deepEqual([await text('it', 'ansatz'), (await sprache('it')).ki], ['Unübersetzbar', false]);
  await gut(op('cfg', { set: { uebersetzen: true } }));
  await ruhe();
  a.equal(await text('it', 'ansatz'), 'it:Unübersetzbar');
  a.equal(rufe.length, 0);
  // Eigene Sprache ohne den Hinweis im Paket: Auch der kommt in dieser Sprache
  await gut(op('sprache', { md: '---\ncode: pl\nname: Polski\nflagge: pl\n---\n- app.weiter: Dalej\n' }));
  await gut(op('cfg', { set: { sprachen: { std: 'de', an: ['de', 'it', 'pl'] } } }));
  await ruhe();
  const pl = await sprache('pl');
  a.equal(pl.ki, true);
  a.equal(pl.texte['wahl.ki'], 'po:Teilweise mit KI übersetzt');
  // Nie Daten von Kunden
  a(!/Anna|1234567/.test(alle));
  console.log('Übersetzung ok');
} finally {
  await app?.weg();
  ki.close();
}
