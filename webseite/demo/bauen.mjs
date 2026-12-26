// Baut die Demo: die echte App mit erfundenen Daten, ganz im Browser. Ziel ist der Ordner aus dem Aufruf, zum Beispiel seite-fertig/demo.
import { build } from 'esbuild';
import { cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as vite } from 'vite';

const HIER = fileURLToPath(new URL('.', import.meta.url)),
  UMGEBUNG = join(HIER, 'umgebung.js'),
  SQL = join(HIER, '../../node_modules/sql.js'),
  FLAGGEN = join(HIER, '../../public/flaggen');
export async function baueDemo(ziel) {
  await vite({ configFile: join(HIER, 'vite.config.js'), build: { outDir: join(ziel, 'app') } });
  for (const f of ['404.html', '_headers', '_redirects']) rmSync(join(ziel, 'app', f), { force: true }); // gelten nur bei Cloudflare
  for (const f of ['at', 'ba', 'ch', 'de', 'es', 'fr', 'gb', 'hu', 'it', 'ro', 'tr'])
    cpSync(join(FLAGGEN, f + '.svg'), join(ziel, 'app/flaggen', f + '.svg'));
  for (const f of ['titel.jpg', 'portrait.jpg']) cpSync(join(HIER, '../../vorschau-bilder', f), join(ziel, f)); // gezeichnet, zeigen niemanden
  cpSync(join(FLAGGEN, 'LICENSE.md'), join(ziel, 'app/flaggen/LICENSE.md'));
  for (const f of ['index.html', 'leitung.js']) cpSync(join(HIER, f), join(ziel, f));
  await build({
    entryPoints: [join(HIER, 'server.js')],
    outfile: join(ziel, 'server.js'),
    bundle: true,
    format: 'esm',
    minify: true,
    target: 'es2022',
    loader: { '.md': 'text' },
    inject: [UMGEBUNG],
    plugins: [
      {
        name: 'umgebung',
        setup(b) {
          b.onResolve({ filter: /^cloudflare:workers$|\/tresor\.js$/ }, () => ({ path: UMGEBUNG }));
        },
      },
    ],
  });
  cpSync(join(SQL, 'dist/sql-wasm.js'), join(ziel, 'sql-wasm.js'));
  cpSync(join(SQL, 'dist/sql-wasm.wasm'), join(ziel, 'sql-wasm.wasm'));
  cpSync(join(SQL, 'LICENSE'), join(ziel, 'sql.js-LICENSE.txt'));
}
