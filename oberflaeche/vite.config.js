import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { defineConfig } from 'vite';
const here = p => fileURLToPath(new URL(p, import.meta.url));
// Flaggen aller Länder, damit auch neue Sprachpakete sofort eine haben (circle-flags, MIT-Lizenz)
const flaggen = {
  name: 'flaggen',
  closeBundle() {
    const von = here('../node_modules/circle-flags/flags/'),
      nach = here('../public/flaggen/');
    mkdirSync(nach, { recursive: true });
    for (const f of readdirSync(von)) if (/^[a-z]{2}(-[a-z]{2,3})?\.svg$/.test(f)) cpSync(von + f, nach + f);
    cpSync(here('../node_modules/circle-flags/LICENSE.md'), nach + 'LICENSE.md');
  },
};
// Leert public/ vor dem Bauen, nur die Dokumentation bleibt. Die baut „npm run doku“ getrennt.
const aufraeumen = {
  name: 'aufraeumen',
  buildStart() {
    const nach = here('../public/');
    if (existsSync(nach)) for (const f of readdirSync(nach)) if (f !== 'docs') rmSync(nach + f, { recursive: true });
  },
};
export default defineConfig({
  root: here('.'),
  publicDir: here('./statisch'),
  plugins: [react(), tailwindcss(), aufraeumen, flaggen],
  resolve: { alias: { '@': here('.'), '#': here('../gemeinsam') } },
  build: {
    outDir: here('../public'),
    emptyOutDir: false,
    license: { fileName: 'lizenzen.md' }, // Lizenztexte der eingebauten Pakete, müssen mit ausgeliefert werden
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: Object.fromEntries(['index', 'admin', 'impressum', 'datenschutz'].map(n => [n, here(`./${n}.html`)])),
    },
  },
});
