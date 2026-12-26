// Baut die Oberfläche der App noch einmal für die Demo: mit Adressen, die in jedem Ordner gehen, und mit leitung.js davor.
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
const here = p => fileURLToPath(new URL(p, import.meta.url)),
  von = here('../../oberflaeche/');
export default defineConfig({
  root: von,
  base: './',
  publicDir: von + 'statisch',
  logLevel: 'warn',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'leitung',
      transformIndexHtml: {
        order: 'post',
        handler: h =>
          h.replace('<head>', '<head>\n<meta name="robots" content="noindex">\n<script src="../leitung.js"></script>'),
      },
    },
  ],
  resolve: { alias: { '@': von.slice(0, -1), '#': here('../../gemeinsam') } },
  build: {
    emptyOutDir: true,
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    license: { fileName: 'lizenzen.md' },
    rollupOptions: { input: { index: von + 'index.html', admin: von + 'admin.html' } },
  },
});
