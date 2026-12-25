// Fremde Dienste: Resend (E-Mail), WhatsApp über Meta, Stripe (Anzahlung), Turnstile (Bot-Schutz).
// Jede Funktion wirft bei einem Fehler, der Aufrufer entscheidet über Wiederholung.
import { b64, hmac, same } from './krypto.js';

export class DienstFehler extends Error { constructor(text, status) { super(text); this.status = status; } }
// Nur in der lokalen Testumgebung lassen sich die Adressen umbiegen, damit Tests nie echte Dienste erreichen
const host = (env, key, url) => (env.LOKAL === '1' && env.TEST_DIENSTE ? `${env.TEST_DIENSTE}/${key}` : url);

async function call(url, init, wer) {
  let r;
  try { r = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) }); } catch { throw new DienstFehler(`${wer} ist gerade nicht erreichbar.`, 0); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new DienstFehler(`${wer}: ${String(j.message || j.error?.message || 'Fehler ' + r.status).slice(0, 200)}`, r.status);
  return j;
}

export const mail = (env, key, { from, to, replyTo, subject, html, text, ics, headers }, id) => call(host(env, 'resend', 'https://api.resend.com') + '/emails', {
  method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', ...(id ? { 'Idempotency-Key': id } : {}) },
  body: JSON.stringify({ from, to: [to], subject, html, text, ...(replyTo ? { reply_to: replyTo } : {}), ...(headers ? { headers } : {}),
    ...(ics ? { attachments: [{ filename: 'termin.ics', content: b64(new TextEncoder().encode(ics)), content_type: 'text/calendar; charset=utf-8; method=PUBLISH' }] } : {}) }),
}, 'Resend');

const graph = env => host(env, 'graph', 'https://graph.facebook.com/v23.0');
const gHead = key => ({ Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' });
export const waSend = (env, key, phoneId, { to, template, lang, vars, token }) => call(`${graph(env)}/${phoneId}/messages`, {
  method: 'POST', headers: gHead(key),
  body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'template', template: { name: template, language: { code: lang }, components: [
    { type: 'body', parameters: vars.map(text => ({ type: 'text', text })) },
    ...(token ? [{ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: token }] }] : []),
  ] } }),
}, 'WhatsApp');
export const waTemplate = (env, key, wabaId, body) => call(`${graph(env)}/${wabaId}/message_templates`, { method: 'POST', headers: gHead(key), body: JSON.stringify(body) }, 'WhatsApp');
export const waStatus = (env, key, wabaId) => call(`${graph(env)}/${wabaId}/message_templates?fields=name,language,status&limit=100`, { headers: gHead(key) }, 'WhatsApp');

function form(o, pre = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(o)) {
    const n = pre ? `${pre}[${k}]` : k;
    if (v && typeof v === 'object') form(v, n, out); else if (v != null) out.set(n, String(v));
  }
  return out;
}
export const stripe = (env, key, method, path, data, id) => call(host(env, 'stripe', 'https://api.stripe.com') + '/v1' + path, {
  method, headers: { Authorization: 'Bearer ' + key, ...(data ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}), ...(id ? { 'Idempotency-Key': id } : {}) },
  body: data ? form(data).toString() : undefined,
}, 'Stripe');

// Prüft, dass die Meldung wirklich von Stripe kommt und nicht älter als fünf Minuten ist
export async function stripeEvent(secret, header, body, now = Date.now()) {
  const parts = (header || '').split(',').map(x => x.split('=')), t = parts.find(x => x[0] === 't')?.[1], sigs = parts.filter(x => x[0] === 'v1').map(x => x[1]);
  if (!t || Math.abs(now / 1000 - t) > 300) return null;
  const want = await hmac(secret, `${t}.${body}`);
  for (const s of sigs) if (await same(s, want)) return JSON.parse(body);
  return null;
}

export async function turnstile(env, secret, token, ip) {
  const r = await call(host(env, 'turnstile', 'https://challenges.cloudflare.com/turnstile/v0') + '/siteverify', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret, response: token || '', remoteip: ip }),
  }, 'Bot-Schutz');
  return r.success === true;
}
