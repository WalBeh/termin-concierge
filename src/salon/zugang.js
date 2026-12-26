// Anmelden in der Verwaltung und Zähler gegen zu viele Versuche.
import * as K from '../krypto.js';
import { HOUR, json, MIN, must, str } from './hilfen.js';
import { SESSION } from './vorgaben.js';

export async function absender(salon, req) {
  // gekürzter, verschlüsselter Schlüssel statt der IP-Adresse selbst
  const ip = req.headers.get('CF-Connecting-IP') || 'lokal';
  return (
    await K.hmac(salon.env.APP_SECRET, 'ip:' + (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip))
  ).slice(0, 16);
}

export async function sitzungVon(salon, req) {
  // Ältere Versionen haben dem Namen etwas vorangestellt. Wer damit angemeldet ist, bleibt es.
  const k = req.headers.get('Cookie') || '',
    t = (k.match(/(?:^|;\s*)sitzung=([\w-]{20,60})/) || k.match(/(?:^|;\s*)[a-z]+_sitzung=([\w-]{20,60})/))?.[1];
  if (!t) return null;
  const h = await K.sha(t);
  return salon.speicher.sitzung(h);
}

export async function meldeAn(salon) {
  const t = K.random(32);
  salon.speicher.sitzungAnlegen(await K.sha(t), Date.now() + SESSION);
  return json({ ok: true }, 200, {
    'Set-Cookie': `sitzung=${t}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION / 1000}`,
  });
}

// Erster Start oder vergessenes Passwort: nur mit dem Code, den das Einrichtungsskript anzeigt. Jeder Code gilt einmal.
export async function ersterStart(salon, x, req) {
  must(
    salon.speicher.limit('start:' + (await absender(salon, req)), 10, HOUR),
    'Zu viele Versuche. Bitte warte eine Stunde.',
    429,
  );
  const want = salon.env.SETUP_CODE || '',
    used = salon.speicher.get('codeBenutzt'),
    h = await K.sha('code:' + want);
  must(
    want.length >= 16 && used !== h && (await K.same(str(x.code, 80), want)),
    'Dieser Einrichtungslink gilt nicht mehr. Lass dir von Claude Code einen neuen geben.',
    403,
  );
  const pw = String(x.password ?? '');
  must(pw.length >= 10 && pw.length <= 200, 'Das Passwort braucht mindestens 10 Zeichen.');
  const p = await K.hashPassword(pw, salon.env.APP_SECRET);
  must(salon.speicher.get('codeBenutzt') !== h, 'Dieser Einrichtungslink gilt nicht mehr.', 403);
  salon.speicher.set('passwort', p);
  salon.speicher.set('codeBenutzt', h);
  salon.speicher.sitzungenWeg();
  return meldeAn(salon);
}

export async function anmelden(salon, x, req) {
  const k = 'login:' + (await absender(salon, req)),
    p = salon.speicher.get('passwort');
  must(salon.speicher.limit(k, 8, 15 * MIN), 'Zu viele Versuche. Bitte warte eine Viertelstunde.', 429);
  must(
    p && (await K.checkPassword(String(x.password ?? '').slice(0, 200), salon.env.APP_SECRET, p)),
    'Das Passwort stimmt nicht.',
    401,
  );
  salon.speicher.limitWeg(k);
  return meldeAn(salon);
}
