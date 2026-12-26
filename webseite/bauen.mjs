// Baut die öffentliche Seite nach seite-fertig/: vorne die Produktseite, unter docs/ dieselbe Dokumentation wie in der App.
// Unter demo/ läuft die echte App mit erfundenen Daten. Die Adresse steht in SEITE_URL. Hier wird nur gebaut, nichts hochgeladen.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { baueDemo } from './demo/bauen.mjs';

const WURZEL = fileURLToPath(new URL('..', import.meta.url)),
  ZIEL = join(WURZEL, 'seite-fertig'),
  SEITE = new URL((process.env.SEITE_URL || 'https://walbeh.github.io/termin-concierge').replace(/\/*$/, '/')),
  BASIS = SEITE.pathname;
rmSync(ZIEL, { recursive: true, force: true });
mkdirSync(ZIEL);
const r = spawnSync('npm', ['--prefix', 'docs-site', 'run', 'build', '--', '--outDir', join(ZIEL, 'docs')], {
  cwd: WURZEL,
  stdio: 'inherit',
  env: { ...process.env, SEITE_URL: SEITE.href },
});
if (r.status !== 0) process.exit(1);
for (const f of ['index.html', 'impressum.html', 'bilder'])
  cpSync(join(WURZEL, 'webseite', f), join(ZIEL, f), { recursive: true });
cpSync(join(WURZEL, 'public/icon.svg'), join(ZIEL, 'icon.svg'));
cpSync(join(WURZEL, 'public/fonts/figtree-OFL.txt'), join(ZIEL, 'schrift/OFL.txt'));
cpSync(join(WURZEL, 'public/fonts/figtree-latin-wght-normal.woff2'), join(ZIEL, 'schrift/figtree.woff2'));
cpSync(join(WURZEL, 'public/fonts/newsreader-OFL.txt'), join(ZIEL, 'schrift/newsreader-OFL.txt'));
cpSync(join(WURZEL, 'public/fonts/newsreader-latin-wght-normal.woff2'), join(ZIEL, 'schrift/newsreader.woff2'));
cpSync(join(WURZEL, 'vorschau-bilder/titel.jpg'), join(ZIEL, 'bilder/salon.jpg'));
await baueDemo(join(ZIEL, 'demo'));
// Der Auftrag für den KI-Agenten steht nur in der Anleitung, die Produktseite übernimmt ihn von dort
const auftrag = readFileSync(join(WURZEL, 'docs-site/src/content/docs/betrieb/installation.md'), 'utf8').match(
  /```text title="Auftrag[^\n]*\n([\s\S]*?)```/,
)?.[1];
if (!auftrag) {
  console.error('Der Auftrag für den KI-Agenten fehlt in der Anleitung.');
  process.exit(1);
}

const seiten = readdirSync(ZIEL, { recursive: true }).filter(f => f.endsWith('.html')),
  adresse = f =>
    new URL(
      relative(ZIEL, join(ZIEL, f))
        .replaceAll('\\', '/')
        .replace(/index\.html$/, ''),
      SEITE,
    ).href;
for (const f of seiten) {
  let t = readFileSync(join(ZIEL, f), 'utf8');
  // Die Texte verlinken wie in der App auf /docs/…. Verwaltung, Impressum und Datenschutz gehören zur App des Betriebs, hier führen sie zur Produktseite.
  t = t.replace(/href="\/(?!\/)([^"]*)"/g, (alles, pfad) =>
    BASIS !== '/' && ('/' + pfad).startsWith(BASIS) ? alles : `href="${BASIS}${/^docs(\/|$)/.test(pfad) ? pfad : ''}"`,
  );
  const vorschaubild = `${SEITE.href}bilder/verwaltung-kalender.webp`,
    sitemapLink = `<link rel="sitemap" type="application/xml" href="${SEITE.href}sitemap.xml">`;
  if (f.endsWith('404.html'))
    t = t.replace(/<link rel="canonical"[^>]*>/, ''); // die Fehlerseite hat keine eigene Adresse
  else if (!f.startsWith('demo'))
    t = t.includes('rel="sitemap"')
      ? t.replace(/<link rel="sitemap"[^>]*>/, sitemapLink)
      : t.replace('</title>', `</title>\n${sitemapLink}`);
  if (f.startsWith('docs/') && !f.endsWith('404.html') && !t.includes('property="og:image"'))
    t = t.replace(
      '</head>',
      `<meta property="og:image" content="${vorschaubild}">\n<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:image" content="${vorschaubild}">\n</head>`,
    );
  if (f === 'impressum.html') t = t.replace('</title>', `</title>\n<link rel="canonical" href="${adresse(f)}">`);
  if (f === 'index.html')
    t = t
      .replaceAll('__SEITE_URL__', SEITE.href)
      .replace('<!--AUFTRAG-->', () => auftrag.trim().replace(/&/g, '&amp;').replace(/</g, '&lt;'))
      .replace(
        '</title>',
        `</title>\n<link rel="canonical" href="${SEITE.href}">\n<meta property="og:url" content="${SEITE.href}">\n<meta property="og:image" content="${vorschaubild}">\n<meta name="twitter:image" content="${vorschaubild}">`,
      );
  writeFileSync(join(ZIEL, f), t);
}

// Eine Liste aller Seiten für Suchmaschinen (sitemap.xml + robots.txt) — vor der Linkprüfung anlegen, damit auch rel="sitemap" geprüft wird
const heute = new Date().toISOString().slice(0, 10);
writeFileSync(
  join(ZIEL, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${seiten
    .filter(f => !f.endsWith('404.html') && !f.startsWith('demo'))
    .map(f => `  <url><loc>${adresse(f)}</loc><lastmod>${heute}</lastmod></url>`)
    .sort()
    .join('\n')}\n</urlset>\n`,
);
writeFileSync(
  join(ZIEL, 'robots.txt'),
  `User-agent: *\nAllow: /\nDisallow: /demo/\n\nSitemap: ${SEITE.href}sitemap.xml\n`,
);

// Jeder Link innerhalb der Seite muss ankommen
const fehlt = [];
for (const f of seiten)
  for (const [, ziel] of readFileSync(join(ZIEL, f), 'utf8').matchAll(/(?:href|src)="([^"]+)"/g)) {
    const u = new URL(ziel, adresse(f));
    if (u.origin !== SEITE.origin) continue;
    const pfad = decodeURIComponent(u.pathname),
      z = join(ZIEL, pfad.slice(BASIS.length), pfad.endsWith('/') ? 'index.html' : '');
    if (!pfad.startsWith(BASIS) || !existsSync(z)) {
      fehlt.push(`${f}: ${ziel}`);
      continue;
    }
    if (
      u.hash &&
      z.endsWith('.html') &&
      !readFileSync(z, 'utf8').includes(`id="${decodeURIComponent(u.hash.slice(1))}"`)
    )
      fehlt.push(`${f}: Abschnitt ${ziel}`);
  }
if (fehlt.length) {
  console.error('Diese Links gehen ins Leere:\n  ' + [...new Set(fehlt)].join('\n  '));
  process.exit(1);
}
cpSync(join(ZIEL, 'docs/404.html'), join(ZIEL, '404.html'));
console.log(`Öffentliche Seite liegt in seite-fertig/, ${seiten.length} Seiten für ${SEITE.href}`);
