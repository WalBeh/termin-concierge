// Dokumentation der App. Wird als statische Seite gebaut und liegt in der fertigen App unter /docs/.
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import { readFileSync, writeFileSync } from 'node:fs';

const gruppe = (label, ordner, seiten) => ({
  label,
  items: seiten.map(slug => ({ slug: ordner ? `${ordner}/${slug}` : slug })),
});

// In der App liegt die Dokumentation unter /docs. Für die öffentliche Seite gibt webseite/bauen.mjs deren Adresse vor.
const seite = process.env.SEITE_URL && new URL(process.env.SEITE_URL);

// Lizenztexte der eingebauten Pakete, müssen mit ausgeliefert werden
const lizenzen = {
  name: 'lizenzen',
  hooks: {
    'astro:build:done': ({ dir }) =>
      writeFileSync(
        new URL('lizenzen.txt', dir),
        [
          'astro/LICENSE',
          '@astrojs/starlight/LICENSE',
          'pagefind/LICENSE/LICENSE',
          '@fontsource-variable/geist/LICENSE',
          '@fontsource-variable/geist-mono/LICENSE',
        ]
          .map(p => `${p.split('/LICENSE')[0]}\n\n${readFileSync(`node_modules/${p}`, 'utf8').trim()}\n`)
          .join('\n\n----------\n\n'),
      ),
  },
};

export default defineConfig({
  ...(seite && { site: seite.origin }),
  base: (seite ? seite.pathname : '/') + 'docs',
  trailingSlash: 'always',
  output: 'static',
  integrations: [
    lizenzen,
    starlight({
      title: 'Termin-Concierge',
      description:
        'Dokumentation zu Termin-Concierge: kostenlose Open-Source-Online-Terminbuchung für kleine Betriebe im eigenen Cloudflare-Konto.',
      defaultLocale: 'root',
      locales: { root: { label: 'Deutsch', lang: 'de' } },
      favicon: '/favicon.png',
      credits: false,
      pagination: true,
      disable404Route: false,
      // „Seite bearbeiten“ öffnet die Quelldatei auf GitHub. Speichern geht dort als Pull Request.
      editLink: { baseUrl: 'https://github.com/WalBeh/termin-concierge/edit/main/docs-site/' },
      tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
      components: { SiteTitle: './src/components/Titel.astro' },
      customCss: [
        '@fontsource-variable/geist/wght.css',
        '@fontsource-variable/geist-mono/wght.css',
        './src/styles/custom.css',
      ],
      sidebar: [
        gruppe('Erste Schritte', 'erste-schritte', ['idee', 'ueberblick', 'einrichten', 'alltag']),
        gruppe('So buchen Kunden', 'buchen', ['kundenseite', 'bestaetigung', 'mein-termin', 'grenzen']),
        gruppe('Verwaltung', 'verwaltung', [
          'kalender',
          'eintragen',
          'verlaengern',
          'buchungsprofile',
          'erledigen',
          'kontakt',
          'concierge',
        ]),
        gruppe('Absagen und Verschieben', 'absagen', ['kunde', 'betrieb', 'sonderfaelle', 'mehrere-tage']),
        gruppe('Einstellungen', 'einstellungen', [
          'angebot',
          'zeitplanung',
          'zeiten',
          'online-buchung',
          'auftritt',
          'sprachen',
        ]),
        gruppe('Verbindungen', 'verbindungen', ['email', 'whatsapp', 'anzahlung', 'apple-kalender']),
        gruppe('Architektur und Betrieb', 'betrieb', [
          'architektur',
          'kosten',
          'installation',
          'aktualisieren',
          'sicherheit',
          'wiederherstellen',
          'datenschutz',
          'fehlersuche',
        ]),
        gruppe('Nachschlagen', '', ['faq', 'changelog']),
      ],
    }),
  ],
});
