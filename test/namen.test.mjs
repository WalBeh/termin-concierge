// Findet Namen, die im Code benutzt, aber nirgends angelegt oder importiert sind. Beim Bauen fällt das nicht auf, erst beim Antippen im Browser.
// Fehlt in oxlint.json ein Name, den der Browser oder der Server wirklich kennt, dort eintragen.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..'), eigene = readdirSync(wurzel).filter(f => f.endsWith('.mjs'));
const r = spawnSync(process.execPath, [join(wurzel, 'node_modules/oxlint/bin/oxlint'), '--config', 'oxlint.json', '--format', 'json', 'oberflaeche', 'src', 'gemeinsam', 'test', ...eigene], { cwd: wurzel, encoding: 'utf8', maxBuffer: 5e7 });
let aus; try { aus = JSON.parse(r.stdout); } catch { console.error('oxlint läuft nicht. Fehlt npm ci?\n' + r.stdout + r.stderr); process.exit(1); }
const fehler = aus.diagnostics.map(d => `${d.filename}:${d.labels[0]?.span.line} ${d.message}`);
if (fehler.length || r.status !== 0 || !aus.number_of_files) { console.error(['Namen, die es nicht gibt:', ...fehler.slice(0, 30)].join('\n')); process.exit(1); }
console.log(`Namen ok, ${aus.number_of_files} Dateien`);
