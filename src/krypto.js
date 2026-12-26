// Kleine Helfer rund um Zufall, Hashes und verschlüsselte Schlüssel.
const enc = new TextEncoder(),
  dec = new TextDecoder();
export const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export const b64 = bytes => {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
};
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export const random = (n = 18) =>
  b64(crypto.getRandomValues(new Uint8Array(n)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
export const code = (n = 8) =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), x => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join('');
export const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

export async function hmac(key, text) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}
// Wie hmac, aber mit einem Schlüssel aus Bytes und Base64 als Ergebnis (Signaturen von Resend)
export async function hmac64(key, text) {
  const k = await crypto.subtle.importKey('raw', unb64(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}
// Vergleicht über Hashes, damit weder Inhalt noch Länge an der Antwortzeit ablesbar sind
export const same = async (a, b) => {
  const [x, y] = await Promise.all([sha('v' + a), sha('v' + b)]);
  return crypto.subtle.timingSafeEqual(enc.encode(x), enc.encode(y));
};

export async function hashPassword(password, pepper, salt = random(16)) {
  const k = await crypto.subtle.importKey('raw', enc.encode(await hmac(pepper, password)), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 },
    k,
    256,
  );
  return `${salt}.${hex(bits)}`;
}
export const checkPassword = async (password, pepper, stored) =>
  same(await hashPassword(password, pepper, stored.split('.')[0]), stored);

const aes = async secret =>
  crypto.subtle.importKey(
    'raw',
    await crypto.subtle.digest('SHA-256', enc.encode('schluessel:' + secret)),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt'],
  );
export async function seal(secret, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return b64(iv) + '.' + b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(secret), enc.encode(text)));
}
export async function unseal(secret, sealed) {
  try {
    const [iv, data] = sealed.split('.').map(unb64);
    return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await aes(secret), data));
  } catch {
    return null;
  }
}
