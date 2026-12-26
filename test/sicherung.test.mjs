// Prüft die Wiederherstellung nach einem Totalverlust: Eine Installation wird gesichert und gelöscht, eine zweite mit eigenem Speicher, eigenem APP_SECRET
// und eigenem Kundenschlüssel macht damit weiter. Alles liegt nur auf diesem Rechner, mit erfundenen Daten.
import { createHmac } from 'node:crypto';
import a from 'node:assert/strict';
import { DABEI, OHNE, WERTE, WERTE_OHNE, WERTE_TEILE, WERTE_TEILE_OHNE } from '../src/salon/tabellen.js';
import { tresor } from '../src/tresor.js';
import { T, installation, warte, zufall } from './umgebung.mjs';

const PNG =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  mail = 'geheimpost@test.at',
  G = 'Geheimname',
  resend = 're_nur_ein_test_123456';
let A, B;
try {
  A = await installation(8797);
  await A.gut(A.op('branche', { branche: 'friseur' }));
  await A.gut(
    A.op('cfg', {
      set: {
        salon: { name: 'Salon Test', phone: '05572 1' },
        web: true,
        setup: 9,
        sicher: 10,
        concierge: { an: true, phone: '0664 7776665' },
      },
    }),
  );
  {
    const { services } = (await A.verwaltung()).cfg;
    await A.gut(
      A.op('cfg', {
        set: { services: services.map((s, i) => (i ? s : { ...s, bildNeu: { gross: PNG, klein: PNG } })) },
      }),
    );
  }
  await A.gut(A.op('logo', { daten: PNG }));
  for (const art of ['titel', 'portrait']) await A.gut(A.op('foto', { art, daten: PNG }));
  T.configure((await A.verwaltung()).cfg);
  const heute = T.wien(Date.now()).d,
    [d, d2] = Array.from({ length: 21 }, (_, i) => T.add(heute, i + 6)).filter(x => T.hours(x) && T.wd(x) < 6),
    s = T.hours(d)[0],
    kunde = (n, d, s, x) => ({
      d,
      s,
      svc: 'bart',
      name: G + ' ' + n,
      phone: '066444433' + n,
      via: 'wa',
      lang: 'de',
      ...x,
    });
  // Ein bestätigter Termin mit Link, eine offene Anfrage, eigene Zeit, gemerkte Zeiten, eine Sperre und ein übersetzter Text
  const { token } = await A.gut(A.req('/api/book', kunde(11, d, s))),
    id = (await A.zeile(token)).id;
  await A.gut(A.op('confirm', { id }));
  await A.gut(A.op('notiz', { id, notiz: G + 'notiz' }));
  await A.gut(A.op('merken', { id }));
  // Dazu ein alter Besuch und ein vereinbarter Rhythmus. Nach dem Aufräumen bleibt davon nur, was beim Kunden gemerkt ist.
  const { name, phone } = await A.zeile(token),
    takt = { n: 5, e: 'w' };
  await A.gut(A.op('testBesuch', { name, phone, svc: 'herren', d: T.add(heute, -40), s: 720 }));
  await A.gut(A.op('stammTakt', { stamm: (await A.verwaltung()).stamm[0].id, svc: 'herren', takt }));
  await A.gut(A.op('testTag', { d: heute, nurLoeschen: true }));
  const offen = await A.gut(A.req('/api/book', kunde(12, d2, s)));
  await A.gut(A.op('block', { from: d, to: d, s: s + 180, e: s + 240, titel: G + ' privat' }));
  await A.gut(A.op('testBesuch', { d: T.add(heute, -20), s, svc: 'bart', name: G + ' 11', phone: '06644443311' }));
  await A.gut(A.op('testBesuch', { d: T.add(heute, -29), s, svc: 'bart', name: G + ' alt', phone: '06644443319' }));
  await A.gut(A.op('sperren', { phone: '0664 4443318', name: G + ' gesperrt' }));
  await A.gut(A.op('spracheText', { code: 'de', key: 'app.start', text: 'Heim' }));
  await A.gut(A.op('secret', { name: 'resend', value: resend }));
  a.equal((await A.req('/api/admin/sicherung')).s, 401, 'nur angemeldet');
  a.equal((await A.req('/api/admin/sicherung', { datei: {} })).s, 401);
  a.equal((await A.verwaltung()).leer, false);

  // Was die Oberfläche nicht direkt anlegt: Gutschein, Zahlungsbeleg, übliche Zeiten, Erinnerung, eine offene Nachricht. Das ergänzt der Test in der Datei.
  const r = await A.req('/api/admin/sicherung', null, true);
  a.equal(r.s, 200);
  a.match(r.h.get('content-disposition'), /^attachment; filename="termin-sicherung-\d{4}-\d\d-\d\d\.json"$/);
  const datei = r.j,
    vorher = await A.verwaltung();
  a(vorher.gesichert > Date.now() - 6e4);
  a(
    !/Geheim|geheimpost|4443|7776665/.test(JSON.stringify({ ...datei, bilder: 0 })) &&
      !JSON.stringify(datei).includes(token),
    'in der Datei ist nichts über Kunden lesbar',
  );
  for (const k of [A.schluessel, A.appSecret, resend, 'geheim-geheim']) a(!JSON.stringify(datei).includes(k));
  const inhalt = tresor(A.schluessel).auf('sicherung', datei.z);
  a(!JSON.stringify(inhalt).includes(resend), 'Schlüssel fremder Dienste sind nicht dabei');
  const hm = (zweck, x) =>
      createHmac('sha256', A.appSecret)
        .update(zweck + x)
        .digest('hex')
        .slice(0, 32),
    wer = hm('wieder:', T.phoneKey('06644443311')),
    aus = hm('aus:', mail);
  inhalt.gutscheine.push({ code: 'GS-TESTTEST', betrag: 20, erstellt: 1, benutzt: null });
  inhalt.zahlungen.push({ sid: 'cs_1', zeit: Date.now(), betrag: 20, art: 'anzahlung', termin: null });
  inhalt.gewohnt.push({ id: 'g1', bis: T.add(heute, 90), wer, aus, svc: 'bart', zeiten: [[1, 600]] });
  inhalt.wieder.push({ id: 'w1', email: mail, seit: 1, wer, svc: 'bart', lang: 'de', d: heute, s, termin: 'fort' });
  inhalt.termine.find(b => b.id === id).msg.steht = 'auto';
  inhalt.ausgang.push({
    id: 'n1',
    art: 'mail',
    termin: id,
    data: JSON.stringify({ kind: 'steht', extra: '' }),
    ab: 1,
    versuche: 0,
  });
  inhalt.termine.find(b => b.token === offen.token).until = 1; // gesichert vor langer Zeit
  datei.z = tresor(A.schluessel).zu('sicherung', inhalt);

  // Jede Tabelle und jeder Eintrag ist entweder in der Sicherung oder bewusst ausgelassen
  await A.runter();
  A.db(db => {
    a.deepEqual(
      db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT GLOB '_cf*' AND name NOT GLOB '__miniflare*'",
        )
        .all()
        .map(x => x.name)
        .sort(),
      [...DABEI, ...OHNE].sort(),
      'Neue Tabelle: bitte in die Sicherung aufnehmen, siehe src/salon/tabellen.js',
    );
    for (const { k } of db.prepare('SELECT k FROM werte').all())
      a(
        [...WERTE, ...WERTE_OHNE].includes(k) || [...WERTE_TEILE, ...WERTE_TEILE_OHNE].some(p => k.startsWith(p)),
        `Neuer Eintrag „${k}“ in werte: bitte in src/salon/tabellen.js einordnen`,
      );
  });
  await A.weg(); // Totalverlust

  // Frische Installation. Der alte Link führt ins Leere, bis die Sicherung eingespielt ist.
  B = await installation(8798);
  a.notEqual(B.schluessel, A.schluessel);
  a.notEqual(B.appSecret, A.appSecret);
  a.equal((await B.req('/api/t/' + token)).s, 404);
  a.equal((await B.verwaltung()).leer, true);
  const spiel = (x = {}) => B.req('/api/admin/sicherung', { datei, schluessel: A.schluessel, ...x }, true),
    nein = async (x, status, field) => {
      const r = await spiel(x);
      a.deepEqual([r.s, r.j.field], [status, field], JSON.stringify(r.j));
    };
  await nein({ schluessel: '' }, 400, 'schluessel');
  await nein({ schluessel: zufall() }, 400, 'schluessel');
  await nein({ schluessel: 'kurz' }, 400, 'schluessel');
  await nein({ datei: { hallo: 1 } }, 400, 'datei');
  await nein({ datei: { ...datei, format: 2 } }, 400, 'datei');
  await nein({ datei: { ...datei, z: datei.z.slice(0, -40) + 'A'.repeat(40) } }, 400, 'schluessel');
  await nein({ datei: { ...datei, bilder: { logo: { typ: 'text/html', b64: 'AAAA' } } } }, 400, undefined);
  a.equal((await B.verwaltung()).leer, true, 'nach einem Fehler ist nichts halb eingespielt');
  const erg = await B.gut(spiel());
  a.equal(erg.termine, 2);
  await warte(1500);

  // Der bekannte Termin ist vollständig da, der alte Link öffnet ihn
  const v = await B.verwaltung(),
    b = v.rows.find(x => x.id === id),
    alt = vorher.rows.find(x => x.id === id);
  a.deepEqual({ ...b, msg: 0, err: 0 }, { ...alt, msg: 0, err: 0 });
  a.equal(b.notiz, G + 'notiz');
  const link = await B.gut(B.req('/api/t/' + token));
  a.deepEqual([link.d, link.s, link.st], [d, s, 'ok']);
  a.equal(b.msg.steht, 'offen', 'eine unverschickte Nachricht wartet auf den Betrieb');
  a.match(b.err, /War beim Sichern/);
  {
    const x = v.rows.find(x => x.token === offen.token);
    a.equal(x.st, 'req');
    a(x.until > Date.now() + 24 * 36e5, 'offene Anfragen bekommen eine neue Frist');
  }
  // Gemerkte Zeiten, Sperre, Concierge, Einstellungen, Texte und Bilder
  a.deepEqual(
    v.stamm.map(({ id, ...k }) => k),
    vorher.stamm.map(({ id, ...k }) => k),
  );
  a.equal(v.stamm.length, 1);
  a.deepEqual(
    [v.stamm[0].name, v.stamm[0].v, v.stamm[0].je, v.stamm[0].zeiten],
    [name, 2, { herren: { takt, d: T.add(heute, -40), s: 720 } }, [[T.wd(T.add(heute, -40)), 720, 'herren']]],
    'Zustimmung, Rhythmus und Zeiten je Angebot sind mit umgezogen',
  );
  a.deepEqual(v.cfg.sperrliste, vorher.cfg.sperrliste);
  a.deepEqual({ ...v.cfg, web: 0, base: 0 }, { ...vorher.cfg, web: 0, base: 0 });
  a.equal(v.cfg.base, B.U, 'Links tragen die Adresse der neuen Installation');
  a.equal(v.abo.split('/').at(-1), vorher.abo.split('/').at(-1), 'das Kalender-Abo gilt weiter');
  a.equal((await B.gut(B.req('/api/sprache/de'))).texte['app.start'], 'Heim');
  a.deepEqual(
    (
      await Promise.all(
        ['/api/logo', '/api/foto/titel', '/api/foto/portrait', '/api/bild/' + v.cfg.services[0].id].map(p => B.req(p)),
      )
    ).map(r => [r.s, r.h.get('content-type')]),
    Array(4).fill([200, 'image/png']),
  );
  // Passwort und fremde Schlüssel sind die der neuen Installation. Es geht nichts von selbst raus.
  a.deepEqual([v.has.resend, v.on.mail, v.cfg.web], [false, false, false]);
  a.equal(
    (await B.req('/api/book', kunde(13, d2, s + 60))).s,
    403,
    'Online-Buchung bleibt aus, bis der Betrieb sie einschaltet',
  );
  // Kennungen, die am alten APP_SECRET hängen: der Kunde ist wiederzuerkennen, und schon verschickte Abmeldelinks gelten
  a.deepEqual(
    (await B.gut(B.op('kundeSuche', { phone: '0664 4443311' }))).erinnerungen.map(x => x.id).sort(),
    ['g1', 'w1', v.stamm[0].id].sort(),
  );
  await B.gut(B.req('/api/aus/' + aus, {}));
  a.deepEqual(
    (await B.gut(B.op('kundeSuche', { phone: '0664 4443311' }))).erinnerungen.map(x => x.id),
    [v.stamm[0].id],
  );

  // Weiterarbeiten: Die belegte Zeit bleibt belegt, der Kunde verschiebt über den alten Link, dann ist sie frei und ein anderer bucht sie
  await B.gut(B.op('cfg', { set: { web: true } }));
  a.equal((await B.req('/api/book', kunde(14, d, s))).s, 409);
  const um = await B.gut(B.req(`/api/t/${token}/move`, { d: d2, s: s + 120 }));
  a.deepEqual([um.d, um.s, um.st], [d2, s + 120, 'ok']);
  a.equal((await B.gut(B.req('/api/book', kunde(14, d, s)))).st, 'req');
  // Ein zweites Mal geht nicht, sonst überschriebe die alte Sicherung den neuen Stand
  await nein({}, 409, undefined);
  a.equal((await B.zeile(token)).d, d2);
  // Tägliche Löschung gilt auch für Eingespieltes
  await B.gut(B.op('testTag', { d: T.add(heute, 2), nurLoeschen: true }));
  a(!(await B.verwaltung()).rows.some(x => x.name === G + ' alt'));
  // Eine Sicherung der neuen Installation trägt die alten Kennungen weiter
  a.equal(
    tresor(B.schluessel).auf('sicherung', (await B.gut(B.req('/api/admin/sicherung', null, true))).z).kennung,
    A.appSecret,
  );
  await B.runter();
  B.db(db => {
    const t = JSON.stringify(
      ['termine', 'wieder', 'gewohnt', 'stamm', 'ausgang', 'werte'].map(t => db.prepare(`SELECT * FROM ${t}`).all()),
    );
    a(!/Geheim|geheimpost|4443/.test(t), 'eingespielte Daten sind mit dem neuen Schlüssel verschlüsselt');
    for (const k of [A.schluessel, A.appSecret, token]) a(!t.includes(k));
  });
  // Zeilen mit [wrangler: schreibt die Testumgebung selbst, sie nennt jede aufgerufene Adresse
  for (const x of [A, B]) {
    const l = x
      .log()
      .split('\n')
      .filter(z => !z.includes('[wrangler:'))
      .join('\n');
    for (const k of [A.schluessel, A.appSecret, token, G]) a(!l.includes(k), 'nichts davon steht im Protokoll');
  }
  console.log('Sicherung ok');
} finally {
  await A?.weg();
  await B?.weg();
}
