// Öffnet eine Datenbank, die Version 2.29.1 geschrieben hat, und vergleicht alles darin mit dem, was 2.29.1 selbst daraus gelesen hat.
// Schlägt das fehl, könnte die neue Version bei einem Betrieb Daten nicht mehr lesen. Dann den Code ändern, nie die Datei in bestand/.
import a from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TABELLEN } from '../src/salon/tabellen.js';
import { tresor } from '../src/tresor.js';
import { ladeSalon, oeffne } from './direkt.mjs';

const alt = JSON.parse(readFileSync(new URL('./bestand/2.29.1.json', import.meta.url), 'utf8')),
  Salon = await ladeSalon(),
  gut = async p => {
    const r = await p;
    a.equal(r.s, 200, JSON.stringify(r.j).slice(0, 400));
    return r.j;
  },
  // Neue Einstellungen dürfen dazukommen, die alten müssen gleich sein
  wieAlt = (neu, alt) => Object.fromEntries(Object.keys(alt).map(k => [k, neu[k]])),
  inhalt = async x => tresor(alt.schluessel).auf('sicherung', (await gut(x.req('/api/admin/sicherung'))).z),
  gleich = (neu, alt) => {
    a.deepEqual(wieAlt(neu.cfg, alt.cfg), alt.cfg);
    a.deepEqual({ ...wieAlt(neu, alt), cfg: 0 }, { ...alt, cfg: 0 });
  };

// Erst anlegen lassen, dann füllen: so wie bei einem Update auf einen vorhandenen Bestand
const { db } = oeffne(Salon, alt);
for (const [t, zeilen] of Object.entries(alt.tabellen)) {
  db.exec(`DELETE FROM ${t}`);
  for (const r of zeilen)
    db.prepare(
      `INSERT INTO ${t} (${Object.keys(r)}) VALUES (${Object.keys(r)
        .map(() => '?')
        .join()})`,
    ).run(...Object.values(r));
}
const x = oeffne(Salon, { ...alt, db });
a.equal(x.salon.halt, null, 'der Schlüssel passt');
await gut(x.req('/api/login', { password: alt.passwort }));
const v = await gut(x.req('/api/admin'));
gleich(v, alt.erwartet.verwaltung);
gleich(await inhalt(x), alt.erwartet.sicherung);

// Alles aus der Sicherung kommt in einer leeren Installation wieder an, Tabelle für Tabelle
{
  const code = 'code-0123456789abcdef',
    b = oeffne(Salon, { schluessel: alt.schluessel, appSecret: 'ein-anderes-app-secret-0123456789', code });
  await gut(b.req('/api/start', { code, password: alt.passwort }));
  await gut(b.req('/api/admin/sicherung', { datei: (await x.req('/api/admin/sicherung')).j, schluessel: '' }));
  const da = await inhalt(b),
    war = alt.erwartet.sicherung,
    // Die Frist einer Anfrage beginnt beim Einspielen neu
    ohneFrist = l => l.map(r => (r.st === 'req' ? { ...r, until: 0 } : r));
  a.deepEqual(ohneFrist(da.termine), ohneFrist(war.termine));
  for (const [t, { sicherung }] of Object.entries(TABELLEN))
    if (sicherung && t !== 'termine' && t !== 'werte') {
      a(war[t].length, `${t}: der Bestand enthält etwas`);
      a.deepEqual(da[t], war[t], t);
    }
  a.deepEqual([da.saetze, da.kennung, da.abo], [war.saetze, war.kennung, war.abo]);
}

// Der verlorene Schlüssel taucht wieder auf
const { anzahl, doppelt } = await gut(x.op('alteDaten', { schluessel: alt.alterSchluessel }));
a.deepEqual({ anzahl, doppelt }, alt.erwartet.zurueckgeholt.antwort);
gleich(await inhalt(x), alt.erwartet.zurueckgeholt.sicherung);
console.log('Alter Bestand ok');
