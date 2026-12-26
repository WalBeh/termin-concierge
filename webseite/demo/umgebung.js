// Was der Server der App sonst von Cloudflare bekommt, nachgestellt für den Browser. esbuild setzt diese Namen in src/ ein (siehe webseite/bauen.mjs).
export class DurableObject {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }
}

// Die Klassen des Browsers erlauben weder Cookies noch den Status 101
class Kopf {
  constructor(h = {}) {
    this.m = new Map();
    this.cookies = [];
    for (const [k, v] of Object.entries(h)) this.append(k, v);
  }
  append(k, v) {
    if (k.toLowerCase() === 'set-cookie') this.cookies.push(v);
    else this.m.set(k.toLowerCase(), String(v));
  }
  set(k, v) {
    this.append(k, v);
  }
  get(k) {
    return this.m.get(k.toLowerCase()) ?? null;
  }
}
export class Response {
  constructor(body, { status = 200, headers, webSocket } = {}) {
    Object.assign(this, { body, status, headers: new Kopf(headers), webSocket });
  }
  static json(x, o) {
    return new Response(JSON.stringify(x), o);
  }
}
export class WebSocketRequestResponsePair {}
export class WebSocketPair {
  constructor() {
    const a = { empfang() {} };
    this[1] = { send: x => a.empfang(x), close() {} };
    a.server = this[1];
    this[0] = a;
  }
}
export const fetch = async () => {
  throw new Error('In der Demo geht nichts nach draußen.');
};
export const console = { ...globalThis.console, error() {} };

// Alles bleibt im Arbeitsspeicher dieser Seite und ist beim Schließen weg, deshalb ohne Verschlüsselung
export const istZu = x => typeof x === 'string' && x.startsWith('k1.');
export const gueltig = () => true;
export const tresor = () => ({
  zu: (ort, x) => 'k1.' + JSON.stringify(x),
  auf: (ort, s) => JSON.parse(s.slice(3)),
  kennung: (zweck, text) => `k1.${zweck}:${text}`,
});
