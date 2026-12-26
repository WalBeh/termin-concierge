// Das Salon-Objekt: genau eine Instanz, in der alle Termine liegen. Der Name stammt aus der ersten Version und muss so bleiben.
// Es arbeitet Änderungen nacheinander ab. Prüfen und Eintragen passieren ohne Pause dazwischen,
// deshalb kann dieselbe Zeit nie zweimal vergeben werden.
import { DurableObject } from 'cloudflare:workers';
import * as D from './dienste.js';
import * as K from './krypto.js';
import { DE } from './pakete.js';
import { antworte } from './salon/adressen.js';
import { expirePay } from './salon/anzahlung.js';
import { verfallen } from './salon/folgetermin.js';
import { T } from './salon/gemeinsam.js';
import { HOUR, json, MIN, must, Nein } from './salon/hilfen.js';
import { oeffentlich } from './salon/kundenseite.js';
import { erinnereAnTermine, naechsterWecker, raeumeAuf } from './salon/pflege.js';
import { aufschliessen } from './salon/schluessel.js';
import { Speicher } from './salon/speicher.js';
import { anfrageBis } from './salon/termin.js';
import { kiOffen, starteUebersetzung } from './salon/uebersetzung.js';
import { verschicke } from './salon/versand.js';
import { MAX_SOCKETS } from './salon/vorgaben.js';
import { planeErinnerungen } from './salon/wiederkommen.js';
import { sitzungVon } from './salon/zugang.js';

export class Salon extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.speicher = new Speicher(ctx.storage.sql, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.laeufe = new Set(); // E-Mails, die gerade an Resend gehen
    this.halt = aufschliessen(this);
  }
  // Vor jeder Anfrage und jedem Wecker: Einstellungen laden und Abgelaufenes auflösen
  begin() {
    // Abgelaufene Reservierungen verschwinden sofort. Offene Zahlungen erst, wenn Stripe die Zahlungsseite geschlossen hat.
    const n = this.speicher.verfalleneWeg();
    const c = this.speicher.cfg();
    T.configure(c);
    // Anfragen aus Versionen vor 2.25 haben noch keine Frist. Sie zählt ab jetzt, damit nach dem Update keine sofort abläuft.
    if (!this.fristen) {
      this.fristen = true;
      for (const b of this.speicher.rows("st = 'req' AND until IS NULL"))
        this.speicher.save({ ...b, until: anfrageBis(this, b, c) });
    }
    const aus = this.speicher.rows("st IN ('vor', 'req') AND until <= ?", Date.now());
    for (const b of aus) verfallen(this, b);
    if (n || aus.length) this.push(c);
    return c;
  }

  async fetch(req) {
    try {
      return await antworte(this, req);
    } catch (e) {
      if (e instanceof Nein) return json({ error: e.message, ...e.more }, e.status);
      if (e instanceof D.DienstFehler) return json({ error: e.message }, 502);
      console.error(e?.stack || e);
      return json({ error: DE['fehler.allgemein'], key: 'fehler.allgemein' }, 500);
    }
  }

  async live(req) {
    must(req.headers.get('Upgrade') === 'websocket', 'Nur für Live-Verbindungen.', 426);
    const admin = new URL(req.url).searchParams.get('admin') === '1' && (await sitzungVon(this, req));
    must(admin || this.ctx.getWebSockets('kunde').length < MAX_SOCKETS, 'Zu viele Verbindungen.', 503);
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [admin ? 'admin' : 'kunde']);
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage() {}
  webSocketClose(ws) {
    try {
      ws.close();
    } catch {}
  }
  push(c = this.speicher.cfg()) {
    const send = (tag, x) => {
      for (const ws of this.ctx.getWebSockets(tag))
        try {
          ws.send(x);
        } catch {}
    };
    const k = this.ctx.getWebSockets('kunde').length ? JSON.stringify(oeffentlich(this, c)) : '';
    if (k) send('kunde', k);
    send('admin', '{"t":"neu"}');
  }
  // Nach jeder Änderung: alle offenen Seiten auffrischen, Nachrichten losschicken, Wecker stellen
  async changed() {
    this.push();
    await this.wake();
    this.ctx.waitUntil(verschicke(this));
    this.ctx.waitUntil(starteUebersetzung(this));
  }
  // Der Kunde war schneller, Rückgängig gilt nicht mehr
  vergiss(id) {
    if (this.back?.rows.some(r => r.id === id)) this.back = null;
  }
  async wake() {
    const a = this.speicher.naechsteFrist(),
      b = this.speicher.ausgangAb();
    const ki = kiOffen(this, this.speicher.cfg()).length
      ? (this.speicher.get('kiStand')?.ab ?? Date.now() + 2 * MIN)
      : Infinity; // falls die App mitten im Übersetzen neu startet
    const t = Math.max(Date.now() + 500, Math.min(a ?? Infinity, b ?? Infinity, ki, naechsterWecker(this)));
    if ((await this.ctx.storage.getAlarm()) !== t) await this.ctx.storage.setAlarm(t);
  }
  async alarm() {
    if (this.halt) return this.ctx.storage.setAlarm(Date.now() + HOUR); // angehalten: nichts verschicken, nichts löschen, später wieder nachsehen
    this.begin();
    for (const b of this.speicher.rows("st = 'pay' AND until <= ?", Date.now()))
      await expirePay(this, b).catch(() => {
        const x = this.speicher.byId(b.id);
        if (x?.st === 'pay') this.speicher.save({ ...x, until: Date.now() + 5 * MIN });
      });
    const n = this.speicher.now();
    if (n.m >= 600 && this.speicher.get('tag') !== n.d) {
      this.speicher.set('tag', n.d);
      erinnereAnTermine(this, n);
      await planeErinnerungen(this, n).catch(e => console.error(e?.stack || e));
      raeumeAuf(this, n);
    }
    this.push();
    await verschicke(this);
    await this.wake();
    this.ctx.waitUntil(starteUebersetzung(this));
  }

  // [vorher] zum Rückgängigmachen, { id, neu } für neue Einträge
  snap(...rows) {
    this.back = { id: K.random(6), rows };
    return this.back.id;
  }
}
