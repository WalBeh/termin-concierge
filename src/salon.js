// Das Salon-Objekt: genau eine Instanz, in der alle Termine liegen. Der Name stammt aus der ersten Version und muss so bleiben.
// Es arbeitet Änderungen nacheinander ab. Prüfen und Eintragen passieren ohne Pause dazwischen,
// deshalb kann dieselbe Zeit nie zweimal vergeben werden.
import { DurableObject } from 'cloudflare:workers';
import '../gemeinsam/logic.js';
import '../gemeinsam/sprache.js';
import '../gemeinsam/branchen.js';
import '../gemeinsam/farbe.js';
import '../gemeinsam/nachrichten.js';
import '../gemeinsam/suche.js';
import '../gemeinsam/kunden.js';
import * as K from './krypto.js';
import * as D from './dienste.js';
import { PAKET as KI_PAKET } from './uebersetzer.js';
import { tresor, istZu, gueltig } from './tresor.js';
import { terminDatei, aboDatei } from './kalender.js';
import { kennung } from './kennung.js';
import { VERSION } from './version.js';
import { FORMAT, KENNZEICHEN } from './sicherung.js';
import { brief, strecke, terminBox, zeitenBox } from './post.js';
import { PAKETE, DE, vorlage, plan, verwandt, fremd } from './pakete.js';

const T = globalThis.Termin,
  N = globalThis.Nachricht,
  S = globalThis.Sprache,
  B = globalThis.Branchen,
  F = globalThis.Farbe;
const MIN = 6e4,
  HOUR = 36e5,
  DAY = 864e5;
const HOLD = 10 * MIN,
  VERIFY = 30 * MIN,
  KEEP_DAYS = 30,
  KEEP_PAID_DAYS = 180,
  SESSION = 90 * DAY;
const MAX_OPEN = 2,
  MAX_REQ = 20,
  /* mehr, als ein Anschluss am Tag buchen darf */ MAX_VERIFY = 10,
  MAX_HOLDS = 15,
  MAX_SOCKETS = 300;
const START = {
  ...T.DEFAULTS,
  v: 2,
  branche: '',
  services: B.BRANCHEN.find(b => b.id === 'leer').services,
  felder: [],
  produkte: { an: false, liste: [] },
  prof: { max: 0 },
  profile: T.PROFILE,
  std: 'offen',
  tage: {},
  web: false,
  setup: 0,
  salon: {
    name: 'Mein Betrieb',
    slogan: '',
    ueber: '',
    taetigkeit: '',
    kammer: '',
    owner: '',
    street: '',
    city: '',
    phone: '',
    whatsapp: '',
    email: '',
    uid: '',
  },
  look: { design: 'shadcn', farbe: F.STANDARD, icon: 'calendar-days', logo: 0, titel: 0, titelPos: 50, portrait: 0 },
  sprachen: { std: 'de', an: ['de'] },
  mail: { from: '', ok: false, aus: false },
  dep: { on: false, amount: 20 },
  wa: { on: false, phoneId: '', wabaId: '' },
  bot: { site: '' },
  base: '',
  concierge: { an: false, phone: '', adr: true, weg: 'wa' },
  sperrliste: [],
  anfrageFrist: 48,
  adrSpaet: false,
  aboNeutral: false,
  uebersetzen: true,
};
// Einstellungen aus Version 1 (nur Friseur, Deutsch und Türkisch, eine Dauer für alles) in die heutige Form bringen
const ICONS = Object.fromEntries(B.BRANCHEN[0].services.map(s => [s.id, s.icon]));
const ausV1 = ({ dur = 60, ...c }) => ({
  ...c,
  v: 2,
  branche: 'friseur',
  slot: dur,
  setup: c.setup >= 5 ? 9 : c.setup ? c.setup + 1 : 0,
  look: { design: 'shadcn', farbe: '#2546c7', icon: 'scissors', logo: 0 },
  sprachen: { std: 'de', an: ['de', 'tr'] },
  salon: { name: 'Friseur', taetigkeit: B.BRANCHEN[0].taetigkeit, kammer: B.BRANCHEN[0].kammer, ...c.salon },
  wa: { ...c.wa, on: false }, // die Vorlagen heißen jetzt anders
  services: (c.services?.length ? c.services : B.BRANCHEN[0].services).map(s => ({
    puf: 0,
    ab: false,
    ort: 'hier',
    info: '',
    icon: ICONS[s.id] || 'scissors',
    ...s,
    dur: null,
  })),
});
const SECRETS = ['resend', 'stripe', 'stripeHook', 'wa', 'bot', 'resendHook'];
const HOOK = /^whsec_[A-Za-z0-9+/]{16,}=*$/; // Schlüssel, mit dem Resend seine Meldungen unterschreibt
const MEINE = 5; // so viele kommende Termine merkt sich ein Browser
const CFG_ZU = ['sperrliste', 'concierge']; // Einstellungen, die verschlüsselt gespeichert werden
const LESBAR = ['pay', 'dur', 'plan']; // was von einem Termin neben Tag, Uhrzeit, Stand und Frist lesbar gespeichert wird
const BEISEITE_TAGE = 180; // so lange bleiben Daten eines verlorenen Schlüssels höchstens liegen
const KI_AM_TAG = 150,
  KI_ZUGLEICH = 3,
  KI_VERSUCHE = 3; // Übersetzungen am Tag (je zwei Anfragen), Sprachen gleichzeitig, und wie oft ein Text versucht wird, bevor das Original stehen bleibt
const NACHFRIST = 14; // so viele Tage nach dem passenden Tag verfällt eine Erinnerung, die nicht verschickt werden konnte
// Am Telefon geklärt heißt: Der Kunde kennt Termin, Zeit und Dauer. Dann erledigen sich alle drei Nachrichten auf einmal.
const GEKLAERT = ['steht', 'verschoben', 'laenger'];
const WA_KINDS = ['bestaetigen', 'steht', 'erinnerung', 'verschoben', 'laenger', 'vorschlag', 'absage', 'abgesagt'],
  WA_EXTRA = ['laenger', 'vorschlag', 'absage']; // fehlt nur für diese die Freigabe, läuft alles andere weiter

const HALT = {
  neu: 'Für die Kundendaten gibt es noch keinen Schlüssel.',
  fehlt: 'Der Schlüssel für die Kundendaten fehlt.',
  ungueltig: 'Der Schlüssel für die Kundendaten ist nicht vollständig.',
  falsch: 'Der Schlüssel für die Kundendaten passt nicht.',
  umstellung: 'Die Kundendaten ließen sich nicht verschlüsseln.',
};

const FELDER = /\{(name|wann|leistung|alt|bis|dauer|bisher|ende)\}/g; // was in einer WhatsApp-Vorlage stehen kann

class Nein extends Error {
  constructor(text, status = 400, more = {}) {
    super(text);
    this.status = status;
    this.more = more;
  }
}
const must = (ok, text, status, more) => {
  if (!ok) throw new Nein(text, status, more);
};
// Meldungen für Kunden: der Browser zeigt sie über den Schlüssel in der Sprache des Kunden
const kunde = (ok, key, status, more = {}) => {
  if (!ok) throw new Nein(S.fuelle(DE[key], more), status, { key, ...more });
};
const json = (x, status = 200, headers = {}) =>
  Response.json(x, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  });
const bildAntwort = l =>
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
const bildAus = (x, max) => {
  const m = String(x || '').match(/^data:(image\/(?:png|webp|jpeg));base64,([A-Za-z0-9+/]+=*)$/);
  must(m && m[2].length < max, 'Das Bild ist zu groß oder kein PNG, JPG oder WebP.');
  return { typ: m[1], b64: m[2] };
};
const str = (x, n) =>
  String(x ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, n);
const isDay = d =>
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  !Number.isNaN(Date.parse(d)) &&
  new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const isMail = x => /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]{2,}$/.test(x) && x.length <= 120;
const isMin = (x, step) => Number.isInteger(x) && x >= 0 && x <= 1440 && x % step === 0;
const str2 = (x, n) => {
  const s = String(x ?? '');
  must(s.length <= n, 'Dieser Text ist zu lang.');
  return s;
};

export class Salon extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    // Neue Spalten oder Tabellen nur ergänzen, nie löschen: So bleiben bei einem Update alle Daten erhalten.
    this.sql
      .exec(`CREATE TABLE IF NOT EXISTS termine (id TEXT PRIMARY KEY, token TEXT UNIQUE, d TEXT NOT NULL, s INTEGER NOT NULL, st TEXT NOT NULL, until INTEGER, data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS termine_tag ON termine (d);
      CREATE TABLE IF NOT EXISTS werte (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sitzungen (hash TEXT PRIMARY KEY, bis INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS bremse (k TEXT PRIMARY KEY, n INTEGER NOT NULL, bis INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS ausgang (id TEXT PRIMARY KEY, art TEXT NOT NULL, termin TEXT, data TEXT NOT NULL, ab INTEGER NOT NULL, versuche INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS gutscheine (code TEXT PRIMARY KEY, betrag INTEGER NOT NULL, erstellt INTEGER NOT NULL, benutzt INTEGER);
      CREATE TABLE IF NOT EXISTS zahlungen (sid TEXT PRIMARY KEY, zeit INTEGER NOT NULL, betrag INTEGER NOT NULL, art TEXT NOT NULL, termin TEXT);
      CREATE TABLE IF NOT EXISTS wieder (id TEXT PRIMARY KEY, email TEXT NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS gewohnt (id TEXT PRIMARY KEY, bis TEXT NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS stamm (id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS beiseite (satz TEXT NOT NULL, art TEXT NOT NULL, id TEXT NOT NULL, d TEXT NOT NULL, st TEXT NOT NULL, pay TEXT, data TEXT NOT NULL, PRIMARY KEY (satz, art, id));`);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.laeufe = new Set(); // E-Mails, die gerade an Resend gehen
    this.halt = this.aufschliessen();
  }

  /* ---------- Schlüssel für Kundendaten ---------- */
  // Läuft bei jedem Start vor allem anderen. Gibt null zurück, wenn der Schlüssel passt, sonst den Grund, warum die App anhält:
  // neu (noch nie einer angelegt), fehlt, ungueltig (kein vollständiger Schlüssel), falsch oder umstellung. Dann wird nichts gelesen, gespeichert, gelöscht oder verschickt.
  aufschliessen() {
    const k = this.env.KUNDEN_SCHLUESSEL,
      probe = this.get('schluesselProbe');
    let grund = null;
    if (!k) grund = probe ? 'fehlt' : 'neu';
    else if (!gueltig(k)) grund = 'ungueltig';
    else {
      this.tresor = tresor(k);
      if (probe) {
        try {
          if (this.tresor.auf('probe', probe) !== 'passt') grund = 'falsch';
        } catch {
          grund = 'falsch';
        }
      } else
        try {
          this.ctx.storage.transactionSync(() => this.umstellen());
        } catch (e) {
          /* ohne Meldungstext, darin könnten Kundendaten stehen */ console.error(
            'Umstellung auf verschlüsselte Kundendaten abgebrochen, alles ist wie vorher. ' + (e?.name || ''),
          );
          grund = 'umstellung';
        }
    }
    if (grund && grund !== 'umstellung')
      console.error(
        `Die App ist angehalten. KUNDEN_SCHLUESSEL ${['neu', 'fehlt'].includes(grund) ? 'fehlt' : 'passt nicht zu den gespeicherten Kundendaten'}. Es ist nichts verändert.`,
      );
    return grund;
  }
  // Einmalig: bisher lesbare Kundendaten verschlüsseln. Jede Zeile wird danach zurückgelesen und verglichen. Stimmt eine nicht, bleibt alles beim Alten.
  umstellen() {
    const gleich = (a, b) => {
      const k = x =>
        JSON.stringify(x, (_, v) =>
          v && typeof v === 'object' && !Array.isArray(v)
            ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
            : v,
        );
      if (k(a) !== k(b)) throw new Error('Ein Eintrag war nach dem Verschlüsseln nicht gleich.');
    };
    for (const r of this.sql.exec('SELECT * FROM termine').toArray()) {
      const b = this.row(r);
      this.save(b);
      gleich(this.byId(b.id), b);
    }
    for (const r of this.sql.exec('SELECT * FROM wieder').toArray()) {
      const w = this.wiederZeile(r);
      this.merke(w);
      gleich(
        this.vorgemerkt().find(x => x.id === w.id),
        w,
      );
    }
    const c = this.get('cfg');
    if (c) {
      this.legeCfg(c);
      gleich(this.leseCfg(), c);
    }
    const abo = this.get('abo');
    if (abo) {
      this.setAbo(abo);
      gleich(this.aboSchluessel(), abo);
    }
    this.set('schluesselProbe', this.tresor.zu('probe', 'passt'));
  }
  // Solange die App angehalten ist: Der Betrieb kann sich anmelden, erfährt den Grund und kann sich selbst helfen. Kunden erfahren nur, wie sie ihn erreichen.
  async angehalten(req, p, post) {
    if (p === '/api/login' && post) return await this.login(await this.rumpf(req, 20000), req);
    if (p === '/api/start' && post) return await this.start(await this.rumpf(req, 20000), req);
    if (!p.startsWith('/api/admin')) {
      const s = this.get('cfg')?.salon || {};
      return json({ error: 'schluessel', name: s.name || '', phone: s.phone || '' }, 503);
    }
    if (!(await this.session(req))) return json({ error: 'login', fresh: !this.get('passwort') }, 401);
    if (p === '/api/admin/schluessel' && post) return await this.weiter(await this.rumpf(req, 20000));
    return json({ error: 'schluessel', grund: this.halt, text: HALT[this.halt], worker: this.env.NAME || '' }, 503);
  }
  // Der alte Schlüssel ist verloren, bei Cloudflare liegt ein neuer. Was der alte verschlüsselt hat, wird beiseitegelegt oder gelöscht, danach geht es weiter.
  // Wer das auslöst, tippt ein Wort und den neuen Schlüssel. Damit ist sicher, dass er ihn hat.
  async weiter(x) {
    must(this.limit('schluessel', 30, 15 * MIN), 'Zu viele Versuche. Bitte warte eine Viertelstunde.', 429);
    const weg = x.alt === 'loeschen',
      passt = await K.same(str(x.schluessel, 80), this.env.KUNDEN_SCHLUESSEL || '');
    must(
      this.halt === 'falsch',
      'Das geht nur, wenn bei Cloudflare ein vollständiger neuer Schlüssel eingetragen ist.',
      409,
    );
    must(['beiseite', 'loeschen'].includes(x.alt), 'Bitte wähl, was mit den alten Daten passieren soll.');
    must(str(x.wort, 20).toUpperCase() === (weg ? 'LÖSCHEN' : 'WEITER'), 'Bitte tipp das Wort genau so ein.', 400, {
      field: 'wort',
    });
    must(passt, 'Das ist nicht der Schlüssel, der bei Cloudflare eingetragen ist.', 400, { field: 'schluessel' });
    this.ctx.storage.transactionSync(() => {
      const satz = 'a' + K.random(6),
        jetzt = Date.now(),
        heute = this.now().d,
        probe = this.get('schluesselProbe'),
        belegt = [];
      let termine = 0;
      const lege = (art, id, d, st, pay, data) => {
        if (!weg)
          this.sql.exec(
            'INSERT INTO beiseite (satz, art, id, d, st, pay, data) VALUES (?, ?, ?, ?, ?, ?, ?)',
            satz,
            art,
            id,
            d,
            st,
            pay ?? null,
            data,
          );
      };
      for (const r of this.sql.exec("SELECT * FROM termine WHERE st <> 'hold'").toArray()) {
        const { pay, dur, plan } = JSON.parse(r.data);
        lege('termin', r.id, r.d, r.st, pay, JSON.stringify(r));
        termine++;
        if (['ok', 'req', 'vor'].includes(r.st) && T.toMs(r.d, r.s) + (dur || 60) * MIN > jetzt)
          belegt.push({
            id: 'b' + K.random(9),
            d: r.d,
            s: r.s,
            dur: dur || 60,
            plan,
            name: 'Alter Termin, Name nicht lesbar',
            svc: null,
            sname: 'Privat',
            phone: '',
            src: 'priv',
            st: 'ok',
            created: jetzt,
            msg: {},
            statt: r.id,
          });
      }
      for (const r of this.sql.exec('SELECT * FROM wieder').toArray())
        lege('wieder', r.id, heute, '', null, JSON.stringify(r));
      for (const r of this.sql.exec('SELECT * FROM gewohnt').toArray())
        lege('gewohnt', r.id, heute, '', null, JSON.stringify(r));
      for (const r of this.sql.exec('SELECT * FROM stamm').toArray())
        lege('stamm', r.id, heute, '', null, JSON.stringify(r));
      const c = this.get('cfg', {});
      for (const k of CFG_ZU)
        if (istZu(c[k])) {
          lege('cfg', k, heute, '', null, JSON.stringify(c[k]));
          delete c[k];
        }
      const ks = this.get('kennung');
      if (ks) {
        lege('kennung', 'kennung', heute, '', null, JSON.stringify(ks));
        this.del('kennung');
      }
      this.set('cfg', c);
      this.del('abo'); // der Abo-Link war mit dem alten Schlüssel verschlüsselt und wird neu erzeugt
      this.sql.exec('DELETE FROM termine');
      this.sql.exec('DELETE FROM wieder');
      this.sql.exec('DELETE FROM gewohnt');
      this.sql.exec('DELETE FROM stamm');
      this.sql.exec("DELETE FROM ausgang WHERE art <> 'refund'");
      // Die Kunden kommen trotzdem. Deshalb bleiben ihre Zeiten belegt, auch wenn niemand mehr lesen kann, wer es ist.
      for (const b of belegt) this.save(b);
      if (!weg) this.set('beiseite', [...this.get('beiseite', []), { satz, am: jetzt, probe, termine }]);
      this.set('schluesselProbe', this.tresor.zu('probe', 'passt'));
    });
    this.halt = null;
    this.back = null;
    this.begin();
    await this.changed();
    return json({ ok: true });
  }
  // Der alte Schlüssel ist wieder da: beiseitegelegte Daten lesen und mit dem heutigen Schlüssel neu verschlüsseln. Den alten braucht danach niemand mehr.
  zurueckholen(schluessel) {
    const l = this.get('beiseite', []);
    let alt = null,
      satz = null;
    if (gueltig(schluessel)) {
      alt = tresor(schluessel);
      satz = l.find(x => {
        try {
          return alt.auf('probe', x.probe) === 'passt';
        } catch {
          return false;
        }
      });
    }
    must(satz, 'Dieser Schlüssel passt nicht zu den alten Daten. Bitte prüf, ob er vollständig ist.', 400, {
      field: 'schluessel',
    });
    return this.ctx.storage.transactionSync(() => {
      const teile = art =>
          this.sql
            .exec('SELECT id, data FROM beiseite WHERE satz = ? AND art = ?', satz.satz, art)
            .toArray()
            .map(r => [r.id, JSON.parse(r.data)]),
        neu = teile('termin').map(([, r]) => this.row(r, alt)),
        ids = new Set(neu.map(b => b.id));
      for (const b of this.rows("st = 'ok'")) if (b.src === 'priv' && ids.has(b.statt)) this.drop(b.id); // die Platzhalter
      for (const b of neu) this.save(b);
      for (const [, r] of teile('wieder')) this.merke(this.wiederZeile(r, alt));
      for (const [, r] of teile('gewohnt')) {
        const g = this.gewohntZeile(r, alt),
          da = this.gewohntVon(g.wer, g.svc);
        this.legeGewohnt(da ? { ...da, bis: da.bis > g.bis ? da.bis : g.bis, zeiten: [...da.zeiten, ...g.zeiten] } : g);
      }
      for (const [, r] of teile('stamm')) {
        const k = this.stammZeile(r, alt),
          da = this.stammVon(k);
        this.legeStamm(
          da
            ? {
                ...da,
                war: da.war || k.war,
                zeiten: [...da.zeiten, ...k.zeiten.map(z => (da.v === 2 ? z : z.slice(0, 2)))],
                ...(da.v === 2 ? { je: { ...k.je, ...da.je } } : {}),
              }
            : k,
        );
      }
      for (const [, v] of teile('kennung')) this.set('kennung', this.tresor.zu('kennung', alt.auf('kennung', v)));
      this.fristen = false;
      const c = this.cfg(),
        cfg = Object.fromEntries(teile('cfg').map(([k, v]) => [k, alt.auf('cfg:' + k, v)])),
        da = new Set(c.sperrliste.map(x => x.phone));
      this.setCfg({
        ...c,
        sperrliste: [...c.sperrliste, ...(cfg.sperrliste || []).filter(x => !da.has(x.phone))],
        concierge: cfg.concierge && !c.concierge.phone ? cfg.concierge : c.concierge,
      });
      this.beiseiteWeg(satz.satz);
      // Inzwischen kann jemand dieselbe Zeit bekommen haben. Beide Termine bleiben stehen, der Betrieb entscheidet.
      const now = this.now(),
        rows = this.active(now),
        doppelt = neu
          .filter(
            b =>
              T.active(b) && b.d >= now.d && T.busy(rows, b.d, b.id).some(([a, e]) => a < b.s + T.span(b) && e > b.s),
          )
          .map(b => ({ d: b.d, s: b.s, name: b.name }));
      return { anzahl: neu.length, doppelt };
    });
  }
  beiseiteWeg(satz) {
    this.sql.exec('DELETE FROM beiseite WHERE satz = ?', satz);
    this.set(
      'beiseite',
      this.get('beiseite', []).filter(x => x.satz !== satz),
    );
  }

  /* ---------- Sicherung ---------- */
  // Alles, was eine frische Installation zum Weiterarbeiten braucht, in einer Datei. Verschlüsselt mit KUNDEN_SCHLUESSEL, nur die ohnehin öffentlichen Bilder liegen lesbar daneben.
  // Nicht dabei: das Passwort, Anmeldungen und die Schlüssel von Resend, Stripe, Meta und Turnstile. Neue Tabellen gehören hierher, in einspielen() und in src/sicherung.js.
  sicherung() {
    const alle = t => this.sql.exec(`SELECT * FROM ${t}`).toArray(),
      werte = like =>
        Object.fromEntries(
          this.sql
            .exec('SELECT k, v FROM werte WHERE k LIKE ?', like)
            .toArray()
            .map(r => [r.k, JSON.parse(r.v)]),
        ),
      am = Date.now();
    const z = this.tresor.zu('sicherung', {
      am,
      cfg: this.leseCfg() || {},
      abo: this.aboSchluessel(),
      kennung: this.kennungsSchluessel(),
      sprachen: werte('sprache:%'),
      termine: this.rows("st <> 'hold'"),
      wieder: this.vorgemerkt(),
      gewohnt: this.gewohnte(),
      stamm: this.stammleute(),
      ausgang: alle('ausgang'),
      gutscheine: alle('gutscheine'),
      zahlungen: alle('zahlungen'),
      beiseite: alle('beiseite'),
      saetze: this.get('beiseite', []),
    });
    this.set('gesichert', am);
    this.push();
    return json(
      {
        art: KENNZEICHEN,
        format: FORMAT,
        version: VERSION,
        am,
        bilder: { ...werte('logo'), ...werte('titel'), ...werte('portrait'), ...werte('bild:%') },
        z,
      },
      200,
      { 'Content-Disposition': `attachment; filename="termin-sicherung-${this.now().d}.json"` },
    );
  }
  // Einspielen geht nur, solange es hier noch keine Kundendaten gibt. So kann eine Sicherung nie etwas überschreiben.
  leer() {
    return (
      ["termine WHERE st <> 'hold'", 'wieder', 'gewohnt', 'stamm', 'gutscheine', 'zahlungen', 'beiseite'].every(
        t => !this.sql.exec(`SELECT 1 FROM ${t} LIMIT 1`).toArray().length,
      ) && !this.cfg().sperrliste.length
    );
  }
  async einspielen({ datei: f, schluessel }) {
    must(
      this.leer(),
      'Hier gibt es schon Kundendaten. Eine Sicherung lässt sich nur in eine frische Installation einspielen, damit nichts überschrieben wird.',
      409,
    );
    must(this.limit('schluessel', 30, 15 * MIN), 'Zu viele Versuche. Bitte warte eine Viertelstunde.', 429);
    must(f?.art === KENNZEICHEN && istZu(f.z), 'Das ist keine Sicherung dieser App.', 400, { field: 'datei' });
    must(
      f.format === FORMAT,
      'Diese Sicherung stammt aus einer neueren Version. Spiel zuerst die neueste Version der App ein.',
      400,
      { field: 'datei' },
    );
    const k = str(schluessel, 80);
    must(!k || gueltig(k), 'Der Schlüssel ist nicht vollständig. Er hat genau 43 Zeichen.', 400, {
      field: 'schluessel',
    });
    let x;
    try {
      x = (k ? tresor(k) : this.tresor).auf('sicherung', f.z);
    } catch {
      throw new Nein(
        k
          ? 'Dieser Schlüssel passt nicht zur Sicherung, oder die Datei ist beschädigt.'
          : 'Die Sicherung ist mit einem anderen Schlüssel verschlüsselt. Trag den Schlüssel der alten Installation ein.',
        400,
        { field: 'schluessel' },
      );
    }
    const lege = (t, l) => {
      for (const r of l) {
        const s = Object.keys(r);
        this.sql.exec(`INSERT INTO ${t} (${s.join()}) VALUES (${s.map(() => '?')})`, ...Object.values(r));
      }
    };
    this.ctx.storage.transactionSync(() => {
      // Die Frist einer Anfrage beginnt neu, sonst liefen alle auf einmal ab
      for (const b of x.termine) this.save(b.st === 'req' ? { ...b, until: null } : b);
      for (const w of x.wieder) this.merke(w);
      for (const g of x.gewohnt) this.legeGewohnt(g);
      for (const s of x.stamm) this.legeStamm(s);
      lege('gutscheine', x.gutscheine);
      lege('zahlungen', x.zahlungen);
      lege('beiseite', x.beiseite);
      this.set('beiseite', x.saetze);
      lege(
        'ausgang',
        x.ausgang.filter(r => r.art === 'refund'),
      );
      for (const [k, v] of Object.entries(x.sprachen)) if (k.startsWith('sprache:')) this.set(k, v);
      for (const [k, v] of Object.entries(f.bilder || {}))
        if (/^(logo|titel|portrait|bild:[a-z][a-z0-9_-]{0,30})$/.test(k))
          this.set(
            k,
            !k.startsWith('bild:') ? this.bildOk(v) : { gross: this.bildOk(v?.gross), klein: this.bildOk(v?.klein) },
          );
      if (x.abo) this.setAbo(x.abo);
      this.set('kennung', this.tresor.zu('kennung', x.kennung));
      this.set('sv', this.get('sv', 0) + 1);
      // Online-Buchung bleibt aus: Was nach der Sicherung gebucht wurde, fehlt hier, und seine Zeit sähe frei aus. Die Adresse der App trägt sich beim nächsten Öffnen neu ein.
      this.setCfg({ ...x.cfg, web: false, base: '' });
      this.del('tag');
      // Was damals noch nicht verschickt war, geht nicht von selbst raus. Vielleicht kam es noch an. Der Betrieb entscheidet.
      for (const r of x.ausgang) {
        const { kind } = JSON.parse(r.data);
        if (r.art !== 'refund' && r.art !== 'wieder' && kind !== 'bestaetigen')
          this.failed(
            r.termin,
            kind,
            'War beim Sichern noch nicht verschickt. Bitte prüf, ob der Kunde Bescheid weiß.',
          );
      }
    });
    this.back = null;
    this.fristen = false;
    this.begin();
    await this.changed();
    await this.ctx.storage.setAlarm(Date.now() + 500); // die tägliche Pflege nachholen, damit abgelaufene Daten gleich wieder verschwinden
    return {
      ok: true,
      am: x.am,
      termine: x.termine.filter(b => b.src !== 'priv' && T.active(b) && T.toMs(b.d, b.s) > Date.now()).length,
    };
  }
  bildOk(b) {
    const { typ, b64 } = bildAus(`data:${b?.typ};base64,${b?.b64}`, 400000);
    return { typ, b64 };
  }

  /* ---------- Speicher ---------- */
  get(k, def = null) {
    const r = this.sql.exec('SELECT v FROM werte WHERE k = ?', k).toArray()[0];
    return r ? JSON.parse(r.v) : def;
  }
  set(k, v) {
    this.sql.exec(
      'INSERT INTO werte (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v',
      k,
      JSON.stringify(v),
    );
  }
  del(k) {
    this.sql.exec('DELETE FROM werte WHERE k = ?', k);
  }
  cfg() {
    let c = this.leseCfg();
    if (c && !c.v) {
      c = ausV1(c);
      this.legeCfg(c);
    }
    const r = { ...START, ...c };
    for (const k of ['salon', 'mail', 'dep', 'wa', 'bot', 'prof', 'look', 'sprachen', 'produkte', 'concierge'])
      r[k] = { ...START[k], ...c?.[k] };
    // Bis Version 2.7 gab es statt der Profile nur eine Tageszeit für alle Wochen
    const { part, ...prof } = r.prof;
    r.prof = prof;
    if (!c?.profile) r.std = { am: 'vormittag', pm: 'nachmittag' }[part] || 'offen';
    return r;
  }
  // Gesperrte Kunden und der Concierge stehen in den Einstellungen, sind aber Daten über Personen
  legeCfg(c) {
    const n = { ...c };
    for (const k of CFG_ZU) if (n[k] !== undefined) n[k] = this.tresor.zu('cfg:' + k, n[k]);
    this.set('cfg', n);
  }
  leseCfg() {
    const c = this.get('cfg');
    if (c) for (const k of CFG_ZU) if (istZu(c[k])) c[k] = this.tresor.auf('cfg:' + k, c[k]);
    return c;
  }
  setCfg(c) {
    this.legeCfg(c);
    T.configure(c);
  }
  // Der Abo-Link öffnet alle Termine samt Namen, der Schlüssel darin zählt deshalb wie Kundendaten
  aboSchluessel() {
    const v = this.get('abo');
    return istZu(v) ? this.tresor.auf('abo', v) : v;
  }
  setAbo(v) {
    this.set('abo', this.tresor.zu('abo', v));
  }
  // In der Datenbank lesbar sind nur Tag, Uhrzeit, Dauer, Stand, Frist und ob bezahlt wurde. Alles andere steckt verschlüsselt in z, auch neue Felder von selbst.
  row(r, t = this.tresor) {
    if (!r) return r;
    const { z, ...rest } = JSON.parse(r.data),
      { token = r.token, ...data } = z ? { ...t.auf('termine:' + r.id, z), ...rest } : rest;
    return { ...data, id: r.id, token, d: r.d, s: r.s, st: r.st, until: r.until };
  }
  rows(where = '1', ...a) {
    return this.sql
      .exec(`SELECT * FROM termine WHERE ${where} ORDER BY d, s`, ...a)
      .toArray()
      .map(r => this.row(r));
  }
  // In der Spalte token steht nur eine Kennung. Wer die Datenbank liest, kann damit keinen persönlichen Link öffnen.
  byToken(t) {
    return this.rows('token = ?', this.tresor.kennung('token', String(t)))[0];
  }
  byId(id) {
    return this.rows('id = ?', String(id))[0];
  }
  save(b) {
    const { id, token, d, s, st, until, ...data } = b;
    this.sql.exec(
      'INSERT INTO termine (id, token, d, s, st, until, data) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET token = excluded.token, d = excluded.d, s = excluded.s, st = excluded.st, until = excluded.until, data = excluded.data',
      id,
      token ? this.tresor.kennung('token', token) : null,
      d,
      s,
      st,
      until ?? null,
      JSON.stringify({
        ...Object.fromEntries(LESBAR.map(k => [k, data[k]])),
        z: this.tresor.zu('termine:' + id, { ...data, token: token ?? null }),
      }),
    );
    return b;
  }
  drop(id) {
    this.sql.exec('DELETE FROM termine WHERE id = ?', id);
  }
  active(now = this.now()) {
    return this.rows('d >= ?', now.d).filter(T.active);
  }
  now() {
    return T.wien(Date.now());
  }
  async secret(name) {
    const v = this.get('geheim:' + name);
    return v && K.unseal(this.env.APP_SECRET, v);
  }
  has(name) {
    return this.get('geheim:' + name) != null;
  }
  begin() {
    // Abgelaufene Reservierungen verschwinden sofort. Offene Zahlungen erst, wenn Stripe die Zahlungsseite geschlossen hat.
    const n = this.sql.exec(
      "DELETE FROM termine WHERE st IN ('hold', 'verify') AND until <= ?",
      Date.now(),
    ).rowsWritten;
    const c = this.cfg();
    T.configure(c);
    // Anfragen aus Versionen vor 2.25 haben noch keine Frist. Sie zählt ab jetzt, damit nach dem Update keine sofort abläuft.
    if (!this.fristen) {
      this.fristen = true;
      for (const b of this.rows("st = 'req' AND until IS NULL")) this.save({ ...b, until: this.anfrageBis(b, c) });
    }
    const aus = this.rows("st IN ('vor', 'req') AND until <= ?", Date.now());
    for (const b of aus) this.verfallen(b);
    if (n || aus.length) this.push(c);
    return c;
  }
  // Bremse gegen Massenzugriffe: höchstens max Versuche je Schlüssel und Zeitraum
  limit(k, max, ms) {
    const t = Date.now(),
      r = this.sql.exec('SELECT n, bis FROM bremse WHERE k = ?', k).toArray()[0],
      live = r && r.bis > t;
    const n = live ? r.n + 1 : 1;
    if (n > max) return false;
    this.sql.exec(
      'INSERT INTO bremse (k, n, bis) VALUES (?, ?, ?) ON CONFLICT (k) DO UPDATE SET n = excluded.n, bis = excluded.bis',
      k,
      n,
      live ? r.bis : t + ms,
    );
    return true;
  }
  async who(req) {
    // gekürzter, verschlüsselter Schlüssel statt der IP-Adresse selbst
    const ip = req.headers.get('CF-Connecting-IP') || 'lokal';
    return (
      await K.hmac(this.env.APP_SECRET, 'ip:' + (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip))
    ).slice(0, 16);
  }

  /* ---------- Sprachen ---------- */
  eigen(code) {
    return this.get('sprache:' + code);
  }
  // Alle Sprachen, mitgelieferte und eigene. Bei Deutsch zeigt die Flagge das Land des Betriebs.
  sprachen(c = this.cfg()) {
    const l = Object.values(PAKETE).map(p => ({ ...p.meta, dabei: true }));
    for (const r of this.sql.exec("SELECT v FROM werte WHERE k LIKE 'sprache:%'").toArray()) {
      const p = JSON.parse(r.v),
        i = l.findIndex(x => x.code === p.meta.code);
      if (i < 0) l.push({ ...p.meta, dabei: false });
      else l[i] = { ...l[i], ...p.meta, geaendert: Object.keys(p.texte).length > 0 };
    }
    return l.map(x =>
      /^de(-sie)?$/.test(x.code) && !this.eigen(x.code)?.meta.flagge ? { ...x, flagge: c.land.toLowerCase() } : x,
    );
  }
  // Texte einer Sprache: eigene Änderungen vor dem mitgelieferten Paket, dann die KI. Was fehlt, bleibt in der Standardsprache
  texte(code, c = this.cfg(), luecken) {
    const da = x => PAKETE[x] || this.eigen(x),
      namen = B.inhalte(c),
      eins = x => {
        const t = this.vonHand(x, c);
        if (c.uebersetzen) for (const [k, v] of Object.entries(this.kiTexte(x, c))) t[k] ??= v;
        return t;
      };
    if (!da(code)) code = c.sprachen.std;
    const t = eins(code);
    if (/^de/.test(code)) for (const k in namen) t[k] ??= namen[k];
    if (luecken) return t;
    return { ...DE, ...namen, ...(da(c.sprachen.std) ? eins(c.sprachen.std) : {}), ...t };
  }
  // Nur was Menschen übersetzt haben: das mitgelieferte Paket und eigene Änderungen
  vonHand(code, c) {
    const namen = B.inhalte(c),
      e = this.eigen(code)?.texte || {},
      t = { ...PAKETE[code]?.texte, ...e };
    // Übersetzte Namen aus den Vorlagen gelten nur, solange der Betrieb den Namen nicht geändert hat
    for (const k in t)
      if (k.startsWith('inhalt.') && (!(k in namen) || (!(k in e) && namen[k] !== B.ORIGINAL[k]))) delete t[k];
    return t;
  }

  /* ---------- Übersetzung mit KI ----------
     Läuft nach dem Speichern im Hintergrund. Speichern, Anzeigen und Buchen warten nie darauf. Klappt sie nicht, sehen Kunden das Original.
     Unter „ki:<Sprache>“ steht zu jedem Text das Original, aus dem er entstanden ist. Ändert es sich, gilt die Übersetzung von selbst nicht mehr. */
  ki(code) {
    return this.get('ki:' + code, {});
  }
  kiQuelle(code, c) {
    return { ...(PAKETE[code] ? {} : { 'wahl.ki': DE['wahl.ki'] }), ...B.inhalte(c) };
  } // in einer eigenen Sprache fehlt sonst vielleicht der Hinweis auf die KI
  kiTexte(code, c) {
    const ki = this.ki(code),
      q = this.kiQuelle(code, c);
    return Object.fromEntries(
      Object.entries(ki)
        .filter(([k, x]) => x.text && x.von === q[k])
        .map(([k, x]) => [k, x.text]),
    );
  }
  // Der Betrieb schreibt in seiner Standardsprache. Ist die nicht Deutsch, tippt er vielleicht trotzdem Deutsch, dann entscheidet die KI je Text.
  kiZiele(c) {
    return c.uebersetzen && c.sprachen.an.length > 1
      ? c.sprachen.an.filter(x => !(/^de/.test(c.sprachen.std) && /^de/.test(x)))
      : [];
  }
  kiOffen(c) {
    const sv = this.get('sv', 0);
    if (this.kiMerk?.sv === sv) return this.kiMerk.l;
    const l = this.kiZiele(c)
      .map(code => {
        const q = this.kiQuelle(code, c),
          t = this.vonHand(code, c),
          ki = this.ki(code);
        return {
          code,
          keys: Object.keys(q).filter(
            k =>
              t[k] == null &&
              !(/^de/.test(code) && q[k] === B.ORIGINAL[k]) &&
              !(ki[k]?.von === q[k] && (ki[k].text || ki[k].nein >= KI_VERSUCHE)),
          ),
        };
      })
      .filter(x => x.keys.length);
    this.kiMerk = { sv, l };
    return l;
  }
  // Sieht ein Kunde in dieser Sprache etwas, das die KI übersetzt hat?
  kiSichtbar(code, c) {
    if (!c.uebersetzen) return false;
    const n = B.inhalte(c),
      t = this.vonHand(code, c);
    return Object.entries(this.kiTexte(code, c)).some(([k, v]) => k in n && t[k] == null && v !== n[k]);
  }
  uebersetze() {
    if (this.halt) return; // angehalten: nichts verschicken
    return (this.kiLauf ||= this.kiRunde().finally(() => {
      this.kiLauf = null;
    }));
  }
  async kiRunde() {
    for (let i = 0; i < 80; i++) {
      const c = this.cfg(),
        l = this.kiOffen(c),
        stand = this.get('kiStand');
      if (!l.length) {
        if (stand) {
          this.del('kiStand');
          this.push(c);
        }
        break;
      }
      if (stand?.ab > Date.now()) break;
      const fehler = (await Promise.allSettled(l.slice(0, KI_ZUGLEICH).map(o => this.kiSprache(o, c))))
        .filter(r => r.status === 'rejected')
        .map(r => r.reason);
      if (!fehler.length) {
        if (stand) {
          this.del('kiStand');
          this.push();
        }
        continue;
      }
      const n = (stand?.n || 0) + 1,
        voll = fehler.some(e => e.code === 'kontingent');
      if (!fehler.every(e => e instanceof D.DienstFehler)) console.error('Übersetzung: ' + fehler[0]?.name);
      this.set('kiStand', {
        n,
        grund: voll ? 'kontingent' : 'dienst',
        ab: voll ? D.neuerTag() + Math.random() * 20 * MIN : Date.now() + MIN * 5 ** Math.min(n, 4),
      });
      this.push();
      break;
    }
    await this.wake();
  }
  async kiSprache({ code, keys }, c) {
    if (!this.limit('ki', KI_AM_TAG, DAY))
      throw new D.DienstFehler('Für heute sind es genug Übersetzungen.', 429, 'kontingent');
    const q = this.kiQuelle(code, c),
      texte = Object.fromEntries(keys.slice(0, KI_PAKET).map(k => [k, q[k]])),
      gut = await D.uebersetze(
        this.env,
        this.sprachen(c).find(x => x.code === code),
        texte,
        c.salon.taetigkeit,
      );
    // Inzwischen kann der Betrieb weitergearbeitet haben. Behalten wird, was noch zum Original passt.
    const jetzt = this.kiQuelle(code, this.cfg()),
      ki = Object.fromEntries(Object.entries(this.ki(code)).filter(([k, x]) => x.von === jetzt[k]));
    for (const [k, von] of Object.entries(texte))
      if (jetzt[k] === von) ki[k] = gut[k] ? { von, text: gut[k] } : { von, nein: (ki[k]?.nein || 0) + 1 };
    this.set('ki:' + code, ki);
    this.set('sv', this.get('sv', 0) + 1);
    this.push();
  }
  // Für die Verwaltung: ein Angebot in allen Sprachen, und woher der Text stammt. eigen: vom Betrieb, ki: automatisch, fest: mitgeliefert, null: Kunden sehen das Original
  uebersetzungen(id) {
    const c = this.cfg(),
      s = c.services.find(x => x.id === id);
    must(s, 'Dieses Angebot gibt es nicht.', 404);
    const an = c.sprachen.an.filter(x => x !== c.sprachen.std && !(/^de/.test(c.sprachen.std) && /^de/.test(x)));
    return {
      sprachen: an.map(code => {
        const e = this.eigen(code)?.texte || {},
          t = this.vonHand(code, c),
          ki = c.uebersetzen ? this.kiTexte(code, c) : {},
          { name, flagge } = this.sprachen(c).find(x => x.code === code);
        return {
          code,
          name,
          flagge,
          texte: ['inhalt.leistung.' + id, ...(s.info ? [`inhalt.leistung.${id}.info`] : [])].map(key => ({
            key,
            text: t[key] ?? ki[key] ?? '',
            art: key in e ? 'eigen' : t[key] != null ? 'fest' : ki[key] ? 'ki' : null,
          })),
        };
      }),
    };
  }
  waehle(wunsch, req, c) {
    // Wunsch des Kunden, sonst Sprache des Browsers, sonst Standard
    const an = c.sprachen.an,
      kurz = x => x.split('-')[0];
    if (an.includes(wunsch)) return wunsch;
    if (wunsch === 'auto')
      for (const x of (req.headers.get('Accept-Language') || '')
        .toLowerCase()
        .split(',')
        .map(x => x.split(';')[0].trim())) {
        if (x && [kurz(x), verwandt(kurz(x))].includes(kurz(c.sprachen.std)) && !an.includes(kurz(x)))
          return c.sprachen.std;
        const hit = an.find(a => a === x) || an.find(a => kurz(a) === kurz(x)) || an.find(a => a === verwandt(kurz(x)));
        if (x && hit) return hit;
      }
    return c.sprachen.std;
  }
  paket(code, c = this.cfg()) {
    const meta = this.sprachen(c).find(x => x.code === code);
    must(meta, 'Diese Sprache gibt es nicht.', 404);
    const v = vorlage(c),
      t = this.texte(code, c, true);
    return {
      meta,
      texte: t,
      md: S.schreibe(meta, t, plan(c), true),
      fehlt: Object.keys(v).filter(k => !t[k]),
      eigen: Object.keys(this.eigen(code)?.texte || {}),
      ki: c.uebersetzen ? Object.keys(this.kiTexte(code, c)).filter(k => this.vonHand(code, c)[k] == null) : [],
    };
  }
  preis(n, c, l) {
    return new Intl.NumberFormat(T.LOC(l), {
      style: 'currency',
      currencyDisplay: 'narrowSymbol',
      currency: c.land === 'CH' ? 'CHF' : 'EUR',
      minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    }).format(n);
  }

  /* ---------- Verteiler ---------- */
  async rumpf(req, max) {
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
  async fetch(req) {
    try {
      const url = new URL(req.url),
        p = url.pathname,
        post = req.method === 'POST';
      if (p === '/api/schluessel') return json({ kundendaten: this.halt || 'ok' }); // fragt nur src/worker.js für /api/version
      if (p === '/api/stripe' && post && !this.halt) return await this.stripeHook(req);
      if (p === '/api/resend' && post && !this.halt) return await this.resendHook(req);
      if (p.startsWith('/kalender/') && !this.halt) return await this.abo(p);
      // Abmelden geht auch direkt aus dem Mailprogramm (List-Unsubscribe), deshalb ohne Prüfung der Herkunft. Der Schlüssel im Link reicht.
      const ab = p.match(/^\/api\/aus\/([0-9a-f]{32})$/);
      if (ab && post && !this.halt) {
        must(this.limit('aus:' + (await this.who(req)), 60, HOUR), DE['fehler.versuche'], 429, {
          key: 'fehler.versuche',
        });
        await this.abmelden(ab[1]);
        return json({ ok: true });
      }
      if (post || req.headers.get('Upgrade'))
        must(req.headers.get('Origin') === url.origin, 'Diese Anfrage kommt nicht von der Seite selbst.', 403);
      if (this.halt) return await this.angehalten(req, p, post);
      const c = this.begin();
      if (p === '/api/live') return await this.live(req);
      if (p === '/api/state' && !post) return json(this.pub(c));
      if (p === '/api/impressum' && !post) return json({ ...this.pub(c), salon: c.salon });
      const body = post
        ? await this.rumpf(
            req,
            p === '/api/admin/op' ? 700000 : p === '/api/admin/sicherung' && (await this.session(req)) ? 30e6 : 20000,
          )
        : {};
      if (p.startsWith('/api/sprache/') && !post) {
        const code = this.waehle(p.slice(13), req, c);
        return json({ code, texte: this.texte(code, c), ki: this.kiSichtbar(code, c) });
      }
      if (p === '/api/logo') {
        const l = this.get('logo');
        if (!l) return new Response(null, { status: 404 });
        return bildAntwort(l);
      }
      const eigen = p.match(/^\/api\/foto\/(titel|portrait)$/)?.[1];
      if (eigen) {
        const l = this.get(eigen);
        return l ? bildAntwort(l) : new Response(null, { status: 404 });
      }
      const foto = p.match(/^\/api\/bild\/([a-z][a-z0-9_-]{0,30})$/);
      if (foto) {
        // Bild zu einem Angebot, mit ?k=1 die kleine Fassung für die Auswahl
        const l = this.get('bild:' + foto[1]);
        if (!l) return new Response(null, { status: 404 });
        return bildAntwort(url.searchParams.has('k') ? l.klein : l.gross);
      }
      if (p === '/api/hold' && post) return json(await this.hold(body, req));
      if (p === '/api/unhold' && post) {
        this.unhold(body.hid);
        return json({ ok: true });
      }
      if (p === '/api/book' && post) return json(await this.book(body, req));
      if (p === '/api/probe' && !post)
        return (await this.session(req)) ? json({ ok: true }) : json({ error: 'login' }, 401);
      if (p === '/api/last' && post) return this.last(body, req);
      if (p === '/api/mein' && !post) return json({ termine: this.meine(req) });
      const t = p.match(
        /^\/api\/t\/([\w-]{20,40})(?:\/(confirm|cancel|move|zusagen|waehlen|vergessen|wunsch|termin\.ics))?$/,
      );
      if (t) return await this.mine(t[1], t[2], body, post);
      if (p === '/api/start' && post) return await this.start(body, req);
      if (p === '/api/login' && post) return await this.login(body, req);
      if (p.startsWith('/api/admin')) {
        const s = await this.session(req);
        if (!s) return json({ error: 'login', fresh: !this.get('passwort') }, 401);
        if (p === '/api/admin' && !post) return json(await this.verwaltung(url.origin));
        if (p.startsWith('/api/admin/sprache/') && !post) return json(this.paket(p.slice(19)));
        if (p.startsWith('/api/admin/angebot/') && !post) return json(this.uebersetzungen(p.slice(19)));
        if (p === '/api/admin/op' && post) return await this.op(body, s);
        if (p === '/api/admin/sicherung') return post ? json(await this.einspielen(body)) : this.sicherung();
      }
      return json({ error: 'Nicht gefunden.' }, 404);
    } catch (e) {
      if (e instanceof Nein) return json({ error: e.message, ...e.more }, e.status);
      if (e instanceof D.DienstFehler) return json({ error: e.message }, 502);
      console.error(e?.stack || e);
      return json({ error: DE['fehler.allgemein'], key: 'fehler.allgemein' }, 500);
    }
  }

  /* ---------- Was Kunden sehen dürfen ---------- */
  pub(c = this.cfg()) {
    const now = this.now(),
      rows = this.active(now),
      full = [];
    // Je Tag nur, welche Hälfte online zu ist, ohne Namen und Zahlen. Tage ohne Einschränkung fehlen.
    const halb = {},
      offen = [],
      weit = T.SERVICES.map(s => T.spanne(s, now)[1])
        .sort()
        .at(-1),
      nah = T.add(now.d, T.HORIZON); // so weit voraus, wie eine Leistung buchbar ist
    for (let d = now.d; d <= weit || d <= nah; d = T.add(d, 1)) {
      const h = T.haelften(c, rows, d);
      if (h[0] || h[1]) halb[d] = h;
      if (d <= nah && T.hours(d)) offen.push(h);
    }
    const immer = (zu, auf) => offen.length && offen.every(h => h[zu] === 2) && offen.some(h => h[auf] !== 2);
    if (c.prof.max)
      for (const w of new Set(rows.filter(b => b.src === 'web').map(b => T.weekOf(b.d))))
        if (T.onlineCount(rows, w) >= c.prof.max) full.push(w);
    return {
      t: 'state',
      ts: Date.now(),
      web: c.web,
      neu: c.setup < 9,
      open: c.open,
      cancel: c.cancel,
      frei: c.frei,
      land: c.land,
      plaetze: c.plaetze,
      part: immer(1, 0) ? 'am' : immer(0, 1) ? 'pm' : 'all',
      halb,
      full,
      away: c.away.filter(a => a.to >= now.d).map(({ from, to }) => ({ from, to })), // ohne Notiz
      services: T.SERVICES.filter(s => T.angeboten(s, now)).map(({ words, ...s }) => {
        if (c.adrSpaet && s.ort === 'hier') delete s.wo;
        return s;
      }),
      adrSpaet: c.adrSpaet,
      concierge: c.concierge.an && c.concierge.adr,
      felder: c.felder,
      produkte: c.produkte.an ? c.produkte.liste : [],
      look: c.look,
      busy: rows.flatMap(b => Array(b.voll ? c.plaetze : 1).fill([b.d, b.s, T.span(b)])),
      sprachen: this.sprachen(c)
        .filter(x => c.sprachen.an.includes(x.code))
        .map(({ code, name, flagge }) => ({ code, name, flagge })),
      sprache: c.sprachen.std,
      sv: this.get('sv', 0),
      dep: this.depOn(c) ? c.dep.amount : 0,
      mail: this.mailOn(c),
      melden: this.mailOn(c) && this.has('resendHook'),
      wa: this.waOn(c),
      bot: this.has('bot') ? c.bot.site : '',
      salon: { ...c.salon, ...(c.adrSpaet ? { street: '', owner: '' } : {}) },
    };
  }
  // Zeigt der Betrieb seine Adresse erst, wenn der Termin steht, fehlt sie bis dahin überall: Seite, Kalenderdatei und E-Mail. Danach steht sie am Termin.
  sicht(b, c) {
    if (!c.adrSpaet || (b.ort || 'hier') !== 'hier')
      return { b, salon: c.adrSpaet ? { ...c.salon, street: '' } : c.salon };
    if (!['ok', 'done', 'vor'].includes(b.st)) {
      const { adr, ...r } = b;
      return { b: r, salon: { ...c.salon, street: '' } };
    }
    return {
      b: {
        ...b,
        adr:
          b.adr ||
          (c.salon.street ? [c.salon.name, c.salon.street, c.salon.city].filter(Boolean).join(', ') : undefined),
      },
      salon: { ...c.salon, street: '' },
    };
  }
  gesperrt(phone, c) {
    return !!phone && c.sperrliste.some(x => x.phone === T.phoneKey(phone));
  }
  // aus: vom Betrieb abgeschaltet, Schlüssel und Absender bleiben gespeichert
  // Kann dieser Kunde gerade automatisch E-Mail bekommen? mailTot: Resend hat gemeldet, dass an der Adresse nichts ankommt.
  mailAn(b, c) {
    return !!(b.email && !b.mailTot && this.mailOn(c));
  }
  mailOn(c) {
    return !!(c.mail.ok && !c.mail.aus && this.has('resend'));
  }
  // Nur an, solange Meta genau die heutigen Texte freigegeben hat
  waOn(c) {
    if (!c.wa.on || !this.has('wa')) return false;
    const ok = this.get('waOk', []);
    return Array.isArray(ok) && this.vorlagen(c).every(v => WA_EXTRA.includes(v.kind) || ok.includes(v.name));
  }
  waFrei(c) {
    const ok = this.get('waOk', []);
    return this.waOn(c) ? WA_KINDS.filter(k => this.vorlagen(c).every(v => v.kind !== k || ok.includes(v.name))) : [];
  }
  depOn(c) {
    return !!(c.dep.on && this.has('stripe') && this.has('stripeHook'));
  }

  async live(req) {
    must(req.headers.get('Upgrade') === 'websocket', 'Nur für Live-Verbindungen.', 426);
    const admin = new URL(req.url).searchParams.get('admin') === '1' && (await this.session(req));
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
  push(c = this.cfg()) {
    const send = (tag, x) => {
      for (const ws of this.ctx.getWebSockets(tag))
        try {
          ws.send(x);
        } catch {}
    };
    const k = this.ctx.getWebSockets('kunde').length ? JSON.stringify(this.pub(c)) : '';
    if (k) send('kunde', k);
    send('admin', '{"t":"neu"}');
  }
  // Nach jeder Änderung: alle offenen Seiten auffrischen, Nachrichten losschicken, Wecker stellen
  async changed() {
    this.push();
    await this.wake();
    this.ctx.waitUntil(this.flush());
    this.ctx.waitUntil(this.uebersetze());
  }

  /* ---------- Buchen ---------- */
  // regel: die Leistung mit ihrem Zeitraum und ihrer Pause
  slot(b, dur, c, now, rows, skip, regel) {
    kunde(isDay(b.d) && isMin(b.s, 1), 'fehler.allgemein');
    const ok =
      T.buchbar(regel, b.d, now) &&
      T.isFree(rows, b.d, b.s, dur, now, T.WEB_LEAD, skip) &&
      T.online(c, rows, b, dur, skip);
    kunde(ok, 'fehler.vergeben', 409, { taken: true });
  }
  unhold(hid) {
    if (typeof hid === 'string') {
      const b = this.byId(hid);
      if (b?.st === 'hold') {
        this.drop(b.id);
        this.push();
      }
    }
  }
  // Probebuchung des Betriebs: prüft alles wie bei einem Kunden, trägt aber nichts ein und schickt nichts. Geht nur angemeldet, auch bei ausgeschalteter Online-Buchung.
  async probe(x, req) {
    return x.probe === true && !must(await this.session(req), 'login', 401);
  }
  async hold(x, req) {
    const probe = await this.probe(x, req),
      c = this.cfg(),
      ip = await this.who(req);
    kunde(c.web || probe, 'fehler.aus', 403);
    this.unhold(x.hid);
    const now = this.now(),
      rows = this.active(now),
      holds = rows.filter(b => b.st === 'hold');
    const svc = T.svc(x.svc);
    kunde(svc && T.angeboten(svc, now), 'fehler.leistung', 409);
    this.slot(x, T.span(svc), c, now, rows, null, svc);
    if (probe) return { hid: null, until: Date.now() + HOLD };
    // Wer zu viel reserviert, darf weiter buchen, blockiert aber niemanden mehr
    if (holds.length >= MAX_HOLDS || holds.filter(b => b.ip === ip).length >= 3 || !this.limit('hold:' + ip, 60, HOUR))
      return { hid: null, until: null };
    const b = this.save({
      id: 'h' + K.random(),
      d: x.d,
      s: x.s,
      dur: svc.dur,
      puf: svc.puf,
      plan: svc.plan,
      st: 'hold',
      src: 'web',
      ip,
      until: Date.now() + HOLD,
    });
    await this.changed();
    return { hid: b.id, until: b.until };
  }
  async book(x, req) {
    const probe = await this.probe(x, req);
    let c = this.cfg();
    const ip = await this.who(req),
      lang = this.waehle(String(x.lang), req, c);
    kunde(c.web || probe, 'fehler.aus', 403);
    const name = str(x.name, 60),
      phone = str(x.phone, 30),
      email = str(x.email, 120).toLowerCase(),
      via = x.via === 'mail' ? 'mail' : 'wa';
    kunde(name.length >= 2 && !/https?:|www\./i.test(name), 'fehler.name', 400, { field: 'name' });
    kunde(T.phoneOk(phone), 'fehler.telefon', 400, { field: 'phone' });
    kunde(!email || isMail(email), 'fehler.email', 400, { field: 'email' });
    kunde(via === 'wa' || (email && this.mailOn(c)), 'fehler.email', 400, { field: 'email' });
    const wmail = via === 'mail' ? email : str(x.wmail, 120).toLowerCase();
    kunde(x.wieder !== true || isMail(wmail), 'fehler.email', 400, { field: via === 'mail' ? 'email' : 'wmail' });
    kunde(!this.gesperrt(phone, c), 'fehler.gesperrt', 403);
    if (this.has('bot') && c.bot.site)
      kunde(
        await D.turnstile(
          this.env,
          await this.secret('bot'),
          str(x.bot, 3000),
          req.headers.get('CF-Connecting-IP'),
        ).catch(() => false),
        'fehler.roboter',
        403,
        { bot: true },
      );
    // Ab hier bis zum Eintragen ohne Wartezeit
    c = this.begin();
    const svc = T.svc(x.svc),
      now = this.now(),
      rows = this.active(now),
      held = rows.find(b => b.id === x.hid && b.st === 'hold');
    kunde(svc && T.angeboten(svc, now), 'fehler.leistung', 409);
    const more = this.angaben(x, svc, c);
    this.slot(x, T.span(svc), c, now, rows, held?.id, svc);
    const open = rows.filter(
      b =>
        b.src === 'web' &&
        b.st !== 'hold' &&
        b.st !== 'done' &&
        (b.d > now.d || b.s > now.m) &&
        (T.phoneKey(b.phone) === T.phoneKey(phone) || (email && b.email === email)),
    );
    kunde(open.length < MAX_OPEN, 'fehler.zuviele', 409, { field: 'phone', n: MAX_OPEN });
    const dep = this.depOn(c),
      voucher = dep && x.pay === 'voucher';
    if (dep) kunde(x.ok1 === true && x.ok2 === true, 'fehler.hinweise', 400, { field: 'ok1' });
    const st = voucher ? 'ok' : dep ? 'pay' : via === 'mail' || this.waOn(c) ? 'verify' : 'req';
    // Nur mit Häkchen des Kunden. Die Adresse steht getrennt von email, damit alle anderen Nachrichten bei WhatsApp bleiben.
    const wieder = x.wieder === true && this.erinnert(svc, c) ? { wieder: { email: wmail, seit: Date.now() } } : {};
    const neu = () => ({
      id: 'b' + K.random(9),
      token: K.random(),
      d: x.d,
      s: x.s,
      ...this.dienst(svc),
      ...more,
      ...wieder,
      name,
      phone,
      email,
      lang,
      via,
      src: 'web',
      st,
      wait: x.wait === true,
      created: Date.now(),
      until:
        st === 'verify'
          ? Date.now() + VERIFY
          : st === 'pay'
            ? Date.now() + HOLD
            : st === 'req'
              ? this.anfrageBis(x, c)
              : null,
      msg: {},
      pay: voucher ? 'voucher' : null,
      amount: dep ? c.dep.amount : 0,
      ...(dep ? { consent: { at: Date.now(), cancel: c.cancel, amount: c.dep.amount } } : {}),
      news: st === 'req' ? '' : 'neu',
    });
    // Was der Kunde danach sieht. Bei einer Anzahlung so, als wäre sie bezahlt, einen Gutschein löst die Probe nicht ein.
    if (probe)
      return {
        probe: this.view(
          {
            ...neu(),
            ...(['pay', 'verify'].includes(st) ? { st: 'ok', until: null } : {}),
            ...(st === 'pay' ? { pay: 'card' } : {}),
          },
          c,
        ),
        st,
      };
    const busy = 'fehler.andrang';
    if (st === 'req') kunde(rows.filter(b => b.st === 'req').length < MAX_REQ, busy, 429);
    if (st === 'verify' || st === 'pay') kunde(rows.filter(b => b.st === st).length < MAX_VERIFY, busy, 429);
    if (st === 'verify') kunde(this.limit('verify:alle', 50, DAY), busy, 429);
    kunde(this.limit('book:' + ip, 15, DAY), busy, 429);
    let code = null;
    if (voucher) {
      kunde(this.limit('code:' + ip, 10, HOUR), 'fehler.versuche', 429, { field: 'code' });
      code = str(x.code, 20).toUpperCase();
      kunde(
        this.sql.exec('UPDATE gutscheine SET benutzt = ? WHERE code = ? AND benutzt IS NULL', Date.now(), code)
          .rowsWritten > 0,
        'fehler.code',
        400,
        { field: 'code' },
      );
    }
    if (held) this.drop(held.id);
    const b = this.save(neu());
    let url = null;
    if (st === 'verify') this.notify(b, 'bestaetigen');
    if (st === 'ok') this.notify(b, 'steht');
    if (st === 'pay') {
      try {
        const tx = this.texte(lang, c),
          back = `${c.base || new URL(req.url).origin}/#t=${b.token}`;
        const s = await D.stripe(
          this.env,
          await this.secret('stripe'),
          'POST',
          '/checkout/sessions',
          {
            mode: 'payment',
            success_url: back,
            cancel_url: back,
            locale: ['de', 'tr', 'en', 'it', 'fr', 'es', 'nl', 'pl', 'hu', 'hr', 'ro', 'cs', 'sk', 'sl', 'pt'].includes(
              fremd(lang),
            )
              ? fremd(lang)
              : 'auto',
            expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
            client_reference_id: b.id,
            metadata: { termin: b.id },
            ...(email ? { customer_email: email } : {}),
            line_items: [
              {
                quantity: 1,
                price_data: {
                  currency: c.land === 'CH' ? 'chf' : 'eur',
                  unit_amount: c.dep.amount * 100,
                  product_data: {
                    name: `${tx['buchung.anzahlung']}: ${tx['inhalt.leistung.' + svc.id]}, ${N.when(b, tx)}`,
                  },
                },
              },
            ],
          },
          'co-' + b.id,
        );
        this.save({ ...b, sid: s.id, url: s.url });
        url = s.url;
      } catch (e) {
        this.drop(b.id);
        await this.changed();
        throw e;
      }
    }
    await this.changed();
    // Bis zur Bestätigung geht der geheime Link nur per Nachricht raus. Sonst könnte ein Roboter selbst bestätigen.
    return { token: st === 'verify' ? null : b.token, st, url };
  }
  // Beim Verschieben zählt, was heute für die Leistung gilt. Ist sie gelöscht, der Zeitraum von damals.
  regel(b) {
    return T.svc(b.svc) || b;
  }
  dienst(s) {
    return {
      ...(s.von ? { von: s.von, bis: s.bis } : {}),
      dur: s.dur,
      puf: s.puf,
      plan: s.plan,
      svc: s.id,
      sname: s.name,
      price: s.price,
      ab: s.ab,
      ort: s.ort,
      ...(s.ort === 'hier' && s.wo ? { adr: s.wo } : {}),
    };
  }
  // Eigene Felder, Adresse und Produkte des Betriebs prüfen
  angaben(x, svc, c) {
    const felder = [],
      prod = [],
      adr = svc.ort === 'kunde' ? str(x.adr, 160) : '';
    kunde(svc.ort !== 'kunde' || adr.length >= 5, 'fehler.adresse', 400, { field: 'adr' });
    for (const f of c.felder) {
      const v = x.felder?.[f.id],
        wert =
          f.typ === 'janein'
            ? v === true
              ? 'Ja'
              : ''
            : f.typ === 'auswahl'
              ? f.optionen[Number.isInteger(v) ? v : -1] || ''
              : str(v, f.typ === 'lang' ? 500 : 80);
      kunde(!f.pflicht || wert, 'fehler.feld', 400, { field: 'f_' + f.id });
      if (wert) felder.push({ label: f.label, wert });
    }
    if (c.produkte.an)
      for (const p of c.produkte.liste) {
        const n = Math.min(9, Math.max(0, x.prod?.[p.id] | 0));
        if (n) prod.push({ id: p.id, name: p.name, price: p.price, n });
      }
    return { ...(adr ? { adr } : {}), ...(felder.length ? { felder } : {}), ...(prod.length ? { prod } : {}) };
  }
  // Merkt sich nur im Browser des Kunden den letzten Termin und die Schlüssel zu den eigenen Terminen, 60 Tage lang
  last(x, req) {
    const c = 'letzter_termin=',
      attr = '; Path=/; Secure; SameSite=Lax; Max-Age=',
      m = 'meine_termine=',
      mattr = '; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=',
      r = json({ ok: true }),
      setze = v => r.headers.append('Set-Cookie', v);
    if (!x.d) {
      setze(c + attr + 0);
      if (x.alles) setze(m + mattr + 0);
      return r;
    }
    must(isDay(x.d) && isMin(x.s, 1) && T.svc(x.svc), 'Ungültig.');
    setze(`${c}${x.d}.${x.s}.${encodeURIComponent(x.svc)}${attr}${60 * 86400}`);
    // Der Schlüssel ist der aus dem persönlichen Link. Wer ihn noch nicht hat, weil die Bestätigung fehlt, bekommt ihn hier auch nicht.
    if (x.t && this.byToken(x.t))
      setze(m + [x.t, ...this.meineTokens(req).filter(t => t !== x.t)].slice(0, MEINE).join('.') + mattr + 60 * 86400);
    return r;
  }
  // Vergangene Termine fallen gleich heraus, damit sie keinen Platz wegnehmen
  meineTokens(req) {
    return this.meineZeilen(req).map(b => b.token);
  }
  meineZeilen(req) {
    const l =
      (req.headers.get('Cookie') || '')
        .match(/(?:^|;\s*)meine_termine=([\w.-]{20,250})/)?.[1]
        .split('.')
        .slice(0, MEINE) || [];
    return l
      .map(t => this.byToken(t))
      .filter(
        b =>
          b &&
          T.toMs(b.d, b.s) > Date.now() &&
          (['ok', 'req', 'verify', 'pay', 'vor'].includes(b.st) || (b.st === 'off' && b.end?.by !== 'kunde')),
      );
  }
  // Kommende Termine dieses Browsers mit aktuellem Stand. Vom Kunden selbst abgesagte braucht er nicht mehr zu sehen.
  meine(req) {
    return this.meineZeilen(req)
      .sort((a, b) => T.toMs(a.d, a.s) - T.toMs(b.d, b.s))
      .map(b => ({
        token: b.token,
        d: b.d,
        s: b.s,
        svc: b.svc,
        sname: b.sname,
        st: b.st,
        alt: b.alt,
        wahl: b.st === 'off' && !!b.end?.wahl,
        ...(b.end?.by === 'frist' ? { frist: true } : {}),
      }));
  }

  /* ---------- Eigener Termin über den persönlichen Link ---------- */
  titel(b, c) {
    return S.fuelle(this.texte(b.lang, c)['termin.name'], { betrieb: c.salon.name });
  }
  // Hat der Betrieb abgesagt, trifft den Kunden keine Absagefrist
  late(b, c) {
    return b.st !== 'vor' && !b.kulant && T.toMs(b.d, b.s) - Date.now() < c.cancel * HOUR;
  }
  view(b, c) {
    const { von, bis, pause } = this.regel(b);
    // Was der Kunde nach dem Buchen noch dazunehmen kann, siehe „wunsch“
    const mehr =
      b.src === 'web' && ['ok', 'req'].includes(b.st) && T.toMs(b.d, b.s) > Date.now()
        ? { frueher: b.d > this.now().d, erinnern: !b.wieder && this.erinnert(T.svc(b.svc), c), mail: !!b.email }
        : undefined;
    return {
      mehr,
      wait: !!b.wait,
      wieder: !!b.wieder || this.vorgemerkt().some(w => w.termin === b.id),
      regel: { von, bis, pause },
      d: b.d,
      s: b.s,
      dur: b.dur,
      plan: T.span(b),
      ab: b.ab,
      ort: b.ort,
      adr: this.sicht(b, c).b.adr,
      prod: b.prod,
      svc: b.svc,
      sname: b.sname,
      price: b.price,
      st: b.st,
      name: b.name.split(' ')[0],
      lang: b.lang,
      via: b.via,
      mail: this.mailAn(b, c),
      pay: b.pay,
      amount: b.pay || b.st === 'pay' ? b.amount : 0,
      halb: T.haelften(c, this.active(), b.d, b.id),
      until: b.until,
      alt: b.alt || undefined,
      wahl: b.st === 'off' && !!b.end?.wahl,
      gut: b.gut,
      url: b.st === 'pay' ? b.url : undefined,
      late: this.late(b, c),
      past: T.toMs(b.d, b.s) < Date.now(),
      revoke: b.src === 'web' && !!b.pay && Date.now() - b.created < 14 * DAY,
      end: b.end || null,
      token: b.token,
    };
  }
  async mine(token, what, x, post) {
    let c = this.cfg(),
      b = this.byToken(token);
    kunde(b, 'fehler.weg', 404);
    if (b.st === 'pay' && b.sid && !what) {
      await this.checkPay(b).catch(() => {});
      b = this.byId(b.id) || b;
    }
    if (what === 'termin.ics')
      return new Response(
        terminDatei(
          kennung(this.env),
          this.sicht(b, c).b,
          this.sicht(b, c).salon,
          `${c.base}/#t=${b.token}`,
          this.titel(b, c),
        ),
        {
          headers: {
            'Content-Type': 'text/calendar; charset=utf-8',
            'Content-Disposition': 'inline; filename="termin.ics"',
            'Cache-Control': 'no-store',
          },
        },
      );
    if (!what) return json(this.view(b, c));
    must(post, 'Nicht erlaubt.', 405);
    if (what === 'vergessen') {
      // Erinnerung an den nächsten Termin abbestellen, auch nach dem Termin. Übliche Zeiten gehören dazu.
      const wer = await this.wer(b.phone),
        g = this.gewohntVon(wer, b.svc);
      if (g) this.ungewohnt(g.id);
      b = this.byId(b.id);
      kunde(b, 'fehler.weg', 404);
      if (b.wieder) {
        const { wieder, ...r } = b;
        b = this.save(r);
        this.vergiss(b.id);
      }
      for (const w of this.vorgemerkt()) if (w.termin === b.id) this.sql.exec('DELETE FROM wieder WHERE id = ?', w.id);
      await this.changed();
      return json(this.view(b, c));
    }
    kunde(!['move', 'waehlen'].includes(what) || !this.gesperrt(b.phone, c), 'fehler.gesperrt', 403);
    if (what === 'zusagen' || what === 'waehlen') {
      b = this.antwort(b, x, what, c);
      this.vergiss(b.id);
      await this.changed();
      return json(this.view(b, c));
    }
    kunde(T.toMs(b.d, b.s) > Date.now(), 'fehler.vorbei', 409);
    if (what === 'wunsch') {
      // Freiwilliges, das die Seite erst nach dem Buchen anbietet: früher kommen, an den nächsten Termin erinnern
      const { mehr } = this.view(b, c);
      kunde(mehr, 'fehler.geaendert', 409);
      kunde(this.limit('wunsch:' + b.id, 20, HOUR), 'fehler.versuche', 429);
      const email = b.email || str(x.wmail, 120).toLowerCase();
      kunde(x.wieder !== true || isMail(email), 'fehler.email', 400, { field: 'wmail' });
      b = this.save({
        ...b,
        ...(typeof x.wait === 'boolean' && mehr.frueher ? { wait: x.wait } : {}),
        ...(x.wieder === true && mehr.erinnern ? { wieder: { email, seit: Date.now() } } : {}),
      });
      this.vergiss(b.id);
      await this.changed();
      return json(this.view(b, c));
    }
    if (what === 'confirm') {
      if (b.st === 'verify') {
        b = this.save({ ...b, st: 'ok', until: null });
        this.notify(b, 'steht');
        await this.changed();
      }
      kunde(b.st === 'ok', 'fehler.geaendert', 409);
    } else if (what === 'cancel') {
      kunde(['ok', 'req', 'verify', 'pay', 'vor'].includes(b.st), 'fehler.geaendert', 409);
      if (b.st === 'pay') {
        await this.expirePay(b);
        b = this.byId(b.id);
        if (!b) {
          await this.changed();
          return json({ st: 'off', gone: true });
        }
        kunde(b.st !== 'pay', 'fehler.zahlung', 409);
      }
      if (b.st === 'verify') {
        this.drop(b.id);
        await this.changed();
        return json({ st: 'off', gone: true });
      }
      const how =
        x.how === 'revoke' && this.view(b, c).revoke
          ? 'revoke'
          : this.late(b, c)
            ? 'late'
            : x.how === 'voucher'
              ? 'voucher'
              : 'money';
      b = this.cancel(b, how, 'kunde');
      await this.changed();
    } else if (what === 'move') {
      kunde(b.st === 'ok', 'fehler.geaendert', 409);
      kunde(!this.late(b, c), 'fehler.geaendert', 409);
      this.slot(x, T.span(b), c, this.now(), this.active(), b.id, this.regel(b));
      b = this.move(b, x.d, x.s);
      b.news = 'verschoben';
      this.save(b);
      this.notify(b, 'verschoben', { nurAuto: true });
      await this.changed();
    }
    this.vergiss(b.id);
    return json(this.view(b, c));
  }

  /* ---------- Absage mit Folgetermin ---------- */
  // Zustand „vor“: d und s sind schon die neue, reservierte Zeit, alt ist die abgesagte. Ohne Ja des Kunden wird daraus nie ein Termin.
  antwort(b, x, what, c) {
    const gleich = x.d === b.d && x.s === b.s;
    if (what === 'zusagen' && gleich && b.st === 'ok') return b; // zweimal getippt
    if (what === 'zusagen' && b.st === 'vor') {
      kunde(gleich, 'fehler.vorschlag', 409);
      return this.fest(b, b.d, b.s, 'zugesagt');
    }
    // Andere Zeit, auch noch nach der Frist. Die Wochengrenze für Online-Buchungen zählt hier nicht, denn abgesagt hat der Betrieb. Das Buchungsprofil des Tages gilt.
    kunde(b.st === 'vor' || (b.st === 'off' && b.end?.wahl), 'fehler.geaendert', 409);
    kunde(this.limit('wahl:' + b.id, 20, DAY), 'fehler.versuche', 429);
    this.slot(x, T.span(b), { ...c, prof: { max: 0 } }, this.now(), this.active(), b.id, this.regel(b));
    return this.fest(b, x.d, x.s, 'gewaehlt');
  }
  // Der neue Termin steht. Nach einer Rückzahlung läuft er ohne Anzahlung weiter.
  fest(b, d, s, news, still = true) {
    const zurueck = b.st === 'off',
      { alt, sperre, extra, ...r } = b;
    b = this.save({
      ...r,
      st: 'ok',
      d,
      s,
      until: null,
      end: null,
      msg: {},
      err: '',
      news,
      wait: false,
      seq: (b.seq || 0) + 1,
      kulant: this.knapp(d, s),
      gut: b.end?.code ? { code: b.end.code, wert: b.amount } : b.gut,
      ...(zurueck ? { pay: null, amount: 0 } : {}),
    });
    this.notify(b, 'steht', { nurAuto: still });
    return b;
  }
  knapp(d, s) {
    return T.toMs(d, s) - Date.now() < this.cfg().cancel * HOUR;
  }
  anfrageBis(b, c = this.cfg()) {
    return T.anfrageBis(Date.now(), c.anfrageFrist, b.d, b.s);
  }
  // Keine Antwort bis zur Frist, vom Kunden auf einen Vorschlag oder vom Betrieb auf eine Anfrage. Nur wer noch nichts weiß oder Geld zurückbekommt, braucht dazu eine Nachricht.
  verfallen(b) {
    this.vergiss(b.id);
    return this.cancel(b, 'money', 'frist');
  }
  // Die abgesagte Zeit bleibt zu, außer dem Teil, den der neue Termin selbst braucht
  sperren(alt, plan, neu) {
    let a = alt.s,
      e = alt.s + plan;
    if (neu && neu.d === alt.d && neu.s < e && neu.s + plan > a) {
      if (neu.s > a) e = neu.s;
      else a = neu.s + plan;
    }
    return e - a < 5
      ? null
      : this.save({
          id: 'b' + K.random(9),
          d: alt.d,
          s: a,
          dur: e - a,
          name: 'Nach Absage gesperrt',
          svc: null,
          sname: 'Privat',
          phone: '',
          src: 'priv',
          abs: true,
          st: 'ok',
          created: Date.now(),
          msg: {},
        });
  }
  vergiss(id) {
    if (this.back?.rows.some(r => r.id === id)) this.back = null;
  } // der Kunde war schneller, Rückgängig gilt nicht mehr
  move(b, d, s) {
    const m = { ...b.msg };
    delete m.erinnerung;
    if (m.verschoben) delete m.verschoben;
    return this.save({ ...b, d, s, seq: (b.seq || 0) + 1, wait: false, kulant: false, msg: m });
  }
  // how: money, voucher, late (keine Rückgabe), revoke (Widerruf). by: kunde, betrieb oder frist. Eine abgelaufene Anfrage merkt sich frist, dann liest der Kunde, dass niemand abgesagt hat.
  cancel(b, how, by) {
    const was = b.st,
      wusste = b.msg?.vorschlag !== 'offen';
    if (b.alt) {
      const { alt, sperre, ...r } = b;
      b = { ...r, ...alt, seq: (b.seq || 0) + 1 };
    } // ohne Folgetermin zählt wieder das alte Datum, auch fürs Löschen
    const voucherPaid = b.pay === 'voucher';
    const c = this.cfg(),
      tx = this.texte(b.lang, c),
      preis = this.preis(b.amount || 0, c, b.lang);
    let extra = '',
      end = {
        by: by === 'kunde' || was === 'req' ? by : 'betrieb',
        how: b.pay ? how : 'frei',
        ...(by !== 'kunde' && ['ok', 'vor'].includes(was) ? { wahl: true } : {}),
      };
    if (b.pay && how !== 'late') {
      if (how === 'voucher' || voucherPaid) {
        end.how = 'voucher';
        end.code = 'GS-' + K.code();
        this.sql.exec(
          'INSERT INTO gutscheine (code, betrag, erstellt) VALUES (?, ?, ?)',
          end.code,
          b.amount,
          Date.now(),
        );
        extra = S.fuelle(tx['nachricht.gutschein'], { code: end.code, preis });
      } else {
        this.queue('refund', b.id, { pi: b.pi, amount: b.amount });
        extra = S.fuelle(tx['nachricht.geld'], { preis });
      }
    }
    b = this.save({
      ...b,
      st: 'off',
      until: null,
      end,
      news:
        by === 'kunde'
          ? was === 'vor'
            ? 'ohne'
            : 'abgesagt'
          : by === 'frist' && was === 'req'
            ? 'verfallen'
            : by === 'frist' && wusste
              ? 'still'
              : '',
      msg: {},
      extra: '',
    });
    if (by === 'kunde') this.notify(b, 'abgesagt', { nurAuto: true, extra });
    else if (b.src !== 'priv' && (by === 'betrieb' || was === 'req' || !wusste || b.pay))
      this.notify(b, was === 'req' ? 'abgelehnt' : 'absage', { extra });
    return b;
  }

  /* ---------- Nachrichten ---------- */
  // Geht automatisch raus, wenn E-Mail oder WhatsApp eingerichtet ist. Sonst steht sie in der Liste des Betriebs zum Selberschicken.
  notify(b, kind, { nurAuto, extra = '' } = {}) {
    const how = this.kanal(b, kind);
    if (how) this.queue(how, b.id, { kind, extra, ...(kind === 'laenger' ? { dur: b.dur } : {}) });
    else if (nurAuto || !b.phone || kind === 'bestaetigen') return;
    b.msg = { ...b.msg, [kind]: how ? 'auto' : 'offen' };
    if (b.post) {
      b.post = { ...b.post };
      delete b.post[kind];
    }
    if (extra) b.extra = extra;
    this.save(b);
  }
  // Womit diese Nachricht automatisch rausgeht: wa, mail oder null
  kanal(b, kind, c = this.cfg()) {
    const mail = this.mailAn(b, c);
    const wa = b.via === 'wa' && b.phone && !(mail && kind === 'bestaetigen') && this.waFrei(c).includes(kind);
    return wa ? 'wa' : mail ? 'mail' : null;
  }
  geklaert(b) {
    const n = this.now(),
      msg = { ...b.msg };
    for (const k of GEKLAERT) if (msg[k] === 'offen') msg[k] = 'weg';
    // Sonst stünde der Termin für morgen gleich wieder in der Liste, diesmal zum Erinnern
    if (!msg.erinnerung && b.d <= this.naechster(n) && !this.kanal(b, 'erinnerung')) msg.erinnerung = 'weg';
    return this.save({ ...b, msg, err: '' });
  }
  naechster(n) {
    let d = T.add(n.d, 1);
    for (let i = 0; i < 14 && !T.hours(d); i++) d = T.add(d, 1);
    return d;
  } // der nächste offene Tag
  queue(art, termin, data, ab = Date.now()) {
    this.sql.exec(
      'INSERT INTO ausgang (id, art, termin, data, ab) VALUES (?, ?, ?, ?, ?)',
      'n' + K.random(12),
      art,
      termin,
      JSON.stringify(data),
      ab,
    );
  }
  async flush() {
    if (this.sending) return this.sending;
    this.sending = (async () => {
      for (let i = 0; i < 40; i++) {
        const r = this.sql.exec('SELECT * FROM ausgang WHERE ab <= ? ORDER BY ab LIMIT 1', Date.now()).toArray()[0];
        if (!r) break;
        const x = JSON.parse(r.data);
        try {
          await this.deliver(r, x);
          this.sql.exec('DELETE FROM ausgang WHERE id = ?', r.id);
        } catch (e) {
          const n = r.versuche + 1,
            fest = e.status >= 400 && e.status < 500 && ![408, 409, 429].includes(e.status);
          if (r.art !== 'refund' && (n >= 5 || fest)) {
            this.sql.exec('DELETE FROM ausgang WHERE id = ?', r.id);
            this.failed(r.termin, x.kind, e.message);
          } else {
            this.sql.exec(
              'UPDATE ausgang SET versuche = ?, ab = ? WHERE id = ?',
              n,
              Date.now() + Math.min(12 * HOUR, MIN * 5 ** Math.min(n, 5)),
              r.id,
            );
            if (r.art === 'refund')
              this.failed(
                r.termin,
                null,
                'Rückzahlung hat noch nicht geklappt, die App versucht es weiter. ' + e.message,
              );
          }
        }
      }
    })().finally(() => {
      this.sending = null;
    });
    await this.sending;
    await this.wake();
  }
  failed(id, kind, text) {
    const b = this.byId(id);
    if (!b) return;
    if (kind && kind !== 'bestaetigen' && kind !== 'abgesagt' && b.phone) b.msg = { ...b.msg, [kind]: 'offen' };
    this.save({ ...b, err: str(text, 240) });
    this.push();
  }
  /* ---------- Zustellung der E-Mails ---------- */
  // Verschickt eine E-Mail und merkt sich mit merke(id) die Nummer, unter der Resend später meldet, was daraus wurde. Ohne eingerichtete Meldungen wird nichts gemerkt.
  sende(key, mail, id, merke) {
    const lauf = D.mail(this.env, key, mail, id).then(r => {
        if (r.id && this.has('resendHook')) merke(String(r.id));
      }),
      still = lauf.catch(() => {}).finally(() => this.laeufe.delete(still));
    this.laeufe.add(still);
    return lauf;
  }
  // Der Kunde rechnet inzwischen mit etwas anderem, oder die Nachricht hat sich erledigt
  ueberholt(b, { kind, dur = b.dur }) {
    return (
      (kind === 'bestaetigen' && b.st !== 'verify') ||
      (['steht', 'erinnerung', 'verschoben', 'laenger'].includes(kind) && b.st !== 'ok') ||
      (kind === 'laenger' && dur !== b.dur) ||
      (kind === 'vorschlag' && b.st !== 'vor') ||
      (kind === 'absage' && b.st !== 'off')
    );
  }
  async resendHook(req) {
    const secret = await this.secret('resendHook'),
      raw = await req.text(),
      ev = secret && raw.length < 200000 && (await D.resendEvent(secret, req.headers, raw));
    if (!ev) return json({ error: 'Ungültige Signatur.' }, 400);
    this.begin();
    const z = D.zustellung(ev),
      id = z && String(ev.data?.email_id || ''),
      t = Date.parse(ev.created_at) || Date.now();
    // Resend meldet alle E-Mails des Kontos, auch die anderer Programme. Unbekanntes wird bestätigt und vergessen, sonst schaltet Resend den Eintrag ab.
    // Die Meldung kann schneller sein als die Antwort auf das Verschicken, dann kurz auf die warten.
    if (id && !this.gemeldet(id, z, t) && this.laeufe.size) {
      await Promise.all(this.laeufe);
      this.gemeldet(id, z, t);
    }
    await this.wake();
    return json({ ok: true });
  }
  // Meldungen kommen doppelt oder in falscher Reihenfolge. Ein Endstand schlägt „verzögert“, von zwei Endständen gilt der jüngere.
  gemeldet(id, { st, grund, tot }, t) {
    const fest = p => ['da', 'nicht'].includes(p.st),
      neu = p => (fest(p) ? fest({ st }) && t > p.t : fest({ st }) || p.st !== st),
      stand = { id, st, t, ...(grund ? { grund } : {}) };
    const probe = this.get('mailProbe');
    if (probe?.id === id) {
      if (neu(probe)) {
        this.set('mailProbe', stand);
        this.push();
      }
      return true;
    }
    let b = this.rows().find(b => b.post && Object.values(b.post).some(p => p.id === id));
    if (!b) return false;
    const kind = Object.keys(b.post).find(k => b.post[k].id === id);
    if (!neu(b.post[kind])) return true;
    const { mailTot, ...r } = b;
    b = { ...r, post: { ...b.post, [kind]: stand }, ...(tot || (mailTot && st !== 'da') ? { mailTot: true } : {}) };
    if (st === 'nicht' && !this.ueberholt(b, { kind })) {
      const k = Object.keys(b.msg || {}),
        spaeter = k.slice(k.indexOf(kind) + 1).some(x => GEKLAERT.includes(x)); // eine jüngere Nachricht nennt schon alles
      // Ohne den Link kann der Kunde nicht bestätigen. Statt nach 30 Minuten zu verfallen, wird die Buchung eine Anfrage, und der Betrieb meldet sich.
      if (kind === 'bestaetigen') {
        if (this.rows("st = 'req'").length < MAX_REQ) b = { ...b, st: 'req', until: this.anfrageBis(b), news: '' };
      } else if (kind !== 'abgesagt' && b.msg?.[kind] === 'auto' && !spaeter)
        b = {
          ...b,
          ...(b.phone ? { msg: { ...b.msg, [kind]: 'offen' } } : { err: 'Die E-Mail kam nicht an.' }),
          ...(kind === 'vorschlag' ? { until: T.toMs(b.d, b.s) - 3 * HOUR } : {}),
        };
    }
    this.save(b);
    this.vergiss(b.id);
    this.push();
    return true; // „Rückgängig“ würde den Stand sonst wieder überschreiben
  }
  // Bei Resend eintragen. Geht das nicht, erfährt der Betrieb, woran es liegt: recht (der Schlüssel darf nur senden), voll (kein weiterer Eintrag möglich) oder sonst
  async meldenAn(key, c) {
    try {
      const s = await D.meldenAn(this.env, key, c.base + '/api/resend');
      if (!HOOK.test(s || ''))
        return { grund: 'sonst', text: 'Resend hat keinen Schlüssel für die Meldungen geschickt.' };
      this.set('geheim:resendHook', await K.seal(this.env.APP_SECRET, s));
      return { grund: '' };
    } catch (e) {
      if (!(e instanceof D.DienstFehler)) throw e;
      return { grund: e.code === 'restricted_api_key' ? 'recht' : e.voll ? 'voll' : 'sonst', text: e.message };
    }
  }
  // Nur der eigene Eintrag verschwindet. Darf der Schlüssel das nicht, löscht ihn der Betrieb bei Resend.
  async meldenAus(c) {
    const key = await this.secret('resend'),
      weg =
        !!key &&
        (await D.meldenAus(this.env, key, c.base + '/api/resend').then(
          () => true,
          () => false,
        ));
    this.del('geheim:resendHook');
    this.del('mailProbe');
    return weg;
  }

  brief(c, x, b, tx, aus) {
    return brief({
      ...x,
      gruss: tx['nachricht.gruss'],
      box: terminBox(b, { tx, salon: c.salon, farbe: F.toene(c.look.farbe).hell.farbe, aus }),
      salon: c.salon,
      look: c.look,
      base: c.base,
    });
  }
  /* ---------- Erinnerung an den nächsten Termin ---------- */
  // Bietet der Betrieb für diese Leistung eine Erinnerung an, und kann sie gerade rausgehen?
  erinnert(s, c) {
    return !!(s?.rhythmus && s.erinnern && this.mailOn(c));
  }
  vorgemerkt() {
    return this.sql
      .exec('SELECT * FROM wieder')
      .toArray()
      .map(r => this.wiederZeile(r));
  }
  wiederZeile(r, t = this.tresor) {
    const { z, ...rest } = JSON.parse(r.data);
    return { ...(z ? t.auf('wieder:' + r.id, z) : { ...rest, email: r.email }), id: r.id };
  }
  mailKennung(email) {
    return this.tresor.kennung('email', email);
  }
  merke({ id, ...data }) {
    this.sql.exec(
      'INSERT INTO wieder (id, email, data) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET email = excluded.email, data = excluded.data',
      id,
      this.mailKennung(data.email),
      JSON.stringify({ z: this.tresor.zu('wieder:' + id, data) }),
    );
  }
  // Verschlüsselte Kennung einer Handynummer. Damit lässt sich ein Folgetermin erkennen, ohne die Nummer selbst aufzuheben.
  async wer(phone) {
    return phone ? (await K.hmac(this.kennungsSchluessel(), 'wieder:' + T.phoneKey(phone))).slice(0, 32) : '';
  }
  // Nach dem Einspielen einer Sicherung gilt für diese Kennungen das APP_SECRET der alten Installation weiter. Sonst passten übliche Zeiten und schon verschickte Abmeldelinks nicht mehr.
  kennungsSchluessel() {
    const v = this.get('kennung');
    return v ? this.tresor.auf('kennung', v) : this.env.APP_SECRET;
  }
  async abmeldung(email) {
    return (await K.hmac(this.kennungsSchluessel(), 'aus:' + email)).slice(0, 32);
  }
  // Übliche Zeiten, nur mit Häkchen: Wochentag und Minute der letzten fünf Besuche, ohne Datum, Name, Nummer oder Adresse. wer und aus sind Kennungen wie oben.
  gewohnte() {
    return this.sql
      .exec('SELECT * FROM gewohnt')
      .toArray()
      .map(r => this.gewohntZeile(r));
  }
  gewohntZeile(r, t = this.tresor) {
    return { ...t.auf('gewohnt:' + r.id, JSON.parse(r.data)), id: r.id, bis: r.bis };
  }
  // Je Kunde und Angebot gibt es einen Eintrag
  legeGewohnt({ id, bis, ...data }) {
    this.sql.exec(
      'INSERT INTO gewohnt (id, bis, data) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET bis = excluded.bis, data = excluded.data',
      id,
      bis,
      JSON.stringify(this.tresor.zu('gewohnt:' + id, { ...data, zeiten: data.zeiten.slice(0, 5) })),
    );
  }
  gewohntVon(wer, svc) {
    return this.gewohnte().find(g => g.wer === wer && g.svc === svc);
  }
  // bis: so lange nach dem passenden Tag wie der Rhythmus selbst, mindestens 30 und höchstens 180 Tage
  gewoehne(b, wer, aus, r) {
    const alt = this.gewohntVon(wer, b.svc),
      ziel = T.wiederAm(b.d, r),
      bis = T.add(ziel, Math.max(30, Math.min(180, T.diff(b.d, ziel))));
    this.legeGewohnt({
      id: alt?.id || 'g' + K.random(9),
      bis,
      wer,
      aus,
      svc: b.svc,
      zeiten: [[T.wd(b.d), b.s], ...(alt?.zeiten || [])],
    });
  }
  ungewohnt(id) {
    this.sql.exec('DELETE FROM gewohnt WHERE id = ?', id);
  }
  /* ---------- Zeiten merken, nur mit Ja des Kunden ---------- */
  // Name, Nummer, Sprache, letzter Besuch und Wochentag mit Uhrzeit der letzten fünf Besuche. Alles verschlüsselt, seit ist der Tag der Zustimmung.
  // Mit v 2 dazu je Angebot: letzter Besuch und der vereinbarte Rhythmus (je). Wer vorher zugestimmt hat, bekommt das erst nach einem neuen Ja.
  stammleute() {
    return this.sql
      .exec('SELECT * FROM stamm')
      .toArray()
      .map(r => this.stammZeile(r));
  }
  stammZeile(r, t = this.tresor) {
    return { ...t.auf('stamm:' + r.id, JSON.parse(r.data)), id: r.id };
  }
  legeStamm({ id, ...data }) {
    this.sql.exec(
      'INSERT INTO stamm (id, data) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data',
      id,
      JSON.stringify(this.tresor.zu('stamm:' + id, { ...data, zeiten: data.zeiten.slice(0, 5) })),
    );
  }
  // Dieselbe Nummer und genau derselbe Name. In einer Familie mit einer Nummer gilt die Zustimmung nur für die Person, die sie gegeben hat, ein Teil des Namens reicht nicht.
  stammVon(b, l = this.stammleute()) {
    return globalThis.Kunden.stammVon(b, l);
  }
  // Täglich vor dem Löschen: Aus Terminen, die gleich verschwinden, bleibt bei diesen Kunden die Zeit. Die Fristen stehen in behalten() in gemeinsam/kunden.js.
  stammPflegen(n) {
    if (!this.stammleute().length) return;
    const alle = this.rows("st <> 'hold'").filter(b => b.src !== 'priv'),
      ab = T.add(n.d, -KEEP_DAYS);
    for (const b of alle)
      if (b.d < ab && ['ok', 'done'].includes(b.st)) {
        const k = this.stammVon(b);
        if (k) this.legeStamm(globalThis.Kunden.dazu(k, b));
      }
    const l = this.stammleute(),
      hat = new Map(l.map(k => [k.id, []]));
    for (const b of alle) if (b.d >= ab) hat.get(this.stammVon(b, l)?.id)?.push(b);
    for (const k of l) {
      const neu = globalThis.Kunden.behalten(k, hat.get(k.id), n, svc => T.svc(svc)?.rhythmus);
      if (!neu) this.stammWeg(k.id);
      else if (JSON.stringify(neu) !== JSON.stringify(k)) this.legeStamm(neu);
    }
  }
  stammWeg(id) {
    this.sql.exec('DELETE FROM stamm WHERE id = ?', id);
  }
  // Abmelden gilt für die Adresse, also für alle Angebote. Ob es sie gab, erfährt niemand.
  async abmelden(schluessel) {
    for (const g of this.gewohnte()) if (g.aus === schluessel) this.ungewohnt(g.id);
    const l = new Set([
      ...this.vorgemerkt().map(w => w.email),
      ...this.rows()
        .filter(b => b.wieder)
        .map(b => b.wieder.email),
    ]);
    for (const email of l) if ((await this.abmeldung(email)) === schluessel) this.wiederWeg(email);
  }
  wiederWeg(email) {
    this.sql.exec('DELETE FROM wieder WHERE email = ?', this.mailKennung(email));
    for (const { wieder, ...b } of this.rows().filter(b => b.wieder?.email === email)) {
      this.save(b);
      this.vergiss(b.id);
    } // „Rückgängig“ darf die Adresse nicht zurückholen
  }
  // Täglich: vergangene Termine mit Häkchen vormerken, Fälliges verschicken. Der Termin selbst wird nach 30 Tagen gelöscht, vorgemerkt bleibt nur das Nötigste.
  async folge(n) {
    const phones = new Set(
        this.rows("st IN ('ok', 'done', 'req', 'vor', 'verify', 'pay')")
          .map(b => b.phone)
          .concat(this.cfg().sperrliste.map(x => x.phone))
          .filter(Boolean),
      ),
      hash = new Map();
    for (const p of phones) hash.set(p, await this.wer(p));
    const aus = new Map();
    for (const e of new Set(
      this.rows()
        .map(b => b.wieder?.email)
        .filter(Boolean),
    ))
      aus.set(e, await this.abmeldung(e));
    // Ab hier ohne Wartezeit. Was währenddessen dazukam und noch keine Kennung hat, ist morgen dran.
    const c = this.cfg(),
      da = this.rows("st IN ('ok', 'done')").filter(
        b => b.d < n.d && b.src !== 'priv' && hash.has(b.phone) && (!b.wieder || aus.has(b.wieder.email)),
      );
    for (const b of da) {
      const wer = hash.get(b.phone),
        alt = this.vorgemerkt().filter(w => w.svc === b.svc && (w.wer === wer || w.email === b.wieder?.email));
      if (b.wieder) {
        const takt = T.svc(b.svc)?.rhythmus;
        if (takt && wer) this.gewoehne(b, wer, aus.get(b.wieder.email), takt);
        const { wieder, ...r } = b;
        this.save(r);
        this.vergiss(b.id);
        for (const w of alt) this.sql.exec('DELETE FROM wieder WHERE id = ?', w.id);
        const neuer = alt.find(w => w.d > b.d);
        this.merke({
          id: 'w' + K.random(9),
          email: wieder.email,
          seit: wieder.seit,
          wer,
          svc: b.svc,
          lang: b.lang,
          d: neuer?.d || b.d,
          s: neuer?.s ?? b.s,
          termin: neuer?.termin || b.id,
        });
      } else for (const w of alt) if (w.d < b.d) this.merke({ ...w, d: b.d, s: b.s, termin: b.id }); // war inzwischen wieder da, der Rhythmus beginnt neu
    }
    const kommt = this.rows("d >= ? AND st IN ('ok', 'req', 'vor', 'verify', 'pay')", n.d).filter(
        b => b.src !== 'priv',
      ),
      sperre = new Set(c.sperrliste.map(x => hash.get(x.phone)));
    for (const w of this.vorgemerkt()) {
      const s = T.svc(w.svc),
        b = this.byId(w.termin),
        ziel = s?.rhythmus && T.wiederAm(w.d, s.rhythmus);
      // Angebot oder Rhythmus gibt es nicht mehr, der Kunde ist nicht gekommen oder gesperrt, oder es ist zu spät
      if (!ziel || (b && !['ok', 'done'].includes(b.st)) || sperre.has(w.wer) || n.d > T.add(ziel, NACHFRIST)) {
        this.sql.exec('DELETE FROM wieder WHERE id = ?', w.id);
        continue;
      }
      if (n.d < T.add(ziel, -T.vorlauf(w.d, s.rhythmus)) || !c.web || !this.erinnert(s, c)) continue;
      if (kommt.some(b => hash.get(b.phone) === w.wer || b.email === w.email)) continue; // hat schon einen Termin
      if (
        !this.freie(w, s, ziel, c).length ||
        this.sql.exec("SELECT 1 FROM ausgang WHERE art = 'wieder' AND termin = ?", w.id).toArray().length
      )
        continue; // nichts frei: morgen wieder
      this.queue('wieder', w.id, { kind: 'wieder' });
    }
    // Übliche Zeiten verschwinden, wenn der Kunde länger nicht bucht. Kommt noch ein Termin mit Häkchen, warten sie auf den.
    for (const g of this.gewohnte())
      if (
        !T.svc(g.svc)?.rhythmus ||
        sperre.has(g.wer) ||
        (n.d > g.bis && !kommt.some(b => b.wieder && b.svc === g.svc && hash.get(b.phone) === g.wer))
      )
        this.ungewohnt(g.id);
  }
  // Bis zu drei freie Zeiten an verschiedenen Tagen rund um den passenden Tag, nur was der Kunde auch online buchen kann.
  // Zuerst die üblichen Zeiten des Kunden, der Rest möglichst zur selben Uhrzeit.
  freie(w, s, ziel, c) {
    const now = this.now(),
      rows = this.active(now);
    if (!T.angeboten(s, now)) return [];
    const um = ziel < now.d ? now.d : ziel,
      zeiten = this.gewohntVon(w.wer, w.svc)?.zeiten || [],
      passt = x => T.online(c, rows, x, s.plan);
    const l = T.gewohnt(rows, s, s.plan, zeiten, um, now, passt, Math.min(7, T.vorlauf(w.d, s.rhythmus))),
      ok = x => !l.some(y => y.d === x.d) && passt(x),
      zeit = T.gewohnheit(zeiten)[0]?.s ?? w.s;
    while (l.length < 3) {
      const x = T.suggest(rows, s.plan, now, {}, { around: { d: um, s: zeit }, ok, s }).list[0];
      if (!x) break;
      l.push(x);
    }
    return l.sort((a, b) => (a.d < b.d ? -1 : 1));
  }
  async folgeMail(r) {
    const key = await this.secret('resend'),
      erst = this.vorgemerkt().find(w => w.id === r.termin),
      aus = erst && (await this.abmeldung(erst.email));
    // Nach dem Warten neu lesen: Der Kunde kann sich inzwischen abgemeldet haben
    const c = this.cfg(),
      w = this.vorgemerkt().find(w => w.id === r.termin),
      s = w && T.svc(w.svc);
    if (!w || !key || !this.erinnert(s, c)) return;
    const lang = c.sprachen.an.includes(w.lang) ? w.lang : c.sprachen.std,
      tx = this.texte(lang, c),
      ziel = T.wiederAm(w.d, s.rhythmus),
      farbe = F.toene(c.look.farbe).hell.farbe,
      salon = c.adrSpaet ? { ...c.salon, street: '' } : c.salon;
    const a = { betrieb: salon.name, leistung: tx['inhalt.leistung.' + s.id] || s.name, dauer: S.takt(tx, s.rhythmus) },
      titel = S.fuelle(tx['nachricht.wieder.betreff'], a),
      text = S.fuelle(tx['nachricht.wieder.text'], a),
      knopf = tx['nachricht.wieder.knopf'];
    const link = (art, x) => `${c.base}/#${art}=${s.id}.${x.d}.${x.s}`,
      zeiten = this.freie(w, s, ziel, c).map(x => ({ d: x.d, s: x.s, oft: x.oft, url: link('buchen', x) })),
      davor = tx[zeiten.some(x => x.oft) ? 'nachricht.wieder.gewohnt' : 'nachricht.wieder.zeiten'],
      url = link('wieder', { d: ziel, s: w.s }),
      weg = `${c.base}/#aus=${aus}`;
    await D.mail(
      this.env,
      key,
      {
        from: c.mail.from,
        to: w.email,
        replyTo: salon.email || undefined,
        subject: titel,
        headers: {
          'List-Unsubscribe': `<${c.base}/api/aus/${aus}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
        text: [
          text,
          ...(zeiten.length ? [[davor, ...zeiten.map(x => `${N.when(x, tx, lang)}: ${x.url}`)].join('\n')] : []),
          `${knopf}:\n${url}`,
          [salon.name, salon.street, salon.city, salon.phone].filter(Boolean).join('\n'),
          `${tx['nachricht.wieder.grund']} ${tx['nachricht.wieder.aus']}: ${weg}`,
        ].join('\n\n'),
        html: brief({
          lang,
          titel,
          text,
          knopf,
          url,
          gruss: tx['nachricht.gruss'],
          box:
            strecke({ d: w.d, ziel, svc: s.id, sname: s.name, lang }, { tx, farbe }) +
            (zeiten.length ? zeitenBox(zeiten, { titel: davor, tx, lang, farbe }) : ''),
          fussnote: { text: tx['nachricht.wieder.grund'], link: tx['nachricht.wieder.aus'], url: weg },
          salon,
          look: c.look,
          base: c.base,
        }),
      },
      r.id,
    );
    this.sql.exec('DELETE FROM wieder WHERE id = ?', w.id); // genau eine E-Mail, danach ist die Adresse weg
  }
  async deliver(r, x) {
    if (r.art === 'wieder') return this.folgeMail(r);
    let c = this.cfg(),
      b = this.byId(r.termin);
    if (r.art === 'refund') {
      const s = await D.stripe(
        this.env,
        await this.secret('stripe'),
        'POST',
        '/refunds',
        { payment_intent: x.pi },
        're-' + x.pi,
      );
      this.sql.exec(
        'INSERT OR IGNORE INTO zahlungen (sid, zeit, betrag, art, termin) VALUES (?, ?, ?, ?, ?)',
        s.id,
        Date.now(),
        -x.amount,
        'zurück',
        r.termin,
      );
      b = this.byId(r.termin);
      if (b?.err) {
        this.save({ ...b, err: '' });
        this.push();
      }
      return; // neu lesen, der Termin kann inzwischen gelöscht sein
    }
    if (!b || this.ueberholt(b, x)) return;
    {
      const x = this.sicht(b, c);
      b = x.b;
      c = { ...c, salon: x.salon };
    } // ab hier wird nichts mehr gespeichert
    const tx = this.texte(b.lang, c),
      m = N.message(x.kind, b, { tx, betrieb: c.salon.name, base: c.base, extra: x.extra });
    if (r.art === 'mail') {
      if (c.mail.aus) throw new D.DienstFehler('E-Mail ist ausgeschaltet.', 400); // stand noch im Ausgang, landet in der Liste zum Selberschicken
      if (b.mailTot) throw new D.DienstFehler('An diese E-Mail-Adresse kommt nichts an.', 400); // kam heraus, während die Nachricht noch wartete
      const cal = ['steht', 'verschoben', 'laenger'].includes(x.kind),
        key = await this.secret('resend');
      if (!key) throw new D.DienstFehler('Der Resend-Schlüssel fehlt.', 400);
      const links = cal ? T.calendarLinks(b, this.titel(b, c), m.url) : null,
        s = c.salon,
        sig = [s.name, s.street, s.city, s.phone].filter(Boolean),
        kal = n => S.fuelle(tx['termin.kalender.ein'], { name: n });
      await this.sende(
        key,
        {
          from: c.mail.from,
          to: b.email,
          replyTo: s.email || undefined,
          subject: m.subject,
          text: `${m.text}\n\n${m.button}:\n${m.url}\n\n${sig.join('\n')}`,
          ics: cal ? terminDatei(kennung(this.env), b, s, m.url, this.titel(b, c)) : null,
          html: this.brief(
            c,
            {
              lang: b.lang,
              titel: m.subject,
              text: m.kern,
              extra: x.extra,
              knopf: m.button,
              url: m.url,
              links: links
                ? [
                    [kal('Google'), links.google],
                    [kal('Outlook'), links.outlook],
                  ]
                : [],
            },
            b,
            tx,
            ['absage', 'abgelehnt', 'abgesagt'].includes(x.kind),
          ),
        },
        r.id,
        id => {
          const n = this.byId(r.termin);
          if (n) this.save({ ...n, post: { ...n.post, [x.kind]: { id, st: 'raus', t: 0 } } });
        },
      );
    } else {
      const lang = c.sprachen.an.includes(b.lang) ? b.lang : c.sprachen.std,
        v = this.vorlagen(c).find(v => v.kind === x.kind && v.code === lang),
        t = this.texte(lang, c);
      const werte = {
        name: b.name.split(' ')[0],
        wann: N.when(b, t, lang),
        leistung: t['inhalt.leistung.' + b.svc] || b.sname,
        ...(x.kind === 'laenger' ? N.laenge(b, t, lang) : {}),
        ...(x.kind === 'vorschlag' ? { alt: N.when(b.alt, t, lang), bis: N.bis(b.until, t, lang) } : {}),
      };
      await D.waSend(this.env, await this.secret('wa'), c.wa.phoneId, {
        to: T.phoneKey(b.phone).slice(1),
        template: v.name,
        lang: v.language,
        vars: v.felder.map(k => werte[k]),
        token: m.url.includes('#t=') ? b.token : null,
      });
    }
  }

  /* ---------- Wecker ---------- */
  nextTen() {
    const n = this.now();
    return T.toMs(n.m < 600 ? n.d : T.add(n.d, 1), 600);
  }
  async wake() {
    const a = this.sql
        .exec(
          "SELECT MIN(until) m FROM termine WHERE until IS NOT NULL AND st IN ('hold', 'verify', 'pay', 'vor', 'req')",
        )
        .one().m,
      b = this.sql.exec('SELECT MIN(ab) m FROM ausgang').one().m;
    const ki = this.kiOffen(this.cfg()).length ? (this.get('kiStand')?.ab ?? Date.now() + 2 * MIN) : Infinity; // falls die App mitten im Übersetzen neu startet
    const t = Math.max(Date.now() + 500, Math.min(a ?? Infinity, b ?? Infinity, ki, this.nextTen()));
    if ((await this.ctx.storage.getAlarm()) !== t) await this.ctx.storage.setAlarm(t);
  }
  async alarm() {
    if (this.halt) return this.ctx.storage.setAlarm(Date.now() + HOUR); // angehalten: nichts verschicken, nichts löschen, später wieder nachsehen
    this.begin();
    for (const b of this.rows("st = 'pay' AND until <= ?", Date.now()))
      await this.expirePay(b).catch(() => {
        const x = this.byId(b.id);
        if (x?.st === 'pay') this.save({ ...x, until: Date.now() + 5 * MIN });
      });
    const n = this.now();
    if (n.m >= 600 && this.get('tag') !== n.d) {
      this.set('tag', n.d);
      this.remind(n);
      await this.folge(n).catch(e => console.error(e?.stack || e));
      this.clean(n);
    }
    this.push();
    await this.flush();
    await this.wake();
    this.ctx.waitUntil(this.uebersetze());
  }
  // Täglich um 10 Uhr: automatisch für morgen, zum Selberschicken schon für den nächsten offenen Tag
  remind(n) {
    const next = this.naechster(n),
      morgen = T.add(n.d, 1),
      c = this.cfg();
    for (const b of this.rows("st = 'ok' AND d > ? AND d <= ?", n.d, next)) {
      if (b.src === 'priv' || b.msg?.erinnerung) continue;
      const auto = this.mailAn(b, c) || (b.via === 'wa' && this.waOn(c));
      if (auto && b.d !== morgen) continue;
      if (b.msg?.steht === 'offen') continue; // die Bestätigung steht noch in der Liste, das reicht
      this.notify(b, 'erinnerung');
    }
  }
  // Kundendaten verschwinden von selbst: 30 Tage nach dem Termin, bei Nicht-Erscheinen mit Anzahlung nach 180 Tagen
  clean(n) {
    this.stammPflegen(n);
    this.sql.exec(
      "DELETE FROM termine WHERE d < ? AND NOT (st = 'no' AND json_extract(data, '$.pay') IS NOT NULL)",
      T.add(n.d, -KEEP_DAYS),
    );
    this.sql.exec('DELETE FROM termine WHERE d < ?', T.add(n.d, -KEEP_PAID_DAYS));
    // Beiseitegelegtes ohne Schlüssel: dieselben Fristen, höchstens aber 180 Tage
    this.sql.exec(
      "DELETE FROM beiseite WHERE art = 'termin' AND (d < ? OR (d < ? AND NOT (st = 'no' AND pay IS NOT NULL)))",
      T.add(n.d, -KEEP_PAID_DAYS),
      T.add(n.d, -KEEP_DAYS),
    );
    for (const x of this.get('beiseite', []))
      if (x.am < T.toMs(n.d, n.m) - BEISEITE_TAGE * DAY) this.beiseiteWeg(x.satz);
    this.sql.exec('DELETE FROM bremse WHERE bis < ?', Date.now());
    this.sql.exec('DELETE FROM sitzungen WHERE bis < ?', Date.now());
    this.sql.exec('DELETE FROM zahlungen WHERE zeit < ?', Date.now() - 2920 * DAY);
    const c = this.cfg(),
      away = c.away.filter(a => a.to >= T.add(n.d, -KEEP_DAYS)),
      tage = Object.fromEntries(Object.entries(c.tage).filter(([d]) => d >= n.d));
    if (away.length !== c.away.length || Object.keys(tage).length !== Object.keys(c.tage).length)
      this.setCfg({ ...c, away, tage });
  }

  /* ---------- Kundendaten auf Wunsch löschen ---------- */
  // Alle Termine eines Kunden, gesucht über Termin, Nummer oder E-Mail. Hat ein Treffer eine weitere Nummer oder E-Mail, zählt auch die.
  // Vorgemerkte Erinnerungen gehören dazu. kennungen kommt aus dieser Methode, damit danach alles ohne Wartezeit läuft.
  async kennungen(x) {
    const m = new Map();
    for (const p of new Set(
      [
        str(x.phone, 30),
        T.phoneOk(str(x.q, 30)) ? str(x.q, 30) : '',
        ...[...this.rows(), ...this.stammleute()].map(b => b.phone),
      ]
        .filter(Boolean)
        .map(T.phoneKey),
    ))
      m.set(p, await this.wer(p));
    for (const e of new Set(
      [x.email, x.q, ...this.rows().flatMap(b => [b.email, b.wieder?.email]), ...this.vorgemerkt().map(w => w.email)]
        .map(e => str(e, 120).toLowerCase())
        .filter(isMail),
    ))
      m.set(e, await this.abmeldung(e));
    return m;
  }
  spuren(x, kennungen) {
    const b0 = x.id ? this.byId(x.id) : null,
      phone = str(x.phone, 30),
      email = str(x.email, 120).toLowerCase();
    must(!x.id || (b0 && b0.src !== 'priv' && b0.st !== 'hold'), 'Diesen Termin gibt es nicht mehr.', 409);
    must(b0 || phone || email, 'Trag eine Handynummer oder E-Mail-Adresse ein.');
    must(!phone || T.phoneOk(phone), 'Bitte prüf die Handynummer.');
    must(!email || isMail(email), 'Bitte prüf die E-Mail-Adresse.');
    const tel = new Set(phone ? [T.phoneKey(phone)] : []),
      mails = new Set(email ? [email] : []),
      da = new Set(),
      alle = this.rows("st <> 'hold'").filter(b => b.src !== 'priv'),
      vor = [...this.vorgemerkt(), ...this.gewohnte(), ...this.stammleute().map(k => ({ ...k, stamm: true }))],
      erinnerungen = new Set();
    for (let mehr = true; mehr;) {
      mehr = false;
      for (const b of alle)
        if (
          !da.has(b) &&
          (b.id === b0?.id ||
            (b.phone && tel.has(T.phoneKey(b.phone))) ||
            (b.email && mails.has(b.email)) ||
            (b.wieder && mails.has(b.wieder.email)) ||
            [...erinnerungen].some(
              w => w.termin === b.id || (b.phone && w.wer && w.wer === kennungen.get(T.phoneKey(b.phone))),
            ))
        ) {
          da.add(b);
          if (b.phone) tel.add(T.phoneKey(b.phone));
          if (b.email) mails.add(b.email);
          if (b.wieder) mails.add(b.wieder.email);
          mehr = true;
        }
      for (const w of vor)
        if (
          !erinnerungen.has(w) &&
          (mails.has(w.email) ||
            (w.aus && [...mails].some(e => kennungen.get(e) === w.aus)) ||
            (w.wer && [...tel].some(t => kennungen.get(t) === w.wer)) ||
            (w.stamm && tel.has(T.phoneKey(w.phone))) ||
            [...da].some(b => b.id === w.termin))
        ) {
          erinnerungen.add(w);
          if (w.email) mails.add(w.email);
          mehr = true;
        }
    }
    return { phone, email, tel, mails, termine: alle.filter(b => da.has(b)), erinnerungen: [...erinnerungen] };
  }
  // Unscharfe Suche nach Name, Nummer oder E-Mail. Sie schlägt nur Kunden vor. Gelöscht wird immer über die genauen Angaben des gewählten Kunden.
  kundeFinden(x, c, kennungen) {
    const q = str(x.q, 120),
      wert = y => globalThis.Suche.treffer(q, y),
      liste = [],
      da = new Set(),
      nummern = new Set();
    must(q.length >= 2, 'Bitte tipp mindestens zwei Zeichen ein.');
    const gut = l =>
      l
        .map(y => [wert(y), y])
        .filter(([w]) => w < 9)
        .sort((a, b) => a[0] - b[0] || (b[1].d || '').localeCompare(a[1].d || ''));
    const dazu = (w, wer, y) => {
        const s = this.spuren(wer, kennungen);
        for (const r of [...s.termine, ...s.erinnerungen]) da.add(r.id);
        for (const t of s.tel) nummern.add(t);
        const zuletzt = s.termine.at(-1),
          name = y.name || zuletzt?.name || '';
        liste.push({
          wer,
          name,
          phone: y.phone || zuletzt?.phone || '',
          email: [y.email].flat().find(Boolean) || [...s.mails][0] || '',
          namen: [...new Set(s.termine.map(b => b.name))].filter(n => n !== name).slice(0, 3),
          anzahl: s.termine.length,
          letzter: zuletzt?.d,
          erinnerung: s.erinnerungen.some(w => w.email),
          gewohnt: s.erinnerungen.some(w => w.zeiten && !w.stamm),
          stamm: s.erinnerungen.some(w => w.stamm),
          gesperrt: c.sperrliste.some(z => s.tel.has(z.phone)),
          genau: w === 0,
        });
      },
      voll = () => liste.length >= 12;
    let mehr = false;
    const nimm = (l, schon, wer) => {
      for (const [w, y] of l) {
        if (schon(y)) continue;
        if (voll()) {
          mehr = true;
          return;
        }
        dazu(w, wer(y), y);
      }
    };
    nimm(
      gut(
        this.rows("st <> 'hold'")
          .filter(b => b.src !== 'priv')
          .map(b => ({ id: b.id, d: b.d, name: b.name, phone: b.phone, email: [b.email, b.wieder?.email] })),
      ),
      y => da.has(y.id),
      y => ({ id: y.id }),
    );
    nimm(
      gut(this.stammleute().map(k => ({ id: k.id, d: k.war?.d, name: k.name, phone: k.phone }))),
      y => da.has(y.id),
      y => ({ phone: y.phone }),
    );
    nimm(
      gut(this.vorgemerkt().map(w => ({ id: w.id, d: w.d, email: w.email }))),
      y => da.has(y.id),
      y => ({ email: y.email }),
    );
    nimm(
      gut(c.sperrliste.map(s => ({ name: s.name, phone: s.phone }))),
      y => nummern.has(y.phone),
      y => ({ phone: y.phone }),
    );
    // Übliche Zeiten haben nur Kennungen, die findet nur die genaue Nummer oder E-Mail
    const qm = q.toLowerCase(),
      k = isMail(qm) ? { email: qm } : T.phoneOk(q) ? { phone: q } : null,
      z = k && kennungen.get(k.email || T.phoneKey(q));
    if (z)
      nimm(
        this.gewohnte()
          .filter(g => [g.wer, g.aus].includes(z))
          .map(g => [0, { id: g.id, ...k }]),
        y => da.has(y.id),
        () => k,
      );
    return { treffer: liste.sort((a, b) => b.genau - a.genau), mehr };
  }
  // Solange zu einem kommenden Termin Geld offen ist, muss er zuerst abgesagt werden. Sonst wüsste niemand mehr, wem es gehört.
  geldOffen(b) {
    return b.st === 'pay'
      ? 'zahlt'
      : b.pay && ['ok', 'vor'].includes(b.st) && T.toMs(b.d, b.s) > Date.now()
        ? 'anzahlung'
        : undefined;
  }
  spurenZeigen(x, c, kennungen) {
    const { tel, termine, erinnerungen } = this.spuren(x, kennungen),
      offen = code =>
        code && this.sql.exec('SELECT 1 FROM gutscheine WHERE code = ? AND benutzt IS NULL', code).toArray().length
          ? code
          : undefined;
    return {
      termine: termine.map(b => ({
        id: b.id,
        d: b.d,
        s: b.s,
        st: b.st,
        name: b.name,
        phone: b.phone,
        email: b.email,
        sname: b.sname,
        kommt: T.active(b) && T.toMs(b.d, b.s) > Date.now(),
        bezahlt: !!b.pay,
        geld: this.geldOffen(b),
        code: offen(b.end?.code || b.gut?.code),
      })),
      erinnerungen: erinnerungen.map(w => ({
        id: w.id,
        termin: w.termin,
        email: w.email,
        d: w.stamm ? w.war?.d : w.d,
        ...(w.stamm
          ? {
              stamm: true,
              name: w.name,
              je: Object.entries(w.je || {}).map(([svc, x]) => ({
                sname: T.svc(svc)?.name || svc,
                d: x.d,
                takt: x.takt,
              })),
            }
          : {}),
        zeiten: w.zeiten && T.gewohnheit(w.zeiten).map(g => [g.wd, g.s]),
        sname: T.svc(w.svc)?.name || '',
      })),
      sperren: c.sperrliste.filter(s => tel.has(s.phone)),
    };
  }
  // ids: was weg soll, gesehen: was die Vorschau gezeigt hat. Kam inzwischen etwas dazu, wird nichts gelöscht.
  // Zahlungsbelege und offene Rückzahlungen bleiben, darin stehen keine Namen. Neue Tabellen mit Kundendaten gehören auch hierher und in die Vorschau.
  kundeLoeschen(x, c, kennungen) {
    const { phone, tel, termine, erinnerungen } = this.spuren(x, kennungen),
      alle = [...termine, ...erinnerungen],
      liste = l => (Array.isArray(l) ? l.map(String) : []),
      ids = new Set(liste(x.ids)),
      gesehen = new Set(liste(x.gesehen)),
      weg = termine.filter(b => ids.has(b.id)),
      mailWeg = erinnerungen.filter(w => ids.has(w.id));
    must(
      gesehen.size === alle.length && alle.every(b => gesehen.has(b.id)) && weg.length + mailWeg.length === ids.size,
      'Inzwischen hat sich etwas geändert. Es ist nichts gelöscht, bitte sieh noch einmal nach.',
      409,
    );
    must(
      !weg.some(b => this.geldOffen(b)),
      'Zu einem kommenden Termin gibt es eine Anzahlung. Sag ihn zuerst ab, dann kannst du löschen.',
      409,
    );
    const nummern = new Set([
        ...(phone ? [T.phoneKey(phone)] : []),
        ...weg.filter(b => b.phone).map(b => T.phoneKey(b.phone)),
      ]),
      betroffen = c.sperrliste.filter(s => tel.has(s.phone) && nummern.has(s.phone));
    must(weg.length || mailWeg.length || betroffen.length, 'Es ist nichts zum Löschen ausgewählt.');
    for (const b of weg) {
      this.sql.exec("DELETE FROM ausgang WHERE termin = ? AND art <> 'refund'", b.id);
      this.sql.exec('DELETE FROM bremse WHERE k = ?', 'wahl:' + b.id);
      this.drop(b.id);
    }
    for (const w of mailWeg) {
      this.sql.exec('DELETE FROM ausgang WHERE termin = ?', w.id);
      this.sql.exec('DELETE FROM wieder WHERE id = ?', w.id);
      this.ungewohnt(w.id);
      this.stammWeg(w.id);
    }
    // Eine Sperre bleibt nur als Nummer, außer der Betrieb hebt sie gleich mit auf
    if (betroffen.length)
      this.setCfg({
        ...c,
        sperrliste:
          x.entsperren === true
            ? c.sperrliste.filter(s => !betroffen.includes(s))
            : c.sperrliste.map(s => (betroffen.includes(s) ? { ...s, name: '', grund: '' } : s)),
      });
    this.back = null; // sonst käme der Kunde über „Rückgängig“ zurück
    return { anzahl: weg.length };
  }

  /* ---------- Anzahlung über Stripe ---------- */
  async checkPay(b) {
    await this.settle(await D.stripe(this.env, await this.secret('stripe'), 'GET', '/checkout/sessions/' + b.sid));
  }
  async expirePay(b) {
    if (!b.sid) {
      // Absturz zwischen Eintragen und Zahlungsseite: ohne Seite kann niemand zahlen
      if (Date.now() - b.created > 2 * MIN) {
        this.drop(b.id);
        this.push();
      }
      return;
    }
    const key = await this.secret('stripe');
    const s = await D.stripe(this.env, key, 'POST', `/checkout/sessions/${b.sid}/expire`, {}).catch(() =>
      D.stripe(this.env, key, 'GET', '/checkout/sessions/' + b.sid),
    );
    await this.settle(s);
  }
  async settle(s) {
    const b = this.byId(s.metadata?.termin || s.client_reference_id);
    if (s.payment_status === 'paid') {
      const neu =
        this.sql.exec(
          'INSERT OR IGNORE INTO zahlungen (sid, zeit, betrag, art, termin) VALUES (?, ?, ?, ?, ?)',
          s.id,
          Date.now(),
          Math.round(s.amount_total / 100),
          'anzahlung',
          b?.id || null,
        ).rowsWritten > 0;
      if (b?.st === 'pay') {
        const x = this.save({ ...b, st: 'ok', until: null, pay: 'card', pi: s.payment_intent, url: '' });
        this.notify(x, 'steht');
        await this.changed();
      } else if (neu) {
        this.queue('refund', b?.id || null, { pi: s.payment_intent, amount: Math.round(s.amount_total / 100) });
        await this.changed();
      } // Termin gibt es nicht mehr: Geld zurück
    } else if (b?.st === 'pay') {
      if (s.status === 'expired') {
        this.drop(b.id);
        await this.changed();
      } else if (s.status === 'complete') {
        this.save({ ...b, until: Date.now() + 30 * MIN });
        await this.wake();
      } // Überweisung läuft noch
    }
  }
  async stripeHook(req) {
    const secret = await this.secret('stripeHook'),
      raw = await req.text();
    this.begin();
    const ev = secret && raw.length < 200000 && (await D.stripeEvent(secret, req.headers.get('Stripe-Signature'), raw));
    if (!ev) return json({ error: 'Ungültige Signatur.' }, 400);
    const s = ev.data?.object;
    if (ev.type === 'checkout.session.async_payment_failed') {
      const b = this.byId(s.metadata?.termin);
      if (b?.st === 'pay') {
        this.drop(b.id);
        await this.changed();
      }
    } else if (ev.type.startsWith('checkout.session.')) await this.settle(s);
    return json({ ok: true });
  }

  /* ---------- Zugang zur Verwaltung ---------- */
  async session(req) {
    // Ältere Versionen haben dem Namen etwas vorangestellt. Wer damit angemeldet ist, bleibt es.
    const k = req.headers.get('Cookie') || '',
      t = (k.match(/(?:^|;\s*)sitzung=([\w-]{20,60})/) || k.match(/(?:^|;\s*)[a-z]+_sitzung=([\w-]{20,60})/))?.[1];
    if (!t) return null;
    const h = await K.sha(t);
    return (
      this.sql.exec('SELECT hash FROM sitzungen WHERE hash = ? AND bis > ?', h, Date.now()).toArray()[0]?.hash || null
    );
  }
  async signIn() {
    const t = K.random(32);
    this.sql.exec('INSERT INTO sitzungen (hash, bis) VALUES (?, ?)', await K.sha(t), Date.now() + SESSION);
    return json({ ok: true }, 200, {
      'Set-Cookie': `sitzung=${t}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION / 1000}`,
    });
  }
  // Erster Start oder vergessenes Passwort: nur mit dem Code, den das Einrichtungsskript anzeigt. Jeder Code gilt einmal.
  async start(x, req) {
    must(this.limit('start:' + (await this.who(req)), 10, HOUR), 'Zu viele Versuche. Bitte warte eine Stunde.', 429);
    const want = this.env.SETUP_CODE || '',
      used = this.get('codeBenutzt'),
      h = await K.sha('code:' + want);
    must(
      want.length >= 16 && used !== h && (await K.same(str(x.code, 80), want)),
      'Dieser Einrichtungslink gilt nicht mehr. Lass dir von Claude Code einen neuen geben.',
      403,
    );
    const pw = String(x.password ?? '');
    must(pw.length >= 10 && pw.length <= 200, 'Das Passwort braucht mindestens 10 Zeichen.');
    const p = await K.hashPassword(pw, this.env.APP_SECRET);
    must(this.get('codeBenutzt') !== h, 'Dieser Einrichtungslink gilt nicht mehr.', 403);
    this.set('passwort', p);
    this.set('codeBenutzt', h);
    this.sql.exec('DELETE FROM sitzungen');
    return this.signIn();
  }
  async login(x, req) {
    const k = 'login:' + (await this.who(req)),
      p = this.get('passwort');
    must(this.limit(k, 8, 15 * MIN), 'Zu viele Versuche. Bitte warte eine Viertelstunde.', 429);
    must(
      p && (await K.checkPassword(String(x.password ?? '').slice(0, 200), this.env.APP_SECRET, p)),
      'Das Passwort stimmt nicht.',
      401,
    );
    this.sql.exec('DELETE FROM bremse WHERE k = ?', k);
    return this.signIn();
  }
  async verwaltung(origin) {
    if (this.env.HOST) origin = 'https://' + this.env.HOST; // nach einem Umzug gilt die neue Adresse, auch in alten Fenstern
    let c = this.cfg();
    const n = this.now();
    // Die Adresse, unter der der Betrieb die App öffnet, steht in allen Links an Kunden. Eine eigene Domain gewinnt gegen workers.dev.
    if (c.base !== origin && (!c.base || !origin.endsWith('.workers.dev'))) {
      c = { ...c, base: origin };
      this.setCfg(c);
    }
    if (!this.get('abo')) this.setAbo(K.random(24));
    const { mail, wa, bot, ...rest } = c,
      offen = Object.fromEntries(this.kiOffen(c).map(x => [x.code, x.keys])),
      ki = this.get('kiStand');
    this.ctx.waitUntil(this.uebersetze()); // nach einem Update gleich nachholen, was fehlt
    return {
      ts: Date.now(),
      version: VERSION,
      cfg: { ...rest, mail, wa, bot },
      has: Object.fromEntries(SECRETS.map(k => [k, this.has(k)])),
      sprachen: this.sprachen(c),
      luecken: Object.fromEntries(
        c.sprachen.an
          .filter(x => x !== c.sprachen.std)
          .map(x => [x, this.paket(x, c).fehlt.filter(k => ki || !offen[x]?.includes(k)).length]),
      ),
      ki: { offen: Object.values(offen).flat().length, grund: ki?.grund || null },
      sv: this.get('sv', 0),
      on: {
        mail: this.mailOn(c),
        wa: this.waOn(c),
        waFrei: this.waFrei(c),
        waNeu: this.waOn(c) && this.waFrei(c).length < WA_KINDS.length,
        dep: this.depOn(c),
      },
      probe: this.get('mailProbe')?.st && { st: this.get('mailProbe').st, grund: this.get('mailProbe').grund },
      abo: `${c.base}/kalender/${this.aboSchluessel()}.ics`,
      rows: this.rows('d >= ?', T.add(n.d, -KEEP_DAYS)).map(({ consent, ip, sid, pi, url, ...b }) => b),
      offen: this.sql.exec("SELECT COUNT(*) n FROM ausgang WHERE art = 'refund'").one().n,
      gesichert: this.get('gesichert'),
      leer: this.leer(),
      stamm: this.stammleute(),
      beiseite: this.get('beiseite', []).map(({ satz, am, termine }) => ({
        satz,
        am,
        termine,
        bis: am + BEISEITE_TAGE * DAY,
      })),
    };
  }
  async abo(p) {
    const t = p.match(/^\/kalender\/([\w-]{20,60})\.ics$/)?.[1],
      want = this.aboSchluessel();
    if (!t || !want || !(await K.same(t, want))) return new Response('Nicht gefunden', { status: 404 });
    const c = this.begin();
    return new Response(
      aboDatei(
        kennung(this.env),
        this.rows('d >= ?', T.add(this.now().d, -KEEP_DAYS)).filter(b => ['ok', 'done', 'req', 'vor'].includes(b.st)),
        c.away,
        c.salon.name,
        c.aboNeutral,
      ),
      { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store' } },
    );
  }

  /* ---------- Was der Betrieb tun kann ---------- */
  snap(...rows) {
    this.back = { id: K.random(6), rows };
    return this.back.id;
  } // [vorher] zum Rückgängigmachen, { id, neu } für neue Einträge
  async op(x, session) {
    const c = this.cfg(),
      now = this.now(),
      rows = this.active(now),
      id = x.id && String(x.id);
    let b = id ? this.byId(id) : null,
      undo = null,
      out = {};
    const need = (...st) =>
      must(
        b && (!st.length || st.includes(b.st)),
        'Diesen Termin gibt es so nicht mehr. Die Ansicht ist jetzt wieder aktuell.',
        409,
      );
    const gemerkt = () => {
      const k = this.stammleute().find(k => k.id === x.stamm);
      must(k, 'Diese Zeiten sind nicht mehr gemerkt.', 409);
      return k;
    };
    const free = (d, s, dur, skip, rs = rows) => {
      must(isDay(d) && isMin(s, 1), 'Diese Zeit gibt es nicht.');
      must(T.isFree(rs, d, s, dur, now, 0, skip), 'Diese Zeit ist inzwischen belegt.', 409);
    };
    const auto = (b, kind) => this.kanal(b, kind, c) || b.pay === 'card';
    // Absagen: alte Zeit sperren oder eine frühere Sperre an die neue Zeit anpassen. Gibt zurück, was Rückgängig dafür braucht.
    const alteZeit = (neu, will) => {
        const vor = b.st === 'vor',
          da = vor && b.sperre && rows.find(r => r.id === b.sperre),
          z = da ? [b, da] : [b];
        if (da) this.drop(da.id);
        const r = (vor ? da : will) && this.sperren(vor ? b.alt : { d: b.d, s: b.s }, T.span(b), neu);
        return { id: r?.id || null, z: r ? [{ id: r.id, neu: true }, ...z] : z };
      },
      ohne = () => rows.filter(r => r.id !== b.id && r.id !== b.sperre),
      nochVor = () => must(b.st !== 'ok' || T.toMs(b.d, b.s) > Date.now(), 'Dieser Termin hat schon begonnen.', 409);
    const laenge = n => {
      must(
        Number.isInteger(n) && n >= 5 && n <= 1440 && n % 5 === 0,
        'Bitte prüf die Dauer. Sie geht in Schritten von 5 Minuten.',
      );
      return n;
    };
    switch (x.op) {
      case 'add': {
        const phone = str(x.phone, 30),
          name = str(x.name, 60) || 'Telefonkunde',
          svc = T.svc(x.svc);
        must(svc, 'Bitte wähl ein Angebot.');
        must(!phone || T.phoneOk(phone), 'Bitte prüf die Handynummer.');
        const dur = x.dur ? laenge(x.dur) : svc.dur,
          plan = x.dur ? T.planen(dur) + svc.puf : svc.plan;
        free(x.d, x.s, plan);
        b = this.save({
          id: 'b' + K.random(9),
          token: K.random(),
          d: x.d,
          s: x.s,
          ...this.dienst(svc),
          dur,
          plan,
          ...(svc.ort === 'kunde' && x.adr ? { adr: str(x.adr, 160) } : {}),
          ...(x.notiz ? { notiz: str(x.notiz, 300) } : {}),
          name,
          phone,
          email: '',
          lang: c.sprachen.an.includes(x.lang) ? x.lang : c.sprachen.std,
          via: 'wa',
          src: 'tel',
          st: 'ok',
          created: Date.now(),
          msg: {},
          pay: null,
          amount: 0,
        });
        if (!phone || T.mobil(phone)) this.notify(b, 'steht');
        else this.save({ ...b, msg: { steht: 'weg' } }); // ans Festnetz geht keine Nachricht
        out.id = b.id;
        if (!auto(b, 'steht')) undo = this.snap({ id: b.id, neu: true });
        break;
      }
      // Eigene Zeit: frei wählbar, auch außerhalb der Öffnung, an mehreren Tagen oder wiederholt. Bestehende Termine bleiben stehen.
      case 'block': {
        const from = x.from,
          to = b ? from : x.to || from,
          dauer = x.e - x.s,
          wdh = b ? 0 : x.wdh || 0;
        must(
          isDay(from) && isDay(to) && from >= now.d && from <= to && T.diff(from, to) < 60 && T.diff(now.d, from) < 400,
          'Bitte prüf den Tag.',
        );
        must(
          Number.isInteger(x.s) &&
            Number.isInteger(x.e) &&
            x.s >= 0 &&
            x.e <= 1440 &&
            dauer >= 5 &&
            (from > now.d || x.e > now.m),
          'Bitte prüf die Uhrzeit.',
        );
        must([0, 1, 2, 4].includes(wdh) && (!wdh || [3, 6, 12].includes(x.monate)), 'Bitte prüf die Wiederholung.');
        const daten = {
          s: x.s,
          dur: dauer,
          name: str(x.titel, 60) || 'Privat',
          voll: c.plaetze > 1 && x.voll === true,
        };
        if (b) {
          need('ok');
          must(b.src === 'priv', 'Das ist ein Kundentermin.');
          undo = this.snap(b);
          this.save({ ...b, ...daten, d: from, seq: (b.seq || 0) + 1 });
          break;
        }
        const tage = new Set();
        for (let d = from; d <= to; d = T.add(d, 1))
          if (from === to || T.OPEN[T.wd(d)])
            for (let w = 0; w <= (wdh ? x.monate * 30.5 : 0); w += wdh * 7 || 1) tage.add(T.add(d, w));
        must(tage.size, 'In diesen Tagen ist ohnehin zu.');
        must(tage.size <= 160, 'Das sind zu viele Tage auf einmal. Bitte teil sie auf.');
        const serie = tage.size > 1 ? 's' + K.random(6) : undefined,
          neu = [...tage].map(d =>
            this.save({
              id: 'b' + K.random(9),
              d,
              ...daten,
              ...(serie ? { serie } : {}),
              svc: null,
              sname: 'Privat',
              phone: '',
              src: 'priv',
              st: 'ok',
              created: Date.now(),
              msg: {},
            }),
          );
        out.anzahl = neu.length;
        undo = this.snap(...neu.map(r => ({ id: r.id, neu: true })));
        break;
      }
      case 'blockWeg': {
        need('ok');
        must(b.src === 'priv', 'Das ist ein Kundentermin.');
        const l = x.alle && b.serie ? rows.filter(r => r.serie === b.serie && r.st === 'ok' && r.d >= b.d) : [b];
        undo = this.snap(...l);
        for (const r of l) this.save({ ...r, st: 'off' });
        break;
      }
      // tel: am Telefon mit dem Kunden geklärt, weil der Betrieb absagen muss
      case 'move': {
        need('ok', 'vor');
        free(x.d, x.s, T.span(b), null, ohne());
        const vor = b.st === 'vor',
          frei = !auto(b, vor ? 'steht' : 'verschoben'),
          alt = vor || (x.tel && b.src !== 'priv') ? alteZeit(x, x.sperren === true) : { z: [b] };
        if (frei) undo = this.snap(...alt.z);
        if (vor) {
          b = this.fest(b, x.d, x.s, '', false);
          if (x.tel && !auto(b, 'steht')) this.geklaert(b);
          break;
        }
        b = this.move(b, x.d, x.s);
        if (x.tel && this.knapp(x.d, x.s)) b = this.save({ ...b, kulant: true });
        if (b.src === 'priv') break;
        if (b.msg.steht === 'offen') {
          const { steht, ...msg } = b.msg;
          b = { ...b, msg };
        } // die neue Zeit genügt, zwei Nachrichten braucht niemand
        this.notify(b, 'verschoben');
        if (x.tel && !auto(b, 'verschoben')) this.geklaert(b);
        break;
      }
      // Neue Dauer, der Beginn bleibt. Kürzer geht es nur zurück, höchstens bis zur gebuchten Dauer. Belegte Zeit ist immer tabu, Pause und Feierabend gehen mit trotzdem.
      case 'dauer': {
        need('ok');
        must(b.src !== 'priv', 'Das ist deine eigene Zeit.');
        must(b.d >= now.d, 'Dieser Termin ist schon vorbei.', 409);
        const dur = laenge(x.dur),
          dur0 = b.dur0 ?? b.dur;
        must(dur !== b.dur, 'So lange dauert der Termin schon.', 409);
        must(dur >= dur0, 'Kürzer als gebucht geht nicht.');
        const v = T.dehnen(rows, b, dur),
          wer = v.wer.map(r => (r.st === 'hold' ? 'jemand bucht gerade online' : r.name)).join(', ');
        must(
          v.passt,
          wer
            ? `Ab ${T.hm(v.frei)} Uhr ist belegt: ${wer}. Es ist nichts geändert.`
            : 'So lange geht es an diesem Tag nicht.',
          409,
        );
        must(
          !v.zu || x.trotzdem === true,
          v.zu === 'pause' ? 'Das reicht in deine Pause.' : 'Das reicht über deine Öffnungszeit hinaus.',
          409,
          { zu: v.zu },
        );
        // Hat der Betrieb die letzte Änderung noch nicht geschrieben, rechnet der Kunde noch mit der Dauer davor
        const kommt = T.toMs(b.d, b.s) > Date.now(),
          offen = b.msg?.laenger === 'offen',
          bisher = offen ? b.bisher : b.dur,
          { laenger, ...msg } = b.msg || {};
        if (!kommt || !auto(b, 'laenger')) undo = this.snap(b);
        b = this.save({ ...b, dur, dur0, plan: v.plan, bisher, msg, seq: (b.seq || 0) + 1 });
        if (kommt && dur !== bisher) this.notify(b, 'laenger');
        break; // läuft der Termin schon, ist der Kunde da
      }
      // Absagen und gleich eine neue Zeit freihalten, oder einen offenen Vorschlag ändern
      case 'vorschlag': {
        need('ok', 'vor');
        must(b.src !== 'priv', 'Das ist deine eigene Zeit.');
        nochVor();
        const selbst = !this.kanal(b, 'vorschlag', c),
          bis = T.frist(Date.now(), x.d, x.s);
        must(!selbst || b.phone, 'Ohne Handynummer geht das nur am Telefon.');
        must(x.d !== b.d || x.s !== b.s, 'Das ist die bisherige Zeit.');
        free(x.d, x.s, T.span(b), null, ohne());
        must(bis, 'So kurzfristig geht das nur am Telefon.');
        const vor = b.st === 'vor',
          alt = vor ? b.alt : { d: b.d, s: b.s },
          { id: sperre, z } = alteZeit(x, x.sperren !== false);
        // Von Hand geschickt, zählt die Frist erst, wenn WhatsApp geöffnet wurde. Bis dahin bleibt die Zeit bis kurz vorher frei gehalten.
        b = this.save({
          ...b,
          st: 'vor',
          d: x.d,
          s: x.s,
          alt,
          sperre,
          runde: (b.runde || 0) + !vor,
          until: selbst ? T.toMs(x.d, x.s) - 3 * HOUR : bis,
          seq: (b.seq || 0) + 1,
          wait: false,
          news: '',
          err: '',
          extra: '',
          msg: {},
        });
        this.notify(b, 'vorschlag');
        if (selbst) undo = this.snap(...z);
        break;
      }
      // ohne: schon am Telefon geklärt, der Kunde bekommt keine Bestätigung
      case 'confirm':
        need('req');
        if (x.ohne === true || !auto(b, 'steht')) undo = this.snap(b);
        b = this.save({
          ...b,
          st: 'ok',
          until: null,
          news: '',
          ...(x.ohne === true ? { msg: { ...b.msg, steht: 'weg' } } : {}),
        });
        if (x.ohne !== true) this.notify(b, 'steht');
        break;
      case 'cancel': {
        need('ok', 'req', 'vor');
        nochVor();
        const frei = !auto(b, b.st === 'req' ? 'abgelehnt' : 'absage') && !b.pay,
          z = b.st === 'ok' && x.sperren === true ? alteZeit(null, true).z : [b];
        if (frei) undo = this.snap(...z);
        this.cancel(b, 'money', 'betrieb');
        break;
      }
      case 'done':
        need('ok');
        undo = this.snap(b);
        this.save({ ...b, st: 'done' });
        break;
      case 'noshow':
        need('ok');
        undo = this.snap(b);
        this.save({ ...b, st: 'no' });
        break;
      // how: weg (nicht nötig), offen (doch nicht gesendet, kommt wieder in die Liste), sonst geöffnet
      case 'mark':
        need();
        must(b.msg?.[x.kind], 'Diese Nachricht gibt es nicht.');
        undo = this.snap(b);
        if (x.how === 'offen') {
          this.save({
            ...b,
            msg: { ...b.msg, [x.kind]: 'offen' },
            ...(x.kind === 'vorschlag' && b.st === 'vor' ? { until: T.toMs(b.d, b.s) - 3 * HOUR } : {}),
          });
          break;
        }
        if (x.kind === 'vorschlag') {
          // die Frist, die im Text steht
          need('vor');
          const max = T.frist(Date.now(), b.d, b.s);
          must(max || x.how === 'weg', 'Dafür ist es zu knapp. Ruf bitte an.', 409);
          if (max) b.until = Number.isInteger(x.bis) && x.bis > Date.now() ? Math.min(x.bis, max) : max;
        }
        if (x.how === 'weg' && GEKLAERT.includes(x.kind)) {
          this.geklaert({ ...b, msg: { ...b.msg, [x.kind]: 'weg' } });
          break;
        }
        this.save({ ...b, msg: { ...b.msg, [x.kind]: x.how === 'weg' ? 'weg' : 'auf' }, err: '' });
        break;
      case 'seen':
        need();
        this.save({ ...b, news: '', err: '' });
        break;
      case 'lang':
        need();
        must(c.sprachen.an.includes(x.lang), 'Diese Sprache ist nicht aktiv.');
        this.save({ ...b, lang: x.lang });
        break;
      // Adresse nachtragen, zum Beispiel am Telefon erfragt. Ab dann gehen Nachrichten per E-Mail raus, wenn das eingerichtet ist.
      case 'email': {
        need('req', 'ok', 'vor');
        must(b.src !== 'priv', 'Das ist deine eigene Zeit.');
        const email = str(x.email, 120).toLowerCase();
        must(isMail(email), 'Bitte prüf die E-Mail-Adresse.');
        undo = this.snap(b);
        const { mailTot, ...r } = b;
        this.save({ ...r, email });
        break;
      }
      case 'notiz':
        need();
        this.save({ ...b, notiz: str(x.notiz, 300) });
        break;
      // Der Kunde hat zugestimmt, dass seine Zeiten länger bekannt bleiben, oder er möchte es nicht mehr
      case 'merken': {
        need();
        must(b.src !== 'priv', 'Das ist deine eigene Zeit.');
        must(
          b.phone && T.phoneOk(b.phone) && b.name && b.name !== 'Telefonkunde',
          'Dafür braucht es Name und Handynummer.',
        );
        if (!this.stammVon(b))
          this.legeStamm({
            id: 'k' + K.random(9),
            name: b.name,
            phone: b.phone,
            lang: b.lang,
            seit: now.d,
            v: 2,
            war: null,
            zeiten: [],
            je: {},
          });
        break;
      }
      // Neues Ja eines Kunden, der noch nach der alten Regel zugestimmt hat
      case 'merkenNeu': {
        const k = gemerkt();
        if (k.v !== 2)
          this.legeStamm({ ...k, v: 2, seit: now.d, je: k.war ? { [k.war.svc]: { d: k.war.d, s: k.war.s } } : {} });
        break;
      }
      // Vereinbarter Rhythmus für ein Angebot. Ohne takt gilt wieder der des Angebots.
      case 'stammTakt': {
        const k = gemerkt();
        must(k.v === 2, 'Dafür braucht es ein neues Ja des Kunden.');
        must(T.svc(x.svc), 'Dieses Angebot gibt es nicht.');
        must(!x.takt || T.rhythmusOk(x.takt), 'Bitte prüf den Rhythmus.');
        const { takt, ...rest } = k.je?.[x.svc] || {},
          je = { ...k.je, [x.svc]: x.takt ? { ...rest, takt: { n: x.takt.n, e: x.takt.e } } : rest };
        if (!Object.keys(je[x.svc]).length) delete je[x.svc];
        this.legeStamm({ ...k, je });
        break;
      }
      case 'merkenWeg':
        this.stammWeg(str(x.stamm, 40));
        break;
      // Beginn oder Ende an den Concierge gemeldet. Die App öffnet WhatsApp oder SMS nur, gesendet wird dort von Hand.
      case 'concierge': {
        need('ok', 'done', 'no');
        must(b.src !== 'priv', 'Das ist deine eigene Zeit.');
        must(['beginn', 'ende'].includes(x.was), 'Ungültig.');
        must(x.was === 'beginn' || b.concierge?.beginn, 'Der Beginn ist noch nicht gemeldet.', 409);
        undo = this.snap(b);
        b = this.save({ ...b, concierge: { ...(x.was === 'ende' ? b.concierge : {}), [x.was]: Date.now() } });
        break;
      }
      // Gesperrte Nummern können online weder buchen noch verschieben. Bestehende Termine bleiben, bis der Betrieb sie absagt.
      case 'sperren': {
        const phone = T.phoneKey(String(b ? b.phone || '' : x.phone || ''));
        must(T.phoneOk(phone), 'Bitte prüf die Handynummer.');
        must(c.sperrliste.length < 500, 'Mehr als 500 Sperren gehen nicht.');
        this.setCfg({
          ...c,
          sperrliste: [
            { phone, name: b ? b.name : str(x.name, 60), grund: str(x.grund, 120), seit: now.d },
            ...c.sperrliste.filter(s => s.phone !== phone),
          ],
        });
        break;
      }
      case 'entsperren':
        this.setCfg({ ...c, sperrliste: c.sperrliste.filter(s => s.phone !== x.phone) });
        break;
      case 'kundeFinden': {
        const k = await this.kennungen(x);
        return json({ ok: true, ...this.kundeFinden(x, this.cfg(), k) });
      }
      case 'kundeSuche': {
        const k = await this.kennungen(x);
        return json({ ok: true, ...this.spurenZeigen(x, this.cfg(), k) });
      }
      case 'kundeLoeschen': {
        const k = await this.kennungen(x);
        Object.assign(out, this.kundeLoeschen(x, this.cfg(), k));
        break;
      }
      // Daten eines verlorenen Schlüssels: mit dem gefundenen zurückholen oder endgültig löschen
      case 'alteDaten':
        must(this.limit('schluessel', 30, 15 * MIN), 'Zu viele Versuche. Bitte warte eine Viertelstunde.', 429);
        Object.assign(out, this.zurueckholen(str(x.schluessel, 80)));
        this.back = null;
        break;
      case 'alteDatenWeg':
        must(
          this.get('beiseite', []).some(s => s.satz === x.satz),
          'Diese Daten gibt es nicht mehr.',
          409,
        );
        must(str(x.wort, 20).toUpperCase() === 'LÖSCHEN', 'Bitte tipp das Wort genau so ein.');
        this.beiseiteWeg(x.satz);
        break;
      case 'undo': {
        const u = this.back;
        must(u && u.id === x.undo, 'Das lässt sich nicht mehr rückgängig machen.', 409);
        for (const r of u.rows) {
          if (r.neu) {
            this.drop(r.id);
            continue;
          }
          must(
            r.src === 'priv' ||
              !T.active(r) ||
              r.d < now.d ||
              !T.busy(this.active(now), r.d, r.id).some(([a, e]) => a < r.s + T.span(r) && e > r.s),
            'Die alte Zeit ist inzwischen vergeben.',
            409,
          );
          this.save(r.st === 'req' ? { ...r, until: Math.max(r.until || 0, Date.now() + 15 * MIN) } : r); // eine Anfrage läuft nicht im selben Moment ab
        }
        if (u.tage) this.setCfg({ ...c, tage: u.tage });
        this.back = null;
        break;
      }
      case 'away': {
        must(isDay(x.from) && isDay(x.to) && x.from <= x.to && T.diff(x.from, x.to) < 400, 'Bitte prüf die Tage.');
        this.setCfg({
          ...c,
          away: [
            ...c.away,
            { id: 'a' + K.random(6), from: x.from, to: x.to, note: str(x.note, 40) || 'Geschlossen' },
          ].sort((a, b) => (a.from < b.from ? -1 : 1)),
        });
        break;
      }
      case 'awayDel':
        this.setCfg({ ...c, away: c.away.filter(a => a.id !== x.away) });
        break;
      // Buchungsprofil für einen Tag oder eine Woche. Ohne profil gilt dort wieder der Standard.
      case 'profil': {
        must(
          isDay(x.from) &&
            isDay(x.to) &&
            x.from <= x.to &&
            x.to >= now.d &&
            T.diff(x.from, x.to) < 62 &&
            T.diff(now.d, x.to) < 400,
          'Bitte prüf die Tage.',
        );
        must(!x.profil || c.profile.some(p => p.id === x.profil), 'Dieses Profil gibt es nicht mehr.', 409);
        const tage = { ...c.tage };
        for (let d = x.from < now.d ? now.d : x.from; d <= x.to; d = T.add(d, 1))
          if (x.profil && x.profil !== c.std) tage[d] = x.profil;
          else delete tage[d];
        undo = this.snap();
        this.back.tage = c.tage;
        this.setCfg({ ...c, tage });
        break;
      }
      case 'cfg': {
        const bilder = {},
          n = this.patch(c, x.set || {}, bilder),
          eigene = this.veraltet(c, n, true);
        if (x.fragen && eigene.length) return json({ ok: true, frage: eigene });
        if (!x.behalten) this.veraltet(c, n);
        if (this.get('kiStand')?.grund === 'dienst') this.del('kiStand');
        this.setCfg(n);
        this.bilder(n, bilder);
        this.set('sv', this.get('sv', 0) + 1);
        break;
      }
      case 'branche': {
        const v = B.BRANCHEN.find(v => v.id === x.branche);
        must(v, 'Diese Vorlage gibt es nicht.');
        const n = {
          ...c,
          branche: v.id,
          services: v.services,
          felder: v.felder,
          open: v.open,
          plaetze: v.plaetze,
          slot: v.slot,
          sicher: 0,
          produkte: { an: false, liste: v.produkte },
          look: { ...c.look, icon: v.icon },
          salon: { ...c.salon, taetigkeit: v.taetigkeit, kammer: v.kammer },
          sprachen: { std: v.sprache, an: [v.sprache, ...c.sprachen.an.filter(s => !/^de/.test(s))] },
        };
        this.veraltet(c, n);
        this.setCfg(n);
        this.bilder(n);
        this.set('sv', this.get('sv', 0) + 1);
        break;
      }
      case 'logo': {
        if (!x.daten) {
          this.del('logo');
          this.setCfg({ ...c, look: { ...c.look, logo: 0 } });
          break;
        }
        this.set('logo', bildAus(x.daten, 400000));
        this.setCfg({ ...c, look: { ...c.look, logo: Date.now() } });
        break;
      }
      case 'foto': {
        // Titelbild oder Porträt für Designs mit eigenem Auftakt, ohne daten wird es gelöscht
        must(['titel', 'portrait'].includes(x.art), 'Ungültig.');
        if (x.daten) this.set(x.art, bildAus(x.daten, 400000));
        else this.del(x.art);
        this.setCfg({
          ...c,
          look: { ...c.look, [x.art]: x.daten ? Date.now() : 0, ...(x.art === 'titel' ? { titelPos: 50 } : {}) },
        });
        break;
      }
      // Sprachpaket einlesen. Mit probe wird nur geprüft und berichtet.
      case 'sprache': {
        const p = S.lies(str2(x.md, 200000)),
          q = S.pruefe(p, vorlage(c));
        must(!q.fehler.length, q.fehler.join(' '));
        const { code } = p.meta,
          gut = Object.fromEntries(
            Object.entries(p.texte)
              .filter(([k]) => !q.unbekannt.includes(k) && !q.falsch.includes(k))
              .map(([k, v]) => [k, str(v, 1200)]),
          );
        Object.assign(out, {
          code,
          name: p.meta.name,
          flagge: p.meta.flagge,
          da: !!(PAKETE[code] || this.eigen(code)),
          anzahl: Object.keys(gut).length,
          fehlt: q.fehlt,
          unbekannt: q.unbekannt,
          falsch: q.falsch,
        });
        if (x.probe) return json({ ok: true, ...out });
        must(this.eigen(code) || this.sprachen(c).length < 40, 'Mehr als 40 Sprachen gehen nicht.');
        const alt = { ...PAKETE[code]?.texte },
          neu = PAKETE[code] ? Object.fromEntries(Object.entries(gut).filter(([k, v]) => alt[k] !== v)) : gut;
        const e = this.eigen(code)?.texte || {},
          ki = this.kiTexte(code, c);
        for (const k in neu) if (!(k in e) && ki[k] === neu[k]) delete neu[k]; // was die KI geschrieben hat, wird durch Herunterladen und Einfügen nicht zu einem eigenen Text
        this.set('sprache:' + code, { meta: { code, name: str(p.meta.name, 40), flagge: p.meta.flagge }, texte: neu });
        this.set('sv', this.get('sv', 0) + 1);
        break;
      }
      case 'spracheText': {
        // einzelnen Text ändern, leer = zurück zum mitgelieferten
        const v = vorlage(c),
          m = this.sprachen(c).find(s => s.code === x.code);
        must(m && x.key in v, 'Diesen Text gibt es nicht.');
        const e = this.eigen(x.code) || {
            meta: { code: m.code, name: m.name, ...(/^de/.test(m.code) ? {} : { flagge: m.flagge }) },
            texte: {},
          },
          t = str(x.text, 1200);
        if (!t) delete e.texte[x.key];
        else {
          must(
            S.platzhalter(t) === S.platzhalter(v[x.key]),
            `Diese Platzhalter müssen im Text vorkommen: ${S.platzhalter(v[x.key]) || 'keine'}`,
          );
          e.texte[x.key] = t;
        }
        this.set('sprache:' + x.code, e);
        this.set('sv', this.get('sv', 0) + 1);
        break;
      }
      case 'kiJetzt': {
        // auf Wunsch gleich noch einmal, auch was die KI schon aufgegeben hatte
        must(
          this.limit('kiJetzt', 10, HOUR),
          'Das hast du gerade schon ein paar Mal versucht. Bitte warte eine Stunde.',
          429,
        );
        this.del('kiStand');
        for (const code of this.kiZiele(c))
          this.set('ki:' + code, Object.fromEntries(Object.entries(this.ki(code)).filter(([, v]) => v.text)));
        this.set('sv', this.get('sv', 0) + 1);
        break;
      }
      case 'spracheWeg': {
        must(PAKETE[x.code] || !c.sprachen.an.includes(x.code), 'Schalte die Sprache zuerst aus.');
        this.del('sprache:' + x.code);
        if (!PAKETE[x.code]) this.del('ki:' + x.code);
        this.set('sv', this.get('sv', 0) + 1);
        break;
      }
      case 'secret': {
        must(['resend', 'stripe', 'wa', 'bot', 'resendHook'].includes(x.name), 'Unbekannter Schlüssel.');
        const v = str(x.value, 600),
          next = { ...c };
        if (x.name === 'resend') next.mail = { ...c.mail, ok: false };
        if (x.name === 'wa') next.wa = { ...c.wa, on: false };
        if (!v && ['resend', 'resendHook'].includes(x.name) && this.has('resendHook')) {
          out.weg = await this.meldenAus(c);
          if (x.name === 'resendHook') break;
        }
        if (!v) {
          this.del('geheim:' + x.name);
          if (x.name === 'stripe') {
            this.del('geheim:stripeHook');
            next.dep = { ...c.dep, on: false };
          }
          this.setCfg(next);
          break;
        }
        must(!/\s/.test(v) && v.length >= 10, 'Das sieht nicht wie ein vollständiger Schlüssel aus.');
        if (x.name === 'resend') must(v.startsWith('re_'), 'Ein Resend-Schlüssel beginnt mit re_.');
        if (x.name === 'resendHook')
          must(HOOK.test(v), 'Dieser Schlüssel beginnt mit whsec_. Du findest ihn bei Resend unter „Webhooks“.');
        if (x.name === 'stripe') {
          must(/^(sk|rk)_(test|live)_/.test(v), 'Ein geheimer Stripe-Schlüssel beginnt mit sk_ oder rk_.');
          must(
            !this.sql.exec("SELECT 1 FROM termine WHERE st = 'pay' LIMIT 1").toArray().length,
            'Gerade bezahlt jemand. Bitte versuch es in ein paar Minuten noch einmal.',
            409,
          );
          const h = await D.stripe(this.env, v, 'POST', '/webhook_endpoints', {
            url: c.base + '/api/stripe',
            enabled_events: [
              'checkout.session.completed',
              'checkout.session.async_payment_succeeded',
              'checkout.session.async_payment_failed',
              'checkout.session.expired',
            ],
          });
          this.set('geheim:stripeHook', await K.seal(this.env.APP_SECRET, h.secret));
        }
        this.set('geheim:' + x.name, await K.seal(this.env.APP_SECRET, v));
        this.setCfg({
          ...this.cfg(),
          ...(x.name === 'resend' ? { mail: next.mail } : {}),
          ...(x.name === 'wa' ? { wa: next.wa } : {}),
        });
        break;
      }
      case 'mailTest': {
        const key = await this.secret('resend');
        must(key, 'Trag zuerst den Resend-Schlüssel ein.');
        must(c.mail.from, 'Trag zuerst den Absender ein.');
        must(isMail(c.salon.email), 'Trag zuerst bei „Dein Betrieb“ deine eigene E-Mail-Adresse ein.');
        const titel = 'Testmail aus deiner Termin-App',
          text = `Wenn du das liest, funktionieren die E-Mails von ${c.salon.name} an deine Kunden. So sehen sie aus, der Termin unten ist nur ein Beispiel.`;
        must(this.limit('mailtest', 10, HOUR), 'Zu viele Testmails. Bitte warte eine Stunde.', 429);
        const { grund } = await this.meldenAn(key, c);
        out.melden = !grund || this.has('resendHook');
        this.del('mailProbe'); // vor dem Verschicken, damit auch die Testmail gemeldet wird
        await this.sende(
          key,
          {
            from: c.mail.from,
            to: c.salon.email,
            subject: titel,
            text,
            html: this.brief(
              c,
              { lang: 'de', titel, text, knopf: 'Zur Kundenseite', url: c.base + '/' },
              { d: T.add(this.now().d, 1), s: 600, lang: 'de', ...this.dienst(c.services[0]) },
              this.texte('de', c),
            ),
          },
          undefined,
          id => this.set('mailProbe', { id, st: 'raus', t: 0 }),
        );
        const eigene = !/@resend\.dev>?$/i.test(c.mail.from);
        const n = this.cfg();
        this.setCfg({ ...n, mail: { ...n.mail, ok: eigene } });
        out.eigene = eigene;
        break;
      }
      case 'mailMelden': {
        const key = await this.secret('resend');
        must(key, 'Trag zuerst den Resend-Schlüssel ein.');
        must(this.limit('melden', 20, HOUR), 'Zu viele Versuche. Bitte warte eine Stunde.', 429);
        out.melden = await this.meldenAn(key, c);
        break;
      }
      case 'waTemplates':
      case 'waCheck': {
        const key = await this.secret('wa');
        must(key && c.wa.phoneId && c.wa.wabaId, 'Trag zuerst alle drei Angaben von Meta ein.');
        const have = new Map(
          (await D.waStatus(this.env, key, c.wa.wabaId)).data?.map(t => [t.name + ' ' + t.language, t.status]) || [],
        );
        const l = this.vorlagen(c),
          frei = [];
        for (const v of l) {
          const st = have.get(`${v.name} ${v.language}`);
          if (st === 'APPROVED') frei.push(v.name);
          else if (x.op === 'waTemplates' && !st)
            await D.waTemplate(this.env, key, c.wa.wabaId, {
              name: v.name,
              language: v.language,
              category: 'UTILITY',
              components: v.components,
            });
        }
        const ok = frei.length,
          all = l.length;
        this.set('waOk', frei);
        Object.assign(out, { ok, all });
        break;
      }
      case 'aboNeu':
        this.setAbo(K.random(24));
        break;
      case 'password': {
        must(this.limit('pw', 8, 15 * MIN), 'Zu viele Versuche. Bitte warte eine Viertelstunde.', 429);
        must(
          await K.checkPassword(String(x.old ?? '').slice(0, 200), this.env.APP_SECRET, this.get('passwort')),
          'Das bisherige Passwort stimmt nicht.',
        );
        const pw = String(x.password ?? '');
        must(pw.length >= 10 && pw.length <= 200, 'Das neue Passwort braucht mindestens 10 Zeichen.');
        this.set('passwort', await K.hashPassword(pw, this.env.APP_SECRET));
        this.sql.exec('DELETE FROM sitzungen WHERE hash <> ?', session);
        break;
      }
      case 'testTag': {
        // nur in der lokalen Testumgebung: tut so, als wäre es an diesem Tag 10 Uhr
        must(this.env.LOKAL === '1', 'Das kennt die App nicht.');
        const n = { d: x.d, m: 600 };
        if (x.nurLoeschen) {
          this.clean(n);
          break;
        }
        if (!x.nurFolge) this.remind(n);
        await this.folge(n);
        if (!x.nurFolge) this.clean(n);
        break;
      }
      case 'testBesuch': {
        // ein Besuch, der schon war
        must(this.env.LOKAL === '1', 'Das kennt die App nicht.');
        const s = T.svc(x.svc);
        this.save({
          id: 'b' + K.random(9),
          token: K.random(),
          d: x.d,
          s: x.s,
          ...this.dienst(s),
          dur: s.dur,
          plan: s.plan,
          name: x.name || 'Telefonkunde',
          phone: x.phone || '',
          email: '',
          lang: c.sprachen.std,
          via: 'wa',
          src: 'tel',
          st: x.st || 'done',
          created: Date.now(),
          msg: {},
          pay: null,
          amount: 0,
          ...(x.notiz ? { notiz: x.notiz } : {}),
        });
        break;
      }
      case 'testAlt': {
        must(this.env.LOKAL === '1', 'Das kennt die App nicht.');
        const { profile, std, tage, ...alt } = c;
        this.legeCfg({ ...alt, prof: { part: x.part, max: x.max } });
        break;
      } // Einstellungen wie vor 2.8
      case 'testFrist':
        must(this.env.LOKAL === '1', 'Das kennt die App nicht.');
        need('vor', 'req');
        this.save({ ...b, until: Date.now() - 1 + (x.ms || 0) });
        this.begin();
        break; // ms: so lange läuft die Frist noch
      case 'logout':
        this.sql.exec('DELETE FROM sitzungen WHERE hash = ?', session);
        return json({ ok: true }, 200, { 'Set-Cookie': 'sitzung=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0' });
      default:
        throw new Nein('Das kennt die App nicht.');
    }
    await this.changed();
    return json({ ok: true, undo, ...out });
  }
  // WhatsApp-Vorlagen für alle aktiven Sprachen. Der Name enthält eine Prüfsumme: Ändert sich ein Text, braucht es eine neue Freigabe.
  vorlagen(c) {
    const merk = [this.get('sv', 0), c.salon.name, c.base, c.sprachen.an.join()].join('|');
    if (this.wv?.merk === merk) return this.wv.l;
    const l = c.sprachen.an.flatMap(code => {
      const t = this.texte(code, c);
      return WA_KINDS.map(kind => {
        const body = S.fuelle(t[`nachricht.${kind}.text`], { betrieb: c.salon.name }),
          button = S.fuelle(t[`nachricht.${kind}.knopf`], { betrieb: c.salon.name }).slice(0, 25),
          felder = [...new Set((body.match(FELDER) || []).map(x => x.slice(1, -1)))];
        const bsp = {
            ...N.laenge({ s: 900, dur: 60, bisher: 30 }, t, code),
            name: 'Mehmet',
            wann: N.when({ d: '2027-01-14', s: 900 }, t, code),
            alt: N.when({ d: '2027-01-12', s: 900 }, t, code),
            bis: N.when({ d: '2027-01-13', s: 1020 }, t, code),
            leistung: t['inhalt.leistung.' + c.services[0].id] || c.services[0].name,
          },
          own = N.eigen(kind);
        let h = 5381;
        for (const x of body + button + c.base + (kind === 'absage' ? '#t' : ''))
          h = ((h * 33) ^ x.charCodeAt(0)) >>> 0;
        return {
          kind,
          code,
          felder,
          language: fremd(code),
          name: `termin_${kind}_${code.replace(/-/g, '_')}_${h.toString(36)}`,
          components: [
            {
              type: 'BODY',
              text: body.replace(FELDER, (_, k) => `{{${felder.indexOf(k) + 1}}}`),
              example: { body_text: [felder.map(k => bsp[k])] },
            },
            {
              type: 'BUTTONS',
              buttons: [
                {
                  type: 'URL',
                  text: button,
                  url: own ? c.base + '/#t={{1}}' : c.base + '/',
                  ...(own ? { example: [c.base + '/#t=beispiel'] } : {}),
                },
              ],
            },
          ],
        };
      });
    });
    this.wv = { merk, l };
    return l;
  }
  // Ändert der Betrieb einen Namen, passen eigene Übersetzungen davon vielleicht nicht mehr. nurSehen: Welche Sprachen es träfe, ohne etwas zu löschen
  veraltet(alt, neu, nurSehen) {
    const a = B.inhalte(alt),
      n = B.inhalte(neu),
      weg = Object.keys(n).filter(k => k in a && a[k] !== n[k]),
      r = [];
    if (!weg.length) return r;
    for (const { code, name } of this.sprachen(alt)) {
      const e = this.eigen(code);
      if (e && weg.some(k => k in e.texte)) {
        r.push(name);
        if (nurSehen) continue;
        for (const k of weg) delete e.texte[k];
        this.set('sprache:' + code, e);
      }
    }
    return r;
  }
  // Neue Bilder zu Angeboten speichern und löschen, was zu keinem Angebot mehr gehört
  bilder(c, neu = {}) {
    for (const id in neu) this.set('bild:' + id, neu[id]);
    const da = new Set(c.services.filter(s => s.bild).map(s => 'bild:' + s.id));
    for (const { k } of this.sql.exec("SELECT k FROM werte WHERE k LIKE 'bild:%'").toArray())
      if (!da.has(k)) this.del(k);
  }
  // Prüft jede Einstellung einzeln und übernimmt nur Bekanntes. Neue Bilder kommen nach bilder, gespeichert werden sie erst, wenn alles stimmt.
  patch(c, set, bilder = {}) {
    const n = structuredClone(c),
      kennung = (x, p) => (/^[a-z][a-z0-9_-]{0,30}$/.test(x || '') ? x : p + K.code(6).toLowerCase()),
      symbol = x => (/^[a-z][a-z0-9-]{1,40}$/.test(x || '') ? x : 'calendar-days'),
      einmal = l => must(new Set(l.map(x => x.id)).size === l.length, 'Ungültig.'),
      geld = (x, t) => {
        const p = Number(x);
        must(Number.isFinite(p) && p >= 0 && p <= 20000, t);
        return Math.round(p * 100) / 100;
      },
      pick = (v, list, t) => {
        must(list.includes(v), t);
        return v;
      };
    for (const [k, v] of Object.entries(set)) {
      if (k === 'open') {
        n.open = {};
        for (const [d, o] of Object.entries(v || {})) {
          must(
            /^[0-6]$/.test(d) &&
              Array.isArray(o) &&
              [2, 4].includes(o.length) &&
              o.every(m => isMin(m, 15)) &&
              o[0] < o[1] &&
              (o.length === 2 || (o[0] < o[2] && o[2] < o[3] && o[3] < o[1])),
            'Bitte prüf die Öffnungszeiten. Die Pause muss dazwischen liegen.',
          );
          n.open[d] = o.slice();
        }
      } else if (k === 'plaetze')
        n.plaetze = pick(v, [1, 2, 3, 4, 5, 6], 'Bitte prüf die Zahl der Termine gleichzeitig.');
      else if (k === 'slot') {
        must(Number.isInteger(v) && v >= 5 && v <= 480 && v % 5 === 0, 'Bitte prüf die Slotlänge.');
        n.slot = v;
      } else if (k === 'sicher') {
        must(Number.isInteger(v) && v >= -50 && v <= 100, 'Die Sicherheit geht von -50 bis +100 Prozent.');
        n.sicher = v;
      } else if (k === 'land') n.land = pick(v, ['AT', 'DE', 'CH'], 'Dieses Land kennt die App nicht.');
      else if (k === 'look') {
        n.look = {
          ...n.look,
          design: /^[a-z][a-z0-9-]{0,30}$/.test(v?.design ?? n.look.design) ? (v?.design ?? n.look.design) : 'shadcn',
          icon: symbol(v?.icon ?? n.look.icon),
          farbe: String(v?.farbe ?? n.look.farbe).toLowerCase(),
          titelPos: Math.round(Math.max(0, Math.min(100, Number(v?.titelPos ?? n.look.titelPos) || 0))),
        };
        must(F.ok(n.look.farbe), 'Bitte prüf die Farbe.');
      } else if (k === 'sprachen') {
        const da = this.sprachen(c).map(s => s.code),
          an = [...new Set(Array.isArray(v?.an) ? v.an : [])].filter(x => da.includes(x));
        must(da.includes(v?.std), 'Diese Sprache gibt es nicht.');
        n.sprachen = { std: v.std, an: [v.std, ...an.filter(x => x !== v.std)] };
      } else if (k === 'felder') {
        must(Array.isArray(v) && v.length <= 8, 'Mehr als acht eigene Fragen gehen nicht.');
        n.felder = v.map(f => {
          const label = str(f?.label, 80),
            typ = pick(f?.typ, ['text', 'lang', 'janein', 'auswahl'], 'Ungültig.'),
            optionen =
              typ === 'auswahl'
                ? (Array.isArray(f.optionen) ? f.optionen : [])
                    .map(o => str(o, 60))
                    .filter(Boolean)
                    .slice(0, 12)
                : [];
          must(label.length >= 2, 'Jede Frage braucht einen Text.');
          must(typ !== 'auswahl' || optionen.length >= 2, `„${label}“ braucht mindestens zwei Antworten zur Auswahl.`);
          return { id: kennung(f.id, 'f'), label, typ, pflicht: f.pflicht === true, optionen };
        });
        einmal(n.felder);
      } else if (k === 'produkte') {
        must(Array.isArray(v?.liste) && v.liste.length <= 40, 'Mehr als 40 Artikel gehen nicht.');
        n.produkte = {
          an: v.an === true,
          liste: v.liste.map(p => {
            const name = str(p?.name, 60);
            must(name.length >= 2, 'Jeder Artikel braucht einen Namen.');
            return {
              id: kennung(p.id, 'p'),
              name,
              icon: symbol(p.icon),
              price: geld(p.price, `Bitte prüf den Preis bei „${name}“.`),
            };
          }),
        };
        einmal(n.produkte.liste);
      } else if (k === 'cancel') n.cancel = pick(v, [0, 12, 24, 48, 72], 'Bitte prüf die Absagefrist.');
      else if (k === 'anfrageFrist')
        n.anfrageFrist = pick(v, [12, 24, 48, 72, 168], 'Bitte prüf die Frist für Anfragen.');
      else if (['web', 'frei', 'adrSpaet', 'aboNeutral', 'uebersetzen'].includes(k)) n[k] = v === true;
      else if (k === 'concierge') {
        const phone = str(v?.phone ?? n.concierge.phone, 30),
          an = (v?.an ?? n.concierge.an) === true;
        must(!phone || T.phoneOk(phone), 'Bitte prüf die Handynummer.');
        must(!an || phone, 'Trag zuerst die Handynummer ein.');
        n.concierge = {
          an,
          phone,
          weg: pick(v?.weg ?? n.concierge.weg, ['wa', 'sms'], 'Ungültig.'),
          adr: (v?.adr ?? n.concierge.adr) === true,
        };
      } else if (k === 'setup') n.setup = Math.max(n.setup, pick(v, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 'Ungültig.'));
      else if (k === 'prof') n.prof = { max: pick(v?.max, [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20], 'Ungültig.') };
      else if (k === 'std') n.std = String(v);
      else if (k === 'profile') {
        const hoechst = x => {
          must(x === null || (Number.isInteger(x) && x >= 0 && x <= 20), 'Bitte prüf, wie viele Termine online gehen.');
          return x;
        };
        must(
          Array.isArray(v) && v.length >= 1 && v.length <= 12,
          'Es braucht mindestens ein und höchstens 12 Profile.',
        );
        n.profile = v.map(p => {
          const name = str(p?.name, 40);
          must(name.length >= 2, 'Jedes Profil braucht einen Namen.');
          return {
            id: kennung(p.id, 'b'),
            name,
            farbe: pick(p.farbe, ['gruen', 'gelb', 'blau', 'lila', 'rot', 'grau'], 'Bitte wähl eine Farbe.'),
            vm: hoechst(p.vm),
            nm: hoechst(p.nm),
          };
        });
        einmal(n.profile);
      } else if (k === 'services') {
        must(
          Array.isArray(v) && v.length >= 1 && v.length <= 30,
          'Es braucht mindestens ein und höchstens 30 Angebote.',
        );
        n.services = v.map(s => {
          const name = str(s?.name, 60),
            dur = s?.dur ? Number(s.dur) : null,
            puf = Number(s?.puf || 0);
          must(name.length >= 2, 'Jedes Angebot braucht einen Namen.');
          must(
            (dur === null || (Number.isInteger(dur) && dur >= 5 && dur <= 600 && dur % 5 === 0)) &&
              Number.isInteger(puf) &&
              puf >= 0 &&
              puf <= 120 &&
              puf % 5 === 0,
            `Bitte prüf die Dauer bei „${name}“.`,
          );
          const { von, bis, pause } = s;
          must((!von && !bis) || (isDay(von) && isDay(bis) && von <= bis), `Bitte prüf den Zeitraum bei „${name}“.`);
          must(
            !von || T.diff(this.now().d, von) <= 365,
            `Der Zeitraum bei „${name}“ beginnt erst in mehr als einem Jahr.`,
          );
          must(
            !pause || (isDay(pause.von) && (pause.ab == null || (isDay(pause.ab) && pause.von < pause.ab))),
            `Bitte prüf bei „${name}“, ab wann es wieder buchbar ist.`,
          );
          must(
            !s.rhythmus || T.rhythmusOk(s.rhythmus),
            `Bitte prüf bei „${name}“, wann Kunden wiederkommen: 7 bis 90 Tage, 1 bis 52 Wochen oder 1 bis 24 Monate.`,
          );
          // bild ist nur der Stand des Bildes, das Bild selbst liegt getrennt. bildNeu bringt ein neues mit.
          const id = kennung(s.id, 's'),
            da = s.bild && c.services.find(y => y.id === id)?.bild,
            bild = s.bildNeu ? Date.now() : da;
          if (s.bildNeu)
            bilder[id] = { gross: bildAus(s.bildNeu.gross, 400000), klein: bildAus(s.bildNeu.klein, 150000) };
          return {
            ...(bild ? { bild } : {}),
            ...(von ? { von, bis } : {}),
            ...(pause ? { pause: { von: pause.von, ab: pause.ab ?? null } } : {}),
            ...(s.rhythmus ? { rhythmus: { n: s.rhythmus.n, e: s.rhythmus.e }, erinnern: s.erinnern === true } : {}),
            id,
            name,
            icon: symbol(s.icon),
            dur,
            puf,
            price: s.price == null || s.price === '' ? null : geld(s.price, `Bitte prüf den Preis bei „${name}“.`),
            ab: s.ab === true,
            ort: pick(s.ort || 'hier', ['hier', 'kunde', 'online'], 'Ungültig.'),
            info: str(s.info, 160),
            ...((s.ort || 'hier') === 'hier' && str(s.wo, 120) ? { wo: str(s.wo, 120) } : {}),
          };
        });
        einmal(n.services);
      } else if (k === 'salon') {
        for (const f of Object.keys(START.salon)) if (f in v) n.salon[f] = str(v[f], f === 'ueber' ? 500 : 100);
        must(n.salon.name.length >= 2, 'Bitte gib den Namen deines Betriebs ein.');
        must(!n.salon.whatsapp || T.phoneOk(n.salon.whatsapp), 'Bitte prüf die WhatsApp-Nummer.');
        must(!n.salon.email || isMail(n.salon.email), 'Bitte prüf deine E-Mail-Adresse.');
      } else if (k === 'mail') {
        if (typeof v?.aus === 'boolean') n.mail = { ...n.mail, aus: v.aus };
        if (v?.from === undefined) continue;
        const f = str(v.from, 140),
          a = f.match(/<([^<>]+)>$/)?.[1] || f;
        must(isMail(a), 'Bitte prüf den Absender, zum Beispiel termine@deine-domain.at.');
        const from = f.includes('<') ? f : `${n.salon.name.replace(/[<>"]/g, '')} <${f}>`;
        n.mail = { ...n.mail, from, ok: from === c.mail.from && c.mail.ok };
      } else if (k === 'dep') {
        const a = Number(v?.amount ?? n.dep.amount);
        must(Number.isInteger(a) && a >= 1 && a <= 200, 'Bitte prüf die Höhe der Anzahlung.');
        must(!v.on || (this.has('stripe') && this.has('stripeHook')), 'Trag zuerst den Stripe-Schlüssel ein.');
        n.dep = { on: v.on === true, amount: a };
      } else if (k === 'wa') {
        const f = x => {
          const s = str(x, 30);
          must(!s || /^\d{5,30}$/.test(s), 'Die beiden Meta-Nummern bestehen nur aus Ziffern.');
          return s;
        };
        const phoneId = f(v.phoneId ?? n.wa.phoneId),
          wabaId = f(v.wabaId ?? n.wa.wabaId),
          gleich = phoneId === c.wa.phoneId && wabaId === c.wa.wabaId;
        must(
          !v.on || (gleich && this.has('wa') && this.waOn({ ...c, wa: { ...c.wa, on: true } })),
          'Erst müssen alle Vorlagen von Meta freigegeben sein.',
        );
        n.wa = { on: v.on === true, phoneId, wabaId };
        if (!gleich) this.del('waOk');
      } else if (k === 'bot') n.bot = { site: str(v?.site, 80) };
      else throw new Nein('Unbekannte Einstellung.');
    }
    must(
      n.profile.some(p => p.id === n.std),
      'Das Standardprofil kannst du nicht löschen. Wähl zuerst ein anderes als Standard.',
    );
    n.tage = Object.fromEntries(Object.entries(n.tage).filter(([, id]) => n.profile.some(p => p.id === id)));
    const sum = n.services.reduce((m, s) => (s.price ? Math.min(m, s.price) : m), Infinity);
    must(!n.dep.on || n.dep.amount <= sum, 'Die Anzahlung ist höher als dein günstigstes Angebot.');
    return n;
  }
}
