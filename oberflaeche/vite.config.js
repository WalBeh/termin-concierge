import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { cpSync, mkdirSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vite';
const here = p => fileURLToPath(new URL(p, import.meta.url));
// Flaggen aller Länder, damit auch neue Sprachpakete sofort eine haben (circle-flags, MIT-Lizenz)
const flaggen = { name: 'flaggen', closeBundle() {
  const von = here('../node_modules/circle-flags/flags/'), nach = here('../public/flaggen/'); mkdirSync(nach, { recursive: true });
  for (const f of readdirSync(von)) if (/^[a-z]{2}(-[a-z]{2,3})?\.svg$/.test(f)) cpSync(von + f, nach + f);
} };
export default defineConfig({
  root: here('.'),
  publicDir: here('./statisch'),
  plugins: [react(), tailwindcss(), flaggen],
  resolve: { alias: { '@': here('.'), '#': here('../gemeinsam') } },
  build: {
    outDir: here('../public'), emptyOutDir: true, assetsInlineLimit: 0, modulePreload: { polyfill: false },
    rollupOptions: { input: Object.fromEntries(['index', 'admin', 'impressum', 'datenschutz'].map(n => [n, here(`./${n}.html`)])) },
  },
});
