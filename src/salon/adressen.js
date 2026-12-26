// Alle Adressen des Servers und wer sie beantwortet. Eine neue Adresse ist eine neue Zeile in einer der drei Listen.
import { DE } from '../pakete.js';
import { fuehreAus } from './aktionen/index.js';
import { stripeHook } from './anzahlung.js';
import { buche, gibFrei, reserviere } from './buchen.js';
import { bildAntwort, HOUR, json, must, rumpf } from './hilfen.js';
import { meine, merkeImBrowser, oeffentlich } from './kundenseite.js';
import { meinTermin } from './mein-termin.js';
import { angehalten } from './schluessel.js';
import { sichere, spieleEin } from './sicherung.js';
import { kiSichtbar, paketVon, texteIn, waehleSprache } from './sprachen.js';
import { uebersetzungenVon } from './uebersetzung.js';
import { kalenderAbo, uebersicht } from './verwaltung.js';
import { meldeAb } from './wiederkommen.js';
import { absender, anmelden, ersterStart, sitzungVon } from './zugang.js';
import { resendHook } from './zustellung.js';

// Jede Zeile: Methode (null: egal), Adresse als Text oder Muster, Antwort. Die erste passende gilt.
// Die Antwort bekommt { req, url, post, body, c, s, teile }: c sind die Einstellungen, s die Sitzung, teile die Klammern aus dem Muster.
const bild = l => (l ? bildAntwort(l) : new Response(null, { status: 404 }));

// Von anderen Diensten und Programmen aufgerufen, deshalb ohne Prüfung der Herkunft. Jede prüft selbst eine Unterschrift oder einen Schlüssel im Link.
const VON_AUSSEN = [
  ['POST', '/api/stripe', (salon, { req }) => stripeHook(salon, req)],
  ['POST', '/api/resend', (salon, { req }) => resendHook(salon, req)],
  [null, /^\/kalender\//, (salon, { url }) => kalenderAbo(salon, url.pathname)],
  // Abmelden geht auch direkt aus dem Mailprogramm (List-Unsubscribe)
  [
    'POST',
    /^\/api\/aus\/([0-9a-f]{32})$/,
    async (salon, { req, teile }) => {
      must(salon.speicher.limit('aus:' + (await absender(salon, req)), 60, HOUR), DE['fehler.versuche'], 429, {
        key: 'fehler.versuche',
      });
      await meldeAb(salon, teile[1]);
      return json({ ok: true });
    },
  ],
];

const KUNDENSEITE = [
  ['GET', '/api/state', (salon, { c }) => json(oeffentlich(salon, c))],
  ['GET', '/api/impressum', (salon, { c }) => json({ ...oeffentlich(salon, c), salon: c.salon })],
  [
    'GET',
    /^\/api\/sprache\/(.*)$/,
    (salon, { req, c, teile }) => {
      const code = waehleSprache(teile[1], req, c);
      return json({ code, texte: texteIn(salon, code, c), ki: kiSichtbar(salon, code, c) });
    },
  ],
  [null, '/api/logo', salon => bild(salon.speicher.get('logo'))],
  [null, /^\/api\/foto\/(titel|portrait)$/, (salon, { teile }) => bild(salon.speicher.get(teile[1]))],
  // Bild zu einem Angebot, mit ?k=1 die kleine Fassung für die Auswahl
  [
    null,
    /^\/api\/bild\/([a-z][a-z0-9_-]{0,30})$/,
    (salon, { url, teile }) =>
      bild(salon.speicher.get('bild:' + teile[1])?.[url.searchParams.has('k') ? 'klein' : 'gross']),
  ],
  ['POST', '/api/hold', async (salon, { req, body }) => json(await reserviere(salon, body, req))],
  [
    'POST',
    '/api/unhold',
    (salon, { body }) => {
      gibFrei(salon, body.hid);
      return json({ ok: true });
    },
  ],
  ['POST', '/api/book', async (salon, { req, body }) => json(await buche(salon, body, req))],
  [
    'GET',
    '/api/probe',
    async (salon, { req }) => ((await sitzungVon(salon, req)) ? json({ ok: true }) : json({ error: 'login' }, 401)),
  ],
  ['POST', '/api/last', (salon, { req, body }) => merkeImBrowser(salon, body, req)],
  ['GET', '/api/mein', (salon, { req }) => json({ termine: meine(salon, req) })],
  [
    null,
    /^\/api\/t\/([\w-]{20,40})(?:\/(confirm|cancel|move|zusagen|waehlen|vergessen|wunsch|termin\.ics))?$/,
    (salon, { post, body, teile }) => meinTermin(salon, teile[1], teile[2], body, post),
  ],
  ['POST', '/api/start', (salon, { req, body }) => ersterStart(salon, body, req)],
  ['POST', '/api/login', (salon, { req, body }) => anmelden(salon, body, req)],
];

// Nur mit Anmeldung, das prüft antworte() für alles unter /api/admin
const VERWALTUNG = [
  ['GET', '/api/admin', async (salon, { url }) => json(await uebersicht(salon, url.origin))],
  ['GET', /^\/api\/admin\/sprache\/(.*)$/, (salon, { teile }) => json(paketVon(salon, teile[1]))],
  ['GET', /^\/api\/admin\/angebot\/(.*)$/, (salon, { teile }) => json(uebersetzungenVon(salon, teile[1]))],
  ['POST', '/api/admin/op', (salon, { body, s }) => fuehreAus(salon, body, s)],
  ['GET', '/api/admin/sicherung', salon => sichere(salon)],
  ['POST', '/api/admin/sicherung', async (salon, { body }) => json(await spieleEin(salon, body))],
];

function finde(liste, p, post) {
  for (const [methode, adresse, antwort] of liste) {
    if (methode && (methode === 'POST') !== post) continue;
    const teile = typeof adresse === 'string' ? adresse === p : p.match(adresse);
    if (teile) return { antwort, teile };
  }
  return null;
}

// Wie viele Zeichen eine Anfrage haben darf. Bilder und Sicherungen brauchen mehr, eine Sicherung aber nur nach der Anmeldung.
async function hoechstens(salon, p, req) {
  if (p === '/api/admin/op') return 700000;
  if (p === '/api/admin/sicherung' && (await sitzungVon(salon, req))) return 30e6;
  return 20000;
}

export async function antworte(salon, req) {
  const url = new URL(req.url),
    p = url.pathname,
    post = req.method === 'POST';
  if (p === '/api/schluessel') return json({ kundendaten: salon.halt || 'ok' }); // fragt nur src/worker.js für /api/version
  const aussen = !salon.halt && finde(VON_AUSSEN, p, post);
  if (aussen) return aussen.antwort(salon, { req, url, teile: aussen.teile });
  if (post || req.headers.get('Upgrade'))
    must(req.headers.get('Origin') === url.origin, 'Diese Anfrage kommt nicht von der Seite selbst.', 403);
  if (salon.halt) return angehalten(salon, req, p, post);
  const c = salon.begin();
  if (p === '/api/live') return salon.live(req);
  const body = post ? await rumpf(req, await hoechstens(salon, p, req)) : {},
    kunde = finde(KUNDENSEITE, p, post);
  if (kunde) return kunde.antwort(salon, { req, url, post, body, c, teile: kunde.teile });
  if (p.startsWith('/api/admin')) {
    const s = await sitzungVon(salon, req);
    if (!s) return json({ error: 'login', fresh: !salon.speicher.get('passwort') }, 401);
    const weg = finde(VERWALTUNG, p, post);
    if (weg) return weg.antwort(salon, { req, url, post, body, c, s, teile: weg.teile });
  }
  return json({ error: 'Nicht gefunden.' }, 404);
}
