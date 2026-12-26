// Eingang: reicht Anfragen an das eine Salon-Objekt weiter, in dem alle Termine liegen.
import { tor } from './tor.js';
import { APP, kennung } from './kennung.js';
import { VERSION } from './version.js';
export { Salon } from './salon.js';

// Die Daten bleiben in der EU. Lokal kennt die Testumgebung diese Vorgabe nicht.
const salon = env => {
  const space = env.LOKAL === '1' ? env.SALON : env.SALON.jurisdiction('eu');
  return space.get(space.idFromName('salon'));
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === 'http:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
      url.protocol = 'https:';
      return Response.redirect(url.href, 301);
    }
    // Nach einem Umzug leiten die früheren Adressen weiter, damit verschickte Links gültig bleiben. Was hinter dem # steht, nimmt der Browser mit.
    if (
      env.HOST &&
      url.hostname !== env.HOST &&
      (env.FRUEHER || '').split(',').includes(url.hostname) &&
      !url.pathname.startsWith('/api/') &&
      ['GET', 'HEAD'].includes(request.method)
    ) {
      url.hostname = env.HOST;
      return new Response(null, { status: 302, headers: { Location: url.href, 'Cache-Control': 'no-store' } });
    }
    if (url.pathname === '/api/version') {
      // damit das Einrichtungsskript die App erkennt und prüfen kann, ob der Speicher antwortet
      let speicher = false,
        kundendaten;
      if (env.APP_SECRET?.length >= 32) {
        speicher = await salon(env)
          .fetch('https://intern/api/state')
          .then(
            r => r.ok,
            () => false,
          );
        kundendaten = await salon(env)
          .fetch('https://intern/api/schluessel')
          .then(
            async r => (await r.json()).kundendaten,
            () => 'unbekannt',
          );
      }
      return Response.json(
        {
          app: APP,
          kennung: kennung(env),
          name: env.NAME || '',
          version: VERSION,
          test: env.TEST === '1',
          frueher: (env.FRUEHER || '').split(',').filter(Boolean),
          speicher,
          kundendaten,
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (url.pathname === '/api/schluessel') return new Response(null, { status: 404 });
    // Eine Testversion ist nur mit Passwort erreichbar. Fehlt es dort, bleibt sie zu statt offen.
    if (env.TEST === '1' && !env.TEST_PASSWORT)
      return new Response('Das Passwort der Testversion ist noch nicht gesetzt.', { status: 503 });
    if (env.TEST === '1') {
      const halt = await tor(request, env, url);
      if (halt) return halt;
    }
    if (!url.pathname.startsWith('/api/') && !url.pathname.startsWith('/kalender/')) {
      const r = await env.ASSETS.fetch(request);
      if (env.BETA !== '1') return r;
      const b = new Response(r.body, r);
      b.headers.set('X-Robots-Tag', 'noindex, nofollow');
      return b; // offen für Tester, aber nicht in Suchmaschinen
    }
    if (!env.APP_SECRET || env.APP_SECRET.length < 32) {
      return Response.json(
        {
          error: 'setup',
          text: 'Die App ist noch nicht fertig eingerichtet. Bitte das Einrichtungsskript zu Ende laufen lassen.',
        },
        { status: 503 },
      );
    }
    return salon(env).fetch(request);
  },
};
