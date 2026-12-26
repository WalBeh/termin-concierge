// Prüft die Frist für Anfragen, die der Betrieb nicht beantwortet, in einer echten lokalen Cloudflare-Umgebung. Es geht nichts nach draußen.
import a from 'node:assert/strict';
import { T, installation, warte } from './umgebung.mjs';

// Die Frist allein: Freitag 25.6.2027 bis Montag 28.6.2027, geöffnet Montag bis Freitag
{
  T.configure({ ...T.DEFAULTS, land: 'AT' });
  const fr = T.toMs('2027-06-25', 617),
    wien = ms => {
      const w = T.wien(ms);
      return [w.d, w.m];
    };
  a.deepEqual(
    wien(T.anfrageBis(fr, 48, '2027-07-05', 600)),
    ['2027-06-28', 630],
    'Sonntag ist zu, also Montag, aufgerundet auf die Viertelstunde',
  );
  a.deepEqual(
    wien(T.anfrageBis(fr, 48, '2027-06-28', 600)),
    ['2027-06-28', 570],
    'nie später als eine halbe Stunde vor dem Termin',
  );
  a.deepEqual(wien(T.anfrageBis(fr, 12, '2027-06-25', 680)), ['2027-06-25', 650]);
  a.deepEqual(wien(T.anfrageBis(T.toMs('2027-06-22', 600), 24, '2027-07-05', 600)), ['2027-06-23', 600]);
  T.configure({ ...T.DEFAULTS, away: [{ from: '2027-06-28', to: '2027-07-02' }] });
  a.deepEqual(wien(T.anfrageBis(fr, 48, '2027-07-20', 600)), ['2027-07-05', 630], 'im Urlaub läuft nichts ab');
  a.equal(T.anfrageBis(fr, 48, '2027-06-25', 618), fr, 'nie in der Vergangenheit');
}

const app = await installation(8796),
  { req, gut, op, verwaltung, zeile } = app;
try {
  await gut(op('branche', { branche: 'friseur' }));
  await gut(op('cfg', { set: { salon: { name: 'Salon Test', phone: '05572 1' }, web: true, setup: 9 } }));
  T.configure((await verwaltung()).cfg);
  const tage = Array.from({ length: 28 }, (_, i) => T.add(T.wien(Date.now()).d, i + 6)).filter(
      d => T.hours(d) && T.wd(d) < 6,
    ),
    ab = d => T.hours(d)[0],
    kunde = (n, d, s) => ({
      d,
      s,
      svc: 'herren',
      name: 'Test ' + n,
      phone: '066498765' + String(n).padStart(2, '0'),
      via: 'wa',
      lang: 'de',
    });
  const buche = (n, d, s) => req('/api/book', kunde(n, d, s)),
    frei = async (d, s) => !(await gut(req('/api/state'))).busy.some(b => b[0] === d && b[1] === s);

  // Ein bestätigter Termin, dann acht offene Anfragen zu verschiedenen Zeiten. Die neunte geht trotzdem.
  const fest = await gut(buche(1, tage[0], ab(tage[0])));
  await gut(op('confirm', { id: (await zeile(fest.token)).id, ohne: true }));
  const vorher = await zeile(fest.token);
  a.equal(vorher.until, null);
  const l = [];
  for (let i = 0; i < 9; i++) {
    const d = tage[1 + ((i / 3) | 0)],
      s = ab(d) + (i % 3) * 60,
      r = await gut(buche(10 + i, d, s));
    a.equal(r.st, 'req');
    l.push({ ...r, d, s });
  }
  const k = await gut(req('/api/t/' + l[0].token));
  a(k.until > Date.now() + 47 * 36e5, 'der Kunde sieht die Frist');
  a.equal(k.until, (await zeile(l[0].token)).until, 'und der Betrieb dieselbe');
  // Die Frist gilt für neue Anfragen
  a.equal((await op('cfg', { set: { anfrageFrist: 1 } })).s, 400);
  await gut(op('cfg', { set: { anfrageFrist: 168 } }));
  a.equal((await gut(req('/api/t/' + l[0].token))).until, k.until);
  const lang = await gut(buche(30, tage[8], ab(tage[8])));
  a((await zeile(lang.token)).until > k.until + 24 * 36e5);
  await gut(op('cfg', { set: { anfrageFrist: 48 } }));

  // Kurz vor der Frist bestätigt: Der Termin steht, und die alte Frist nimmt ihn nicht mehr weg
  const knapp = await zeile(l[1].token);
  await gut(op('testFrist', { id: knapp.id, ms: 1500 }));
  await gut(op('confirm', { id: knapp.id, ohne: true }));
  await warte(2200);
  a.deepEqual([(await zeile(l[1].token)).st, (await zeile(l[1].token)).until], ['ok', null]);
  // Von selbst abgelaufen, der Wecker räumt auf: Die Zeit ist frei, der Betrieb soll Bescheid sagen, der Kunde liest es
  const aus = await zeile(l[2].token);
  await gut(op('testFrist', { id: aus.id, ms: 300 }));
  await gut(op('notiz', { id: aus.id, notiz: 'x' }));
  await warte(1500);
  const weg = await zeile(l[2].token);
  a.deepEqual(
    [weg.st, weg.end.by, weg.news, weg.msg.abgelehnt, weg.notiz],
    ['off', 'frist', 'verfallen', 'offen', 'x'],
  );
  a(await frei(aus.d, aus.s));
  const v = await gut(req('/api/t/' + l[2].token));
  a.deepEqual([v.st, v.end.by, v.wahl], ['off', 'frist', false]);
  // Kurz danach: weder der Betrieb noch der Kunde macht daraus einen Termin
  a.equal((await op('confirm', { id: aus.id })).s, 409);
  for (const [was, x] of [
    ['confirm', {}],
    ['zusagen', { d: aus.d, s: aus.s }],
    ['waehlen', { d: tage[9], s: ab(tage[9]) }],
    ['move', { d: tage[9], s: ab(tage[9]) }],
    ['cancel', {}],
  ])
    a.equal((await req(`/api/t/${l[2].token}/${was}`, x)).s, 409, was);
  a.equal((await zeile(l[2].token)).st, 'off');
  // Der frei gewordene Platz: Von zwei gleichzeitigen Buchungen gewinnt genau eine
  a.deepEqual((await Promise.all([buche(40, aus.d, aus.s), buche(41, aus.d, aus.s)])).map(r => r.s).sort(), [200, 409]);
  // Rückgängig nach dem Bestätigen, wenn die Frist inzwischen vorbei ist: Die Anfrage ist wieder offen und läuft nicht sofort ab
  {
    const b = await zeile(l[3].token);
    await gut(op('testFrist', { id: b.id, ms: 400 }));
    const { undo } = await gut(op('confirm', { id: b.id }));
    await warte(600);
    await gut(op('undo', { undo }));
    a.equal((await zeile(l[3].token)).st, 'req');
  }

  // Der bestätigte Bestand ist unverändert, auch wenn alle Anfragen ablaufen
  for (const b of (await verwaltung()).rows.filter(b => b.st === 'req')) await gut(op('testFrist', { id: b.id }));
  const danach = await verwaltung();
  a.equal(danach.rows.filter(b => b.st === 'req').length, 0);
  a.deepEqual(
    danach.rows.find(b => b.id === vorher.id),
    vorher,
  );
  a.equal(
    danach.rows.filter(b => b.end?.by === 'frist').every(b => b.msg.abgelehnt === 'offen'),
    true,
    'keine Anfrage verschwindet stumm',
  );
  // Alle gleichzeitig auf dieselbe Zeit: verschieben, eine andere Zeit nach einer Absage wählen und neu buchen. Genau einer bekommt sie.
  for (const [d, z] of [
    [tage[12], 0],
    [tage[12], 120],
    [tage[13], 0],
  ]) {
    const ziel = { d, s: ab(d) + z },
      leute = [];
    for (let i = 0; i < 8; i++) {
      const t = tage[9 + (i % 2)],
        { token } = await gut(buche(80 + i, t, ab(t) + (i >> 1) * 60)),
        { id } = await zeile(token);
      await gut(op('confirm', { id, ohne: true }));
      if (i % 2) await gut(op('vorschlag', { id, d: tage[11], s: ab(tage[11]) + (i >> 1) * 60, sperren: false }));
      leute.push({ token, vorher: await zeile(token) });
    }
    const r = await Promise.all([
      ...leute.map(({ token }, i) => req(`/api/t/${token}/${i % 2 ? 'waehlen' : 'move'}`, ziel)),
      buche(90, d, ziel.s),
    ]);
    a.deepEqual(r.map(x => x.s).sort(), [200, ...Array(8).fill(409)], 'genau einer bekommt die Zeit');
    const da = (await verwaltung()).rows.filter(b => b.d === d && b.s === ziel.s && b.st !== 'off');
    a.equal(da.length, 1);
    // Bei allen anderen ist nichts passiert
    for (const { token, vorher } of leute) if (token !== da[0].token) a.deepEqual(await zeile(token), vorher);
    for (const b of (await verwaltung()).rows)
      if (b.id === da[0].id || leute.some(x => x.token === b.token))
        await gut(op('cancel', { id: b.id, sperren: false }));
  }
  // Mehr als 20 offene Anfragen gehen nicht
  let ja = 0,
    nein = 0;
  for (let i = 0; i < 23; i++) {
    const d = tage[4 + ((i / 6) | 0)],
      r = await buche(50 + i, d, ab(d) + (i % 6) * 60);
    if (r.s === 200) ja++;
    else {
      a.equal(r.s, 429, JSON.stringify(r.j));
      nein++;
    }
  }
  a.deepEqual([ja, nein], [20, 3]);
  await app.runter();
  console.log('Anfragen ok');
} finally {
  await app.weg();
}
