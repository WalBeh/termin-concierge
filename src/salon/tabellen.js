// Alle Tabellen an einer Stelle. Wer eine neue anlegt, trägt sie nur hier ein: Anlegen, Sicherung, Einspielen und der Weg nach einem verlorenen Schlüssel laufen über diese Liste.
//   anlegen    Spalten. Neue nur ergänzen, nie löschen: So bleiben bei einem Update alle Daten erhalten.
//   sicherung  gehört in die Sicherung
//   belegt     Bedingung, unter der eine Zeile zählt, wenn geprüft wird, ob es schon Kundendaten gibt. Fehlt sie, zählt die Tabelle dabei nicht.
//   person     Daten über Personen, jede Zeile einzeln verschlüsselt. art ist ihr Name in „beiseite“.
//              sp ist der Speicher: alle liest alle Einträge, lies eine Zeile mit einem beliebigen Tresor, lege speichert, dazu führt mit Vorhandenem zusammen.
// Werden Kundendaten auf Wunsch gelöscht, entscheiden spurenVon() und kundeLoeschen() in loeschen.js, was dazugehört. Dort eine neue Tabelle mit person auch eintragen.
export const TABELLEN = {
  termine: {
    anlegen:
      'id TEXT PRIMARY KEY, token TEXT UNIQUE, d TEXT NOT NULL, s INTEGER NOT NULL, st TEXT NOT NULL, until INTEGER, data TEXT NOT NULL',
    sicherung: true,
    belegt: "st <> 'hold'",
    person: {
      art: 'termin',
      alle: sp => sp.rows("st <> 'hold'"),
      lies: (sp, r, t) => sp.row(r, t),
      lege: (sp, x) => sp.save(x),
      dazu: (sp, x) => sp.save(x),
    },
  },
  werte: { anlegen: 'k TEXT PRIMARY KEY, v TEXT NOT NULL', sicherung: true },
  sitzungen: { anlegen: 'hash TEXT PRIMARY KEY, bis INTEGER NOT NULL' },
  bremse: { anlegen: 'k TEXT PRIMARY KEY, n INTEGER NOT NULL, bis INTEGER NOT NULL' },
  ausgang: {
    anlegen:
      'id TEXT PRIMARY KEY, art TEXT NOT NULL, termin TEXT, data TEXT NOT NULL, ab INTEGER NOT NULL, versuche INTEGER NOT NULL DEFAULT 0',
    sicherung: true,
  },
  gutscheine: {
    anlegen: 'code TEXT PRIMARY KEY, betrag INTEGER NOT NULL, erstellt INTEGER NOT NULL, benutzt INTEGER',
    sicherung: true,
    belegt: '1',
  },
  zahlungen: {
    anlegen: 'sid TEXT PRIMARY KEY, zeit INTEGER NOT NULL, betrag INTEGER NOT NULL, art TEXT NOT NULL, termin TEXT',
    sicherung: true,
    belegt: '1',
  },
  wieder: {
    anlegen: 'id TEXT PRIMARY KEY, email TEXT NOT NULL, data TEXT NOT NULL',
    sicherung: true,
    belegt: '1',
    person: {
      art: 'wieder',
      alle: sp => sp.vorgemerkt(),
      lies: (sp, r, t) => sp.wiederZeile(r, t),
      lege: (sp, x) => sp.merke(x),
      dazu: (sp, x) => sp.merke(x),
    },
  },
  gewohnt: {
    anlegen: 'id TEXT PRIMARY KEY, bis TEXT NOT NULL, data TEXT NOT NULL',
    sicherung: true,
    belegt: '1',
    person: {
      art: 'gewohnt',
      alle: sp => sp.gewohnte(),
      lies: (sp, r, t) => sp.gewohntZeile(r, t),
      lege: (sp, x) => sp.legeGewohnt(x),
      dazu: (sp, g) => {
        const da = sp.gewohntVon(g.wer, g.svc);
        sp.legeGewohnt(da ? { ...da, bis: da.bis > g.bis ? da.bis : g.bis, zeiten: [...da.zeiten, ...g.zeiten] } : g);
      },
    },
  },
  stamm: {
    anlegen: 'id TEXT PRIMARY KEY, data TEXT NOT NULL',
    sicherung: true,
    belegt: '1',
    person: {
      art: 'stamm',
      alle: sp => sp.stammleute(),
      lies: (sp, r, t) => sp.stammZeile(r, t),
      lege: (sp, x) => sp.legeStamm(x),
      dazu: (sp, k) => {
        const da = sp.stammVon(k);
        sp.legeStamm(
          da
            ? {
                ...da,
                war: da.war || k.war,
                zeiten: [...da.zeiten, ...k.zeiten.map(z => (da.v === 2 ? z : z.slice(0, 2)))],
                ...(da.v === 2 ? { je: { ...k.je, ...da.je } } : {}),
              }
            : k,
        );
      },
    },
  },
  beiseite: {
    anlegen:
      'satz TEXT NOT NULL, art TEXT NOT NULL, id TEXT NOT NULL, d TEXT NOT NULL, st TEXT NOT NULL, pay TEXT, data TEXT NOT NULL, PRIMARY KEY (satz, art, id)',
    sicherung: true,
    belegt: '1',
  },
};
const alle = Object.entries(TABELLEN);
export const PERSONEN = alle.filter(([, t]) => t.person).map(([name, t]) => ({ name, ...t.person }));
export const ANLEGEN =
  alle.map(([name, t]) => `CREATE TABLE IF NOT EXISTS ${name} (${t.anlegen});`).join('\n') +
  '\nCREATE INDEX IF NOT EXISTS termine_tag ON termine (d);';

// Was eine Sicherung enthält. test/sicherung.test.mjs vergleicht diese Listen mit der Datenbank, damit nichts vergessen wird.
const mit = x => Object.keys(TABELLEN).filter(t => !!TABELLEN[t].sicherung === x);
export const DABEI = mit(true),
  OHNE = mit(false); // Anmeldungen und Zähler gegen Missbrauch
// Einträge in der Tabelle werte. Passwort und Schlüssel fremder Dienste hängen am APP_SECRET der alten Installation und werden neu eingetragen.
export const WERTE = ['cfg', 'abo', 'kennung', 'beiseite', 'logo', 'titel', 'portrait'],
  WERTE_OHNE = ['passwort', 'codeBenutzt', 'schluesselProbe', 'gesichert', 'tag', 'sv', 'waOk', 'mailProbe', 'kiStand'],
  WERTE_TEILE = ['sprache:', 'bild:'],
  WERTE_TEILE_OHNE = ['geheim:', 'ki:']; /* Übersetzungen der KI entstehen nach dem Einspielen neu */
