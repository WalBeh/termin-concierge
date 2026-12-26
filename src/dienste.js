// Fremde Dienste: Resend (E-Mail), WhatsApp über Meta, Stripe (Anzahlung), Turnstile (Bot-Schutz).
// Jede Funktion wirft bei einem Fehler, der Aufrufer entscheidet über Wiederholung.
import { ENTWURF, PRUEFER, auftrag, lies } from './uebersetzer.js';
import { b64, hmac, hmac64, same } from './krypto.js';

export class DienstFehler extends Error {
  constructor(text, status, code) {
    super(text);
    this.status = status;
    this.code = code;
  }
}
// Nur in der lokalen Testumgebung lassen sich die Adressen umbiegen, damit Tests nie echte Dienste erreichen
const host = (env, key, url) => (env.LOKAL === '1' && env.TEST_DIENSTE ? `${env.TEST_DIENSTE}/${key}` : url);

async function call(url, init, wer) {
  let r;
  try {
    r = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
  } catch {
    throw new DienstFehler(`${wer} ist gerade nicht erreichbar.`, 0);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok)
    throw new DienstFehler(
      `${wer}: ${String(j.message || j.error?.message || 'Fehler ' + r.status).slice(0, 200)}`,
      r.status,
      j.name,
    );
  return j;
}

export const mail = (env, key, { from, to, replyTo, subject, html, text, ics, headers }, id) =>
  call(
    host(env, 'resend', 'https://api.resend.com') + '/emails',
    {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        ...(id ? { 'Idempotency-Key': id } : {}),
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        html,
        text,
        ...(replyTo ? { reply_to: replyTo } : {}),
        ...(headers ? { headers } : {}),
        ...(ics
          ? {
              attachments: [
                {
                  filename: 'termin.ics',
                  content: b64(new TextEncoder().encode(ics)),
                  content_type: 'text/calendar; charset=utf-8; method=PUBLISH',
                },
              ],
            }
          : {}),
      }),
    },
    'Resend',
  );

/* ---------- Zustellung: Resend meldet, was aus einer E-Mail geworden ist ---------- */
// Nur diese Meldungen. Ob jemand die E-Mail öffnet oder auf einen Link tippt, will die App nicht wissen.
export const MELDUNGEN = [
  'email.delivered',
  'email.delivery_delayed',
  'email.bounced',
  'email.failed',
  'email.suppressed',
];
const resend = (env, key, method, path, data) =>
  call(
    host(env, 'resend', 'https://api.resend.com') + path,
    {
      method,
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: data && JSON.stringify(data),
    },
    'Resend',
  );
const webhook = async (env, key, url) => {
  const l = (await resend(env, key, 'GET', '/webhooks')).data || [];
  return { l, da: l.find(x => x.endpoint === url) };
};
// Trägt die App bei Resend ein und gibt den Schlüssel für die Signatur zurück. Steht sie dort schon, wird nur dieser Eintrag benutzt, andere bleiben unberührt.
export async function meldenAn(env, key, url) {
  const { l, da } = await webhook(env, key, url);
  if (da) {
    await resend(env, key, 'PATCH', '/webhooks/' + da.id, { events: MELDUNGEN, status: 'enabled' });
    return (await resend(env, key, 'GET', '/webhooks/' + da.id)).signing_secret;
  }
  try {
    return (await resend(env, key, 'POST', '/webhooks', { endpoint: url, events: MELDUNGEN })).signing_secret;
  } catch (e) {
    if (l.length && e.status >= 400 && e.status < 500) e.voll = true;
    throw e;
  } // im kostenlosen Tarif geht nur ein Eintrag
}
export async function meldenAus(env, key, url) {
  const { da } = await webhook(env, key, url);
  if (da) await resend(env, key, 'DELETE', '/webhooks/' + da.id);
}
// Prüft, dass die Meldung wirklich von Resend kommt und nicht älter als fünf Minuten ist. Jeder neue Versuch von Resend ist neu unterschrieben.
export async function resendEvent(secret, head, body, now = Date.now()) {
  const id = head.get('svix-id'),
    t = head.get('svix-timestamp'),
    sigs = (head.get('svix-signature') || '')
      .split(' ')
      .filter(x => x.startsWith('v1,'))
      .slice(0, 5);
  if (!id || !/^\d+$/.test(t || '') || Math.abs(now / 1000 - t) > 300) return null;
  const want = 'v1,' + (await hmac64(secret.replace(/^whsec_/, ''), `${id}.${t}.${body}`));
  for (const s of sigs)
    if (await same(s, want))
      try {
        return JSON.parse(body);
      } catch {
        return null;
      }
  return null;
}
// Was die Meldung für den Betrieb heißt. st: da (vom Mailserver des Kunden angenommen), spaeter (Resend versucht es weiter) oder nicht. tot: An diese Adresse braucht es keinen weiteren Versuch.
// Der Wortlaut der Fehlermeldung wird nicht übernommen, darin kann die Adresse stehen.
export function zustellung({ type, data = {} }) {
  if (type === 'email.delivered') return { st: 'da' };
  if (type === 'email.delivery_delayed') return { st: 'spaeter' };
  if (type === 'email.suppressed' || (type === 'email.bounced' && data.bounce?.subType === 'Suppressed'))
    return { st: 'nicht', grund: 'sperre', tot: true };
  if (type === 'email.bounced')
    return data.bounce?.type === 'Transient'
      ? { st: 'nicht', grund: 'voll' }
      : { st: 'nicht', grund: 'adresse', tot: (data.bounce?.type || 'Permanent') === 'Permanent' };
  if (type === 'email.failed') return { st: 'nicht', grund: /quota/i.test(data.failed?.reason) ? 'limit' : 'versand' };
  return null;
}

const graph = env => host(env, 'graph', 'https://graph.facebook.com/v23.0');
const gHead = key => ({ Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' });
export const waSend = (env, key, phoneId, { to, template, lang, vars, token }) =>
  call(
    `${graph(env)}/${phoneId}/messages`,
    {
      method: 'POST',
      headers: gHead(key),
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: {
          name: template,
          language: { code: lang },
          components: [
            { type: 'body', parameters: vars.map(text => ({ type: 'text', text })) },
            ...(token
              ? [{ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: token }] }]
              : []),
          ],
        },
      }),
    },
    'WhatsApp',
  );
export const waTemplate = (env, key, wabaId, body) =>
  call(
    `${graph(env)}/${wabaId}/message_templates`,
    { method: 'POST', headers: gHead(key), body: JSON.stringify(body) },
    'WhatsApp',
  );
export const waStatus = (env, key, wabaId) =>
  call(
    `${graph(env)}/${wabaId}/message_templates?fields=name,language,status&limit=100`,
    { headers: gHead(key) },
    'WhatsApp',
  );

function form(o, pre = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(o)) {
    const n = pre ? `${pre}[${k}]` : k;
    if (v && typeof v === 'object') form(v, n, out);
    else if (v != null) out.set(n, String(v));
  }
  return out;
}
export const stripe = (env, key, method, path, data, id) =>
  call(
    host(env, 'stripe', 'https://api.stripe.com') + '/v1' + path,
    {
      method,
      headers: {
        Authorization: 'Bearer ' + key,
        ...(data ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        ...(id ? { 'Idempotency-Key': id } : {}),
      },
      body: data ? form(data).toString() : undefined,
    },
    'Stripe',
  );

// Prüft, dass die Meldung wirklich von Stripe kommt und nicht älter als fünf Minuten ist
export async function stripeEvent(secret, header, body, now = Date.now()) {
  const parts = (header || '').split(',').map(x => x.split('=')),
    t = parts.find(x => x[0] === 't')?.[1],
    sigs = parts.filter(x => x[0] === 'v1').map(x => x[1]);
  if (!t || Math.abs(now / 1000 - t) > 300) return null;
  const want = await hmac(secret, `${t}.${body}`);
  for (const s of sigs) if (await same(s, want)) return JSON.parse(body);
  return null;
}

export async function turnstile(env, secret, token, ip) {
  const r = await call(
    host(env, 'turnstile', 'https://challenges.cloudflare.com/turnstile/v0') + '/siteverify',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: token || '', remoteip: ip }),
    },
    'Bot-Schutz',
  );
  return r.success === true;
}

/* ---------- Übersetzung mit Workers AI ---------- */
// Der Anschluss heißt env.AI und kommt beim Hochladen dazu (einrichten.mjs). In Tests und in der Vorschau antwortet ein nachgestellter Dienst.
const leer = e => /3036|4006|free allocation|neurons/i.test(`${e.code || ''} ${e.message || ''}`); // Tageskontingent verbraucht, um 0 Uhr UTC geht es weiter
export const neuerTag = (t = Date.now()) => Math.floor(t / 864e5) * 864e5 + 864e5;
export async function uebersetze(env, sprache, texte, betrieb) {
  const lokal = env.LOKAL === '1' && !env.AI;
  if (!lokal && !env.AI) throw new DienstFehler('Der Anschluss für die Übersetzung fehlt.', 0);
  const frage = async ([modell, mehr], entwurf) => {
    const x = {
      messages: auftrag(sprache, texte, betrieb, entwurf),
      temperature: 0.2,
      max_completion_tokens: 6000,
      ...mehr,
    };
    let uhr;
    try {
      return lies(
        lokal
          ? await call(
              host(env, 'ki', 'http://127.0.0.1:9') + '/' + modell,
              { method: 'POST', body: JSON.stringify(x) },
              'Übersetzung',
            )
          : await Promise.race([
              env.AI.run(modell, x),
              new Promise((_, nein) => {
                uhr = setTimeout(() => nein(new Error('Zeitüberschreitung')), 60000);
              }),
            ]),
        texte,
        sprache.code,
      );
    } finally {
      clearTimeout(uhr);
    }
  };
  let entwurf = null,
    fehler = null;
  try {
    entwurf = await frage(ENTWURF);
  } catch (e) {
    fehler = e;
  }
  const da = entwurf && Object.keys(entwurf).length > 0;
  if (!fehler || !leer(fehler))
    try {
      return { ...entwurf, ...(await frage(PRUEFER, da ? entwurf : undefined)) };
    } catch (e) {
      if (da) return entwurf;
      fehler = e;
    }
  throw leer(fehler)
    ? new DienstFehler('Das Tageskontingent für Übersetzungen ist aufgebraucht.', 429, 'kontingent')
    : new DienstFehler('Die Übersetzung ist gerade nicht erreichbar.', 0);
}
