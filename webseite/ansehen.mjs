// Zeigt die fertig gebaute öffentliche Seite auf diesem Rechner, unter demselben Pfad wie später im Netz. Von außen ist sie nicht erreichbar.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ORDNER = process.argv[2] || fileURLToPath(new URL('../seite-fertig', import.meta.url)),
  BASIS = new URL((process.env.SEITE_URL || 'https://walbeh.github.io/termin-concierge').replace(/\/*$/, '/')).pathname,
  PORT = Number(process.env.PORT) || 8760;
const TYP = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  woff2: 'font/woff2',
  wasm: 'application/wasm',
  json: 'application/json',
  xml: 'application/xml',
  txt: 'text/plain; charset=utf-8',
  md: 'text/plain; charset=utf-8',
};
if (!existsSync(join(ORDNER, 'index.html'))) {
  console.error('Die Seite ist noch nicht gebaut. Zuerst: npm run seite');
  process.exit(1);
}
createServer((req, res) => {
  const pfad = normalize(decodeURIComponent(new URL(req.url, 'http://localhost').pathname)).replaceAll('\\', '/');
  if (!pfad.startsWith(BASIS)) return res.writeHead(302, { Location: BASIS }).end();
  let f = join(ORDNER, pfad.slice(BASIS.length));
  if (existsSync(f) && statSync(f).isDirectory()) {
    if (!pfad.endsWith('/')) return res.writeHead(302, { Location: pfad + '/' }).end();
    f = join(f, 'index.html');
  }
  const da = existsSync(f);
  res
    .writeHead(da ? 200 : 404, {
      'Content-Type': da ? TYP[extname(f).slice(1)] || 'application/octet-stream' : TYP.html,
      'Cache-Control': 'no-store',
    })
    .end(readFileSync(da ? f : join(ORDNER, '404.html')));
})
  .on('error', e => {
    console.error(
      e.code === 'EADDRINUSE'
        ? `Auf Port ${PORT} läuft schon etwas. Vielleicht ist die Seite dort schon offen.`
        : e.message,
    );
    process.exit(1);
  })
  .listen(PORT, '127.0.0.1', () =>
    console.log(`Die Seite liegt unter http://localhost:${PORT}${BASIS}\nBeenden mit Strg+C`),
  );
