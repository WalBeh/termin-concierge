// Prüft den Code mit den Regeln aus oxlint.json: Namen, die es nicht gibt, Hooks in React an der falschen Stelle, Unbenutztes, Importe im Kreis.
// Beim Bauen fällt das nicht auf, erst beim Antippen im Browser. Kennt der Browser oder der Server einen Namen wirklich, dort eintragen.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..'),
  eigene = readdirSync(wurzel).filter(f => f.endsWith('.mjs'));
const r = spawnSync(
  process.execPath,
  [
    join(wurzel, 'node_modules/oxlint/bin/oxlint'),
    '--config',
    'oxlint.json',
    '--format',
    'json',
    'oberflaeche',
    'src',
    'gemeinsam',
    'test',
    'webseite',
    ...eigene,
  ],
  { cwd: wurzel, encoding: 'utf8', maxBuffer: 5e7 },
);
let aus;
try {
  aus = JSON.parse(r.stdout);
} catch {
  console.error('oxlint läuft nicht. Fehlt npm ci?\n' + r.stdout + r.stderr);
  process.exit(1);
}
const fehler = aus.diagnostics.map(d => `${d.filename}:${d.labels[0]?.span.line} ${d.message}`);
if (fehler.length || r.status !== 0 || !aus.number_of_files) {
  console.error(['Bitte ansehen:', ...fehler.slice(0, 30)].join('\n'));
  process.exit(1);
}
console.log(`Code ok, ${aus.number_of_files} Dateien`);
