// Kleine Helfer für alle Teile des Servers: Fehlermeldungen, Antworten und das Prüfen von Eingaben.
import { DE } from '../pakete.js';
import { S } from './gemeinsam.js';

export const MIN = 6e4,
  HOUR = 36e5,
  DAY = 864e5;

export class Nein extends Error {
  constructor(text, status = 400, more = {}) {
    super(text);
    this.status = status;
    this.more = more;
  }
}
export const must = (ok, text, status, more) => {
  if (!ok) throw new Nein(text, status, more);
};
// Meldungen für Kunden: der Browser zeigt sie über den Schlüssel in der Sprache des Kunden
export const kunde = (ok, key, status, more = {}) => {
  if (!ok) throw new Nein(S.fuelle(DE[key], more), status, { key, ...more });
};
export const json = (x, status = 200, headers = {}) =>
  Response.json(x, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  });
export const bildAntwort = l =>
  new Response(
    Uint8Array.from(atob(l.b64), x => x.charCodeAt(0)),
    {
      headers: {
        'Content-Type': l.typ,
        'Cache-Control': 'public, max-age=31536000',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'",
      },
    },
  );
export const bildAus = (x, max) => {
  const m = String(x || '').match(/^data:(image\/(?:png|webp|jpeg));base64,([A-Za-z0-9+/]+=*)$/);
  must(m && m[2].length < max, 'Das Bild ist zu groß oder kein PNG, JPG oder WebP.');
  return { typ: m[1], b64: m[2] };
};
export const str = (x, n) =>
  String(x ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, n);
export const isDay = d =>
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  !Number.isNaN(Date.parse(d)) &&
  new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
export const isMail = x => /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]{2,}$/.test(x) && x.length <= 120;
export const isMin = (x, step) => Number.isInteger(x) && x >= 0 && x <= 1440 && x % step === 0;
export const str2 = (x, n) => {
  const s = String(x ?? '');
  must(s.length <= n, 'Dieser Text ist zu lang.');
  return s;
};

export async function rumpf(req, max) {
  const raw = await req.text();
  must(raw.length < max, 'Zu viele Daten.', 413);
  let body;
  try {
    body = JSON.parse(raw || '{}');
  } catch {
    throw new Nein('Ungültige Anfrage.');
  }
  must(body && typeof body === 'object' && !Array.isArray(body), 'Ungültige Anfrage.');
  return body;
}
