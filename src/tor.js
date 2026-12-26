// Passwort vor der ganzen Seite, nur für Testversionen. Im echten Betrieb gibt es das Secret TEST_PASSWORT nicht, dann ist alles offen.
import { hmac, same } from './krypto.js';
const TAGE = 30;
const page = (status, hint = '') =>
  new Response(
    `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>Testversion</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;font:18px/1.5 system-ui,sans-serif;background:light-dark(#f6f7fb,#10131f);color:light-dark(#16213d,#eef1fb)}form{display:grid;gap:14px;width:min(320px,calc(100vw - 40px))}h1{margin:0;font-size:26px}
input,button{font:inherit;padding:12px 14px;border-radius:10px;border:1px solid #8d99b8;box-sizing:border-box;width:100%}button{background:#1f45c4;border-color:#1f45c4;color:#fff;font-weight:600}p{margin:0;color:light-dark(#b3202c,#ff9a9f)}</style></head><body>
<form method="post" action="/anmelden"><h1>Testversion</h1><label for="p">Passwort der Testversion</label><input id="p" name="passwort" type="password" autocomplete="current-password" required autofocus>${hint && `<p role="alert">${hint}</p>`}<button>Öffnen</button></form>
<script src="/anmelden.js"></script></body></html>`,
    {
      status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
        'Content-Security-Policy':
          "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; form-action 'self'; frame-ancestors 'none'",
      },
    },
  );
// Persönliche Links tragen ihren Schlüssel hinter dem #. Der übersteht die Anmeldung nur, wenn die Seite ihn mitnimmt.
const SCRIPT =
  "document.querySelector('form').action='/anmelden?zu='+encodeURIComponent(location.pathname==='/anmelden'?'/':location.pathname)+location.hash";

// Gibt eine Antwort zurück, wenn der Zugang noch fehlt, sonst null
export async function tor(request, env, url) {
  const pw = env.TEST_PASSWORT;
  if (url.pathname === '/anmelden.js')
    return new Response(SCRIPT, { headers: { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' } });
  if (request.method === 'POST' && url.pathname === '/anmelden') {
    const form = await request.formData().catch(() => null);
    if (!(await same(String(form?.get('passwort') ?? ''), pw))) return page(401, 'Das Passwort stimmt nicht.');
    const bis = Math.floor(Date.now() / 1000) + TAGE * 86400,
      zu = url.searchParams.get('zu') || '/';
    return new Response(null, {
      status: 303,
      headers: {
        Location: /^\/[a-z]*$/.test(zu) ? zu : '/',
        'Cache-Control': 'no-store',
        'Set-Cookie': `test_zugang=${bis}.${await hmac(pw, 'cookie:' + bis)}; Path=/; Max-Age=${TAGE * 86400}; HttpOnly; Secure; SameSite=Lax`,
      },
    });
  }
  const m = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)test_zugang=(\d{1,12})\.([0-9a-f]{64})/);
  return m && +m[1] > Date.now() / 1000 && (await same(m[2], await hmac(pw, 'cookie:' + m[1]))) ? null : page(401);
}
