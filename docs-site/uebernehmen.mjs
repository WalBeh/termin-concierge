// Legt die gebaute Dokumentation in den Ordner der App, aus dem Cloudflare /docs/ ausliefert.
// Dort landet nur, was gebaut wurde: Verknüpfungen und versteckte Dateien brechen ab, statt mitzugehen.
import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const von = fileURLToPath(new URL('./dist/', import.meta.url)),
  nach = fileURLToPath(new URL('../public/docs/', import.meta.url));
if (!existsSync(join(von, 'index.html'))) {
  console.error('Die Dokumentation ist noch nicht gebaut: cd docs-site && npm ci && npm run build');
  process.exit(1);
}
const fremd = readdirSync(von, { recursive: true, withFileTypes: true }).filter(
  x => x.name.startsWith('.') || !(x.isFile() || x.isDirectory()),
);
if (fremd.length) {
  console.error(
    'Das gehört nicht in die Dokumentation:\n' + fremd.map(x => '  ' + join(x.parentPath, x.name)).join('\n'),
  );
  process.exit(1);
}
rmSync(nach, { recursive: true, force: true });
cpSync(von, nach, { recursive: true });
console.log('Dokumentation liegt in public/docs.');
