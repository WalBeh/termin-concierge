// Dokumentation der App. Wird als statische Seite gebaut und liegt in der fertigen App unter /docs/.
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

const gruppe = (label, ordner, seiten) => ({ label, items: seiten.map(slug => ({ slug: ordner ? `${ordner}/${slug}` : slug })) });

export default defineConfig({
  base: '/docs',
  trailingSlash: 'always',
  output: 'static',
  integrations: [
    starlight({
      title: 'Termin-Concierge',
      description: 'Macht die Terminverwaltung für kleine Betriebe einfach.',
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
      customCss: ['@fontsource-variable/geist/wght.css', '@fontsource-variable/geist-mono/wght.css', './src/styles/custom.css'],
      sidebar: [
        gruppe('Erste Schritte', 'erste-schritte', ['idee', 'ueberblick', 'einrichten', 'alltag']),
        gruppe('So buchen Kunden', 'buchen', ['kundenseite', 'bestaetigung', 'mein-termin', 'grenzen']),
        gruppe('Verwaltung', 'verwaltung', ['kalender', 'eintragen', 'verlaengern', 'buchungsprofile', 'erledigen', 'kontakt', 'concierge']),
        gruppe('Absagen und Verschieben', 'absagen', ['kunde', 'betrieb', 'sonderfaelle', 'mehrere-tage']),
        gruppe('Einstellungen', 'einstellungen', ['angebot', 'zeitplanung', 'zeiten', 'online-buchung', 'auftritt', 'sprachen']),
        gruppe('Verbindungen', 'verbindungen', ['email', 'whatsapp', 'anzahlung', 'apple-kalender']),
        gruppe('Architektur und Betrieb', 'betrieb', ['architektur', 'kosten', 'installation', 'aktualisieren', 'sicherheit', 'wiederherstellen', 'datenschutz', 'fehlersuche']),
        gruppe('Nachschlagen', '', ['faq', 'changelog']),
      ],
    }),
  ],
});
