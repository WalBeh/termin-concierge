// Das Salon-Objekt: genau eine Instanz, in der alle Termine liegen. Der Name stammt aus der ersten Version und muss so bleiben.
// Es arbeitet Änderungen nacheinander ab. Prüfen und Eintragen passieren ohne Pause dazwischen,
// deshalb kann dieselbe Zeit nie zweimal vergeben werden.
import { DurableObject } from 'cloudflare:workers';
import { IM_KALENDER, VEREINBART } from '../gemeinsam/zustand.js';
import * as D from './dienste.js';
import { aboDatei } from './kalender.js';
import { kennung } from './kennung.js';
import * as K from './krypto.js';
import { DE, PAKETE, plan, verwandt, vorlage } from './pakete.js';
import { FORMAT, KENNZEICHEN } from './sicherung.js';
import { gueltig, istZu, tresor } from './tresor.js';
import { KI_PAKET } from './uebersetzer.js';
import { VERSION } from './version.js';
import { fuehreAus } from './salon/aktionen/index.js';
import { expirePay, stripeHook } from './salon/anzahlung.js';
import { buche, gibFrei, reserviere } from './salon/buchen.js';
import { verfallen } from './salon/folgetermin.js';
import { B, S, Suche, T } from './salon/gemeinsam.js';
import { bildAntwort, bildAus, DAY, HOUR, isMail, json, MIN, must, Nein, str } from './salon/hilfen.js';
import { depOn, mailOn, waFrei, waOn } from './salon/kanaele.js';
import { meine, merkeImBrowser, oeffentlich } from './salon/kundenseite.js';
import { meinTermin } from './salon/mein-termin.js';
import { gescheitert } from './salon/nachrichten.js';
import { erinnereAnTermine, naechsterWecker, raeumeAuf } from './salon/pflege.js';
import { Speicher } from './salon/speicher.js';
import { PERSONEN, TABELLEN } from './salon/tabellen.js';
import { anfrageBis } from './salon/termin.js';
import { verschicke } from './salon/versand.js';
import {
  BEISEITE_TAGE,
  CFG_ZU,
  HALT,
  KEEP_DAYS,
  KI_AM_TAG,
  KI_VERSUCHE,
  KI_ZUGLEICH,
  MAX_SOCKETS,
  SECRETS,
  SESSION,
  WA_KINDS,
} from './salon/vorgaben.js';
import { meldeAb, planeErinnerungen } from './salon/wiederkommen.js';
import { resendHook } from './salon/zustellung.js';

export class Salon extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.speicher = new Speicher(ctx.storage.sql, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.laeufe = new Set(); // E-Mails, die gerade an Resend gehen
    this.halt = this.aufschliessen();
  }

  /* ---------- Schlüssel für Kundendaten ---------- */
  // Läuft bei jedem Start vor allem anderen. Gibt null zurück, wenn der Schlüssel passt, sonst den Grund, warum die App anhält:
  // neu (noch nie einer angelegt), fehlt, ungueltig (kein vollständiger Schlüssel), falsch oder umstellung. Dann wird nichts gelesen, gespeichert, gelöscht oder verschickt.
  aufschliessen() {
    const k = this.env.KUNDEN_SCHLUESSEL,
      probe = this.speicher.get('schluesselProbe');
    let grund = null;
    if (!k) grund = probe ? 'fehlt' : 'neu';
    else if (!gueltig(k)) grund = 'ungueltig';
    else {
      this.speicher.tresor = tresor(k);
      if (probe) {
        try {
          if (this.speicher.tresor.auf('probe', probe) !== 'passt') grund = 'falsch';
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
    for (const r of this.speicher.sql.exec('SELECT * FROM termine').toArray()) {
      const b = this.speicher.row(r);
      this.speicher.save(b);
      gleich(this.speicher.byId(b.id), b);
    }
    for (const r of this.speicher.sql.exec('SELECT * FROM wieder').toArray()) {
      const w = this.speicher.wiederZeile(r);
      this.speicher.merke(w);
      gleich(
        this.speicher.vorgemerkt().find(x => x.id === w.id),
        w,
      );
    }
    const c = this.speicher.get('cfg');
    if (c) {
      this.speicher.legeCfg(c);
      gleich(this.speicher.leseCfg(), c);
    }
    const abo = this.speicher.get('abo');
    if (abo) {
      this.speicher.setAbo(abo);
      gleich(this.speicher.aboSchluessel(), abo);
    }
    this.speicher.set('schluesselProbe', this.speicher.tresor.zu('probe', 'passt'));
  }
  // Solange die App angehalten ist: Der Betrieb kann sich anmelden, erfährt den Grund und kann sich selbst helfen. Kunden erfahren nur, wie sie ihn erreichen.
  async angehalten(req, p, post) {
    if (p === '/api/login' && post) return await this.login(await this.rumpf(req, 20000), req);
    if (p === '/api/start' && post) return await this.start(await this.rumpf(req, 20000), req);
    if (!p.startsWith('/api/admin')) {
      const s = this.speicher.get('cfg')?.salon || {};
      return json({ error: 'schluessel', name: s.name || '', phone: s.phone || '' }, 503);
    }
    if (!(await this.session(req))) return json({ error: 'login', fresh: !this.speicher.get('passwort') }, 401);
    if (p === '/api/admin/schluessel' && post) return await this.weiter(await this.rumpf(req, 20000));
    return json({ error: 'schluessel', grund: this.halt, text: HALT[this.halt], worker: this.env.NAME || '' }, 503);
  }
  // Der alte Schlüssel ist verloren, bei Cloudflare liegt ein neuer. Was der alte verschlüsselt hat, wird beiseitegelegt oder gelöscht, danach geht es weiter.
  // Wer das auslöst, tippt ein Wort und den neuen Schlüssel. Damit ist sicher, dass er ihn hat.
  async weiter(x) {
    must(this.speicher.limit('schluessel', 30, 15 * MIN), 'Zu viele Versuche. Bitte warte eine Viertelstunde.', 429);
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
        heute = this.speicher.now().d,
        probe = this.speicher.get('schluesselProbe'),
        belegt = [];
      let termine = 0;
      const lege = (art, id, d, st, pay, data) => {
        if (!weg)
          this.speicher.sql.exec(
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
      for (const r of this.speicher.sql.exec("SELECT * FROM termine WHERE st <> 'hold'").toArray()) {
        const { pay, dur, plan } = JSON.parse(r.data);
        lege('termin', r.id, r.d, r.st, pay, JSON.stringify(r));
        termine++;
        if (IM_KALENDER.includes(r.st) && T.toMs(r.d, r.s) + (dur || 60) * MIN > jetzt)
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
      for (const { name, art } of PERSONEN)
        if (name !== 'termine')
          for (const r of this.speicher.sql.exec(`SELECT * FROM ${name}`).toArray())
            lege(art, r.id, heute, '', null, JSON.stringify(r));
      const c = this.speicher.get('cfg', {});
      for (const k of CFG_ZU)
        if (istZu(c[k])) {
          lege('cfg', k, heute, '', null, JSON.stringify(c[k]));
          delete c[k];
        }
      const ks = this.speicher.get('kennung');
      if (ks) {
        lege('kennung', 'kennung', heute, '', null, JSON.stringify(ks));
        this.speicher.del('kennung');
      }
      this.speicher.set('cfg', c);
      this.speicher.del('abo'); // der Abo-Link war mit dem alten Schlüssel verschlüsselt und wird neu erzeugt
      for (const { name } of PERSONEN) this.speicher.sql.exec(`DELETE FROM ${name}`);
      this.speicher.sql.exec("DELETE FROM ausgang WHERE art <> 'refund'");
      // Die Kunden kommen trotzdem. Deshalb bleiben ihre Zeiten belegt, auch wenn niemand mehr lesen kann, wer es ist.
      for (const b of belegt) this.speicher.save(b);
      if (!weg)
        this.speicher.set('beiseite', [...this.speicher.get('beiseite', []), { satz, am: jetzt, probe, termine }]);
      this.speicher.set('schluesselProbe', this.speicher.tresor.zu('probe', 'passt'));
    });
    this.halt = null;
    this.back = null;
    this.begin();
    await this.changed();
    return json({ ok: true });
  }
  // Der alte Schlüssel ist wieder da: beiseitegelegte Daten lesen und mit dem heutigen Schlüssel neu verschlüsseln. Den alten braucht danach niemand mehr.
  zurueckholen(schluessel) {
    const l = this.speicher.get('beiseite', []);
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
          this.speicher.sql
            .exec('SELECT id, data FROM beiseite WHERE satz = ? AND art = ?', satz.satz, art)
            .toArray()
            .map(r => [r.id, JSON.parse(r.data)]),
        neu = teile('termin').map(([, r]) => this.speicher.row(r, alt)),
        ids = new Set(neu.map(b => b.id));
      for (const b of this.speicher.rows("st = 'ok'"))
        if (b.src === 'priv' && ids.has(b.statt)) this.speicher.drop(b.id); // die Platzhalter
      for (const { art, lies, dazu } of PERSONEN)
        for (const [, r] of teile(art)) dazu(this.speicher, lies(this.speicher, r, alt));
      for (const [, v] of teile('kennung'))
        this.speicher.set('kennung', this.speicher.tresor.zu('kennung', alt.auf('kennung', v)));
      this.fristen = false;
      const c = this.speicher.cfg(),
        cfg = Object.fromEntries(teile('cfg').map(([k, v]) => [k, alt.auf('cfg:' + k, v)])),
        da = new Set(c.sperrliste.map(x => x.phone));
      this.speicher.setCfg({
        ...c,
        sperrliste: [...c.sperrliste, ...(cfg.sperrliste || []).filter(x => !da.has(x.phone))],
        concierge: cfg.concierge && !c.concierge.phone ? cfg.concierge : c.concierge,
      });
      this.beiseiteWeg(satz.satz);
      // Inzwischen kann jemand dieselbe Zeit bekommen haben. Beide Termine bleiben stehen, der Betrieb entscheidet.
      const now = this.speicher.now(),
        rows = this.speicher.active(now),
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
    this.speicher.sql.exec('DELETE FROM beiseite WHERE satz = ?', satz);
    this.speicher.set(
      'beiseite',
      this.speicher.get('beiseite', []).filter(x => x.satz !== satz),
    );
  }

  /* ---------- Sicherung ---------- */
  // Alles, was eine frische Installation zum Weiterarbeiten braucht, in einer Datei. Verschlüsselt mit KUNDEN_SCHLUESSEL, nur die ohnehin öffentlichen Bilder liegen lesbar daneben.
  // Nicht dabei: das Passwort, Anmeldungen und die Schlüssel von Resend, Stripe, Meta und Turnstile. Welche Tabellen dazugehören, steht in src/salon/tabellen.js.
  sicherung() {
    const alle = t => this.speicher.sql.exec(`SELECT * FROM ${t}`).toArray(),
      am = Date.now();
    const z = this.speicher.tresor.zu('sicherung', {
      am,
      cfg: this.speicher.leseCfg() || {},
      abo: this.speicher.aboSchluessel(),
      kennung: this.speicher.kennungsSchluessel(),
      sprachen: this.speicher.werte('sprache:'),
      ...Object.fromEntries(
        Object.entries(TABELLEN)
          .filter(([name, t]) => t.sicherung && name !== 'werte')
          .map(([name, t]) => [name, t.person ? t.person.alle(this.speicher) : alle(name)]),
      ),
      saetze: this.speicher.get('beiseite', []),
    });
    this.speicher.set('gesichert', am);
    this.push();
    return json(
      {
        art: KENNZEICHEN,
        format: FORMAT,
        version: VERSION,
        am,
        bilder: this.speicher.werte('logo', 'titel', 'portrait', 'bild:'),
        z,
      },
      200,
      { 'Content-Disposition': `attachment; filename="termin-sicherung-${this.speicher.now().d}.json"` },
    );
  }
  // Einspielen geht nur, solange es hier noch keine Kundendaten gibt. So kann eine Sicherung nie etwas überschreiben.
  leer() {
    return (
      Object.entries(TABELLEN).every(
        ([name, { belegt }]) =>
          !belegt || !this.speicher.sql.exec(`SELECT 1 FROM ${name} WHERE ${belegt} LIMIT 1`).toArray().length,
      ) && !this.speicher.cfg().sperrliste.length
    );
  }
  async einspielen({ datei: f, schluessel }) {
    must(
      this.leer(),
      'Hier gibt es schon Kundendaten. Eine Sicherung lässt sich nur in eine frische Installation einspielen, damit nichts überschrieben wird.',
      409,
    );
    must(this.speicher.limit('schluessel', 30, 15 * MIN), 'Zu viele Versuche. Bitte warte eine Viertelstunde.', 429);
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
      x = (k ? tresor(k) : this.speicher.tresor).auf('sicherung', f.z);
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
        this.speicher.sql.exec(`INSERT INTO ${t} (${s.join()}) VALUES (${s.map(() => '?')})`, ...Object.values(r));
      }
    };
    this.ctx.storage.transactionSync(() => {
      for (const [name, { sicherung, person }] of Object.entries(TABELLEN)) {
        if (!sicherung || name === 'werte') continue;
        const l = x[name] || []; // eine ältere Sicherung kennt neuere Tabellen noch nicht
        // Die Frist einer Anfrage beginnt neu, sonst liefen alle auf einmal ab
        if (person) for (const r of l) person.lege(this.speicher, r.st === 'req' ? { ...r, until: null } : r);
        else lege(name, name === 'ausgang' ? l.filter(r => r.art === 'refund') : l);
      }
      this.speicher.set('beiseite', x.saetze);
      for (const [k, v] of Object.entries(x.sprachen)) if (k.startsWith('sprache:')) this.speicher.set(k, v);
      for (const [k, v] of Object.entries(f.bilder || {}))
        if (/^(logo|titel|portrait|bild:[a-z][a-z0-9_-]{0,30})$/.test(k))
          this.speicher.set(
            k,
            !k.startsWith('bild:') ? this.bildOk(v) : { gross: this.bildOk(v?.gross), klein: this.bildOk(v?.klein) },
          );
      if (x.abo) this.speicher.setAbo(x.abo);
      this.speicher.set('kennung', this.speicher.tresor.zu('kennung', x.kennung));
      this.speicher.texteNeu();
      // Online-Buchung bleibt aus: Was nach der Sicherung gebucht wurde, fehlt hier, und seine Zeit sähe frei aus. Die Adresse der App trägt sich beim nächsten Öffnen neu ein.
      this.speicher.setCfg({ ...x.cfg, web: false, base: '' });
      this.speicher.del('tag');
      // Was damals noch nicht verschickt war, geht nicht von selbst raus. Vielleicht kam es noch an. Der Betrieb entscheidet.
      for (const r of x.ausgang) {
        const { kind } = JSON.parse(r.data);
        if (r.art !== 'refund' && r.art !== 'wieder' && kind !== 'bestaetigen')
          gescheitert(
            this,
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
  async who(req) {
    // gekürzter, verschlüsselter Schlüssel statt der IP-Adresse selbst
    const ip = req.headers.get('CF-Connecting-IP') || 'lokal';
    return (
      await K.hmac(this.env.APP_SECRET, 'ip:' + (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip))
    ).slice(0, 16);
  }

  /* ---------- Sprachen ---------- */
  eigen(code) {
    return this.speicher.get('sprache:' + code);
  }
  // Alle Sprachen, mitgelieferte und eigene. Bei Deutsch zeigt die Flagge das Land des Betriebs.
  sprachen(c = this.speicher.cfg()) {
    const l = Object.values(PAKETE).map(p => ({ ...p.meta, dabei: true }));
    for (const p of Object.values(this.speicher.werte('sprache:'))) {
      const i = l.findIndex(x => x.code === p.meta.code);
      if (i < 0) l.push({ ...p.meta, dabei: false });
      else l[i] = { ...l[i], ...p.meta, geaendert: Object.keys(p.texte).length > 0 };
    }
    return l.map(x =>
      /^de(-sie)?$/.test(x.code) && !this.eigen(x.code)?.meta.flagge ? { ...x, flagge: c.land.toLowerCase() } : x,
    );
  }
  // Texte einer Sprache: eigene Änderungen vor dem mitgelieferten Paket, dann die KI. Was fehlt, bleibt in der Standardsprache
  texte(code, c = this.speicher.cfg(), luecken) {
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
    return this.speicher.get('ki:' + code, {});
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
    const sv = this.speicher.get('sv', 0);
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
      const c = this.speicher.cfg(),
        l = this.kiOffen(c),
        stand = this.speicher.get('kiStand');
      if (!l.length) {
        if (stand) {
          this.speicher.del('kiStand');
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
          this.speicher.del('kiStand');
          this.push();
        }
        continue;
      }
      const n = (stand?.n || 0) + 1,
        voll = fehler.some(e => e.code === 'kontingent');
      if (!fehler.every(e => e instanceof D.DienstFehler)) console.error('Übersetzung: ' + fehler[0]?.name);
      this.speicher.set('kiStand', {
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
    if (!this.speicher.limit('ki', KI_AM_TAG, DAY))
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
    const jetzt = this.kiQuelle(code, this.speicher.cfg()),
      ki = Object.fromEntries(Object.entries(this.ki(code)).filter(([k, x]) => x.von === jetzt[k]));
    for (const [k, von] of Object.entries(texte))
      if (jetzt[k] === von) ki[k] = gut[k] ? { von, text: gut[k] } : { von, nein: (ki[k]?.nein || 0) + 1 };
    this.speicher.set('ki:' + code, ki);
    this.speicher.texteNeu();
    this.push();
  }
  // Für die Verwaltung: ein Angebot in allen Sprachen, und woher der Text stammt. eigen: vom Betrieb, ki: automatisch, fest: mitgeliefert, null: Kunden sehen das Original
  uebersetzungen(id) {
    const c = this.speicher.cfg(),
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
  paket(code, c = this.speicher.cfg()) {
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
      if (p === '/api/stripe' && post && !this.halt) return await stripeHook(this, req);
      if (p === '/api/resend' && post && !this.halt) return await resendHook(this, req);
      if (p.startsWith('/kalender/') && !this.halt) return await this.abo(p);
      // Abmelden geht auch direkt aus dem Mailprogramm (List-Unsubscribe), deshalb ohne Prüfung der Herkunft. Der Schlüssel im Link reicht.
      const ab = p.match(/^\/api\/aus\/([0-9a-f]{32})$/);
      if (ab && post && !this.halt) {
        must(this.speicher.limit('aus:' + (await this.who(req)), 60, HOUR), DE['fehler.versuche'], 429, {
          key: 'fehler.versuche',
        });
        await meldeAb(this, ab[1]);
        return json({ ok: true });
      }
      if (post || req.headers.get('Upgrade'))
        must(req.headers.get('Origin') === url.origin, 'Diese Anfrage kommt nicht von der Seite selbst.', 403);
      if (this.halt) return await this.angehalten(req, p, post);
      const c = this.begin();
      if (p === '/api/live') return await this.live(req);
      if (p === '/api/state' && !post) return json(oeffentlich(this, c));
      if (p === '/api/impressum' && !post) return json({ ...oeffentlich(this, c), salon: c.salon });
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
        const l = this.speicher.get('logo');
        if (!l) return new Response(null, { status: 404 });
        return bildAntwort(l);
      }
      const eigen = p.match(/^\/api\/foto\/(titel|portrait)$/)?.[1];
      if (eigen) {
        const l = this.speicher.get(eigen);
        return l ? bildAntwort(l) : new Response(null, { status: 404 });
      }
      const foto = p.match(/^\/api\/bild\/([a-z][a-z0-9_-]{0,30})$/);
      if (foto) {
        // Bild zu einem Angebot, mit ?k=1 die kleine Fassung für die Auswahl
        const l = this.speicher.get('bild:' + foto[1]);
        if (!l) return new Response(null, { status: 404 });
        return bildAntwort(url.searchParams.has('k') ? l.klein : l.gross);
      }
      if (p === '/api/hold' && post) return json(await reserviere(this, body, req));
      if (p === '/api/unhold' && post) {
        gibFrei(this, body.hid);
        return json({ ok: true });
      }
      if (p === '/api/book' && post) return json(await buche(this, body, req));
      if (p === '/api/probe' && !post)
        return (await this.session(req)) ? json({ ok: true }) : json({ error: 'login' }, 401);
      if (p === '/api/last' && post) return merkeImBrowser(this, body, req);
      if (p === '/api/mein' && !post) return json({ termine: meine(this, req) });
      const t = p.match(
        /^\/api\/t\/([\w-]{20,40})(?:\/(confirm|cancel|move|zusagen|waehlen|vergessen|wunsch|termin\.ics))?$/,
      );
      if (t) return await meinTermin(this, t[1], t[2], body, post);
      if (p === '/api/start' && post) return await this.start(body, req);
      if (p === '/api/login' && post) return await this.login(body, req);
      if (p.startsWith('/api/admin')) {
        const s = await this.session(req);
        if (!s) return json({ error: 'login', fresh: !this.speicher.get('passwort') }, 401);
        if (p === '/api/admin' && !post) return json(await this.verwaltung(url.origin));
        if (p.startsWith('/api/admin/sprache/') && !post) return json(this.paket(p.slice(19)));
        if (p.startsWith('/api/admin/angebot/') && !post) return json(this.uebersetzungen(p.slice(19)));
        if (p === '/api/admin/op' && post) return await fuehreAus(this, body, s);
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
    this.ctx.waitUntil(this.uebersetze());
  }
  vergiss(id) {
    if (this.back?.rows.some(r => r.id === id)) this.back = null;
  } // der Kunde war schneller, Rückgängig gilt nicht mehr
  async wake() {
    const a = this.speicher.naechsteFrist(),
      b = this.speicher.ausgangAb();
    const ki = this.kiOffen(this.speicher.cfg()).length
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
    this.ctx.waitUntil(this.uebersetze());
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
        ...[...this.speicher.rows(), ...this.speicher.stammleute()].map(b => b.phone),
      ]
        .filter(Boolean)
        .map(T.phoneKey),
    ))
      m.set(p, await this.speicher.wer(p));
    for (const e of new Set(
      [
        x.email,
        x.q,
        ...this.speicher.rows().flatMap(b => [b.email, b.wieder?.email]),
        ...this.speicher.vorgemerkt().map(w => w.email),
      ]
        .map(e => str(e, 120).toLowerCase())
        .filter(isMail),
    ))
      m.set(e, await this.speicher.abmeldung(e));
    return m;
  }
  spuren(x, kennungen) {
    const b0 = x.id ? this.speicher.byId(x.id) : null,
      phone = str(x.phone, 30),
      email = str(x.email, 120).toLowerCase();
    must(!x.id || (b0 && b0.src !== 'priv' && b0.st !== 'hold'), 'Diesen Termin gibt es nicht mehr.', 409);
    must(b0 || phone || email, 'Trag eine Handynummer oder E-Mail-Adresse ein.');
    must(!phone || T.phoneOk(phone), 'Bitte prüf die Handynummer.');
    must(!email || isMail(email), 'Bitte prüf die E-Mail-Adresse.');
    const tel = new Set(phone ? [T.phoneKey(phone)] : []),
      mails = new Set(email ? [email] : []),
      da = new Set(),
      alle = this.speicher.rows("st <> 'hold'").filter(b => b.src !== 'priv'),
      vor = [
        ...this.speicher.vorgemerkt(),
        ...this.speicher.gewohnte(),
        ...this.speicher.stammleute().map(k => ({ ...k, stamm: true })),
      ],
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
      wert = y => Suche.treffer(q, y),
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
        this.speicher
          .rows("st <> 'hold'")
          .filter(b => b.src !== 'priv')
          .map(b => ({ id: b.id, d: b.d, name: b.name, phone: b.phone, email: [b.email, b.wieder?.email] })),
      ),
      y => da.has(y.id),
      y => ({ id: y.id }),
    );
    nimm(
      gut(this.speicher.stammleute().map(k => ({ id: k.id, d: k.war?.d, name: k.name, phone: k.phone }))),
      y => da.has(y.id),
      y => ({ phone: y.phone }),
    );
    nimm(
      gut(this.speicher.vorgemerkt().map(w => ({ id: w.id, d: w.d, email: w.email }))),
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
        this.speicher
          .gewohnte()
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
      : b.pay && VEREINBART.includes(b.st) && T.toMs(b.d, b.s) > Date.now()
        ? 'anzahlung'
        : undefined;
  }
  spurenZeigen(x, c, kennungen) {
    const { tel, termine, erinnerungen } = this.spuren(x, kennungen),
      offen = code => (code && this.speicher.gutscheinOffen(code) ? code : undefined);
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
      this.speicher.ausgangLeeren(b.id);
      this.speicher.limitWeg('wahl:' + b.id);
      this.speicher.drop(b.id);
    }
    for (const w of mailWeg) {
      this.speicher.ausgangLeeren(w.id);
      this.speicher.wiederLoeschen(w.id);
      this.speicher.ungewohnt(w.id);
      this.speicher.stammWeg(w.id);
    }
    // Eine Sperre bleibt nur als Nummer, außer der Betrieb hebt sie gleich mit auf
    if (betroffen.length)
      this.speicher.setCfg({
        ...c,
        sperrliste:
          x.entsperren === true
            ? c.sperrliste.filter(s => !betroffen.includes(s))
            : c.sperrliste.map(s => (betroffen.includes(s) ? { ...s, name: '', grund: '' } : s)),
      });
    this.back = null; // sonst käme der Kunde über „Rückgängig“ zurück
    return { anzahl: weg.length };
  }

  /* ---------- Zugang zur Verwaltung ---------- */
  async session(req) {
    // Ältere Versionen haben dem Namen etwas vorangestellt. Wer damit angemeldet ist, bleibt es.
    const k = req.headers.get('Cookie') || '',
      t = (k.match(/(?:^|;\s*)sitzung=([\w-]{20,60})/) || k.match(/(?:^|;\s*)[a-z]+_sitzung=([\w-]{20,60})/))?.[1];
    if (!t) return null;
    const h = await K.sha(t);
    return this.speicher.sitzung(h);
  }
  async signIn() {
    const t = K.random(32);
    this.speicher.sitzungAnlegen(await K.sha(t), Date.now() + SESSION);
    return json({ ok: true }, 200, {
      'Set-Cookie': `sitzung=${t}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION / 1000}`,
    });
  }
  // Erster Start oder vergessenes Passwort: nur mit dem Code, den das Einrichtungsskript anzeigt. Jeder Code gilt einmal.
  async start(x, req) {
    must(
      this.speicher.limit('start:' + (await this.who(req)), 10, HOUR),
      'Zu viele Versuche. Bitte warte eine Stunde.',
      429,
    );
    const want = this.env.SETUP_CODE || '',
      used = this.speicher.get('codeBenutzt'),
      h = await K.sha('code:' + want);
    must(
      want.length >= 16 && used !== h && (await K.same(str(x.code, 80), want)),
      'Dieser Einrichtungslink gilt nicht mehr. Lass dir von Claude Code einen neuen geben.',
      403,
    );
    const pw = String(x.password ?? '');
    must(pw.length >= 10 && pw.length <= 200, 'Das Passwort braucht mindestens 10 Zeichen.');
    const p = await K.hashPassword(pw, this.env.APP_SECRET);
    must(this.speicher.get('codeBenutzt') !== h, 'Dieser Einrichtungslink gilt nicht mehr.', 403);
    this.speicher.set('passwort', p);
    this.speicher.set('codeBenutzt', h);
    this.speicher.sitzungenWeg();
    return this.signIn();
  }
  async login(x, req) {
    const k = 'login:' + (await this.who(req)),
      p = this.speicher.get('passwort');
    must(this.speicher.limit(k, 8, 15 * MIN), 'Zu viele Versuche. Bitte warte eine Viertelstunde.', 429);
    must(
      p && (await K.checkPassword(String(x.password ?? '').slice(0, 200), this.env.APP_SECRET, p)),
      'Das Passwort stimmt nicht.',
      401,
    );
    this.speicher.limitWeg(k);
    return this.signIn();
  }
  async verwaltung(origin) {
    if (this.env.HOST) origin = 'https://' + this.env.HOST; // nach einem Umzug gilt die neue Adresse, auch in alten Fenstern
    let c = this.speicher.cfg();
    const n = this.speicher.now();
    // Die Adresse, unter der der Betrieb die App öffnet, steht in allen Links an Kunden. Eine eigene Domain gewinnt gegen workers.dev.
    if (c.base !== origin && (!c.base || !origin.endsWith('.workers.dev'))) {
      c = { ...c, base: origin };
      this.speicher.setCfg(c);
    }
    if (!this.speicher.get('abo')) this.speicher.setAbo(K.random(24));
    const { mail, wa, bot, ...rest } = c,
      offen = Object.fromEntries(this.kiOffen(c).map(x => [x.code, x.keys])),
      ki = this.speicher.get('kiStand');
    this.ctx.waitUntil(this.uebersetze()); // nach einem Update gleich nachholen, was fehlt
    return {
      ts: Date.now(),
      version: VERSION,
      cfg: { ...rest, mail, wa, bot },
      has: Object.fromEntries(SECRETS.map(k => [k, this.speicher.has(k)])),
      sprachen: this.sprachen(c),
      luecken: Object.fromEntries(
        c.sprachen.an
          .filter(x => x !== c.sprachen.std)
          .map(x => [x, this.paket(x, c).fehlt.filter(k => ki || !offen[x]?.includes(k)).length]),
      ),
      ki: { offen: Object.values(offen).flat().length, grund: ki?.grund || null },
      sv: this.speicher.get('sv', 0),
      on: {
        mail: mailOn(this, c),
        wa: waOn(this, c),
        waFrei: waFrei(this, c),
        waNeu: waOn(this, c) && waFrei(this, c).length < WA_KINDS.length,
        dep: depOn(this, c),
      },
      probe: this.speicher.get('mailProbe')?.st && {
        st: this.speicher.get('mailProbe').st,
        grund: this.speicher.get('mailProbe').grund,
      },
      abo: `${c.base}/kalender/${this.speicher.aboSchluessel()}.ics`,
      rows: this.speicher.rows('d >= ?', T.add(n.d, -KEEP_DAYS)).map(({ consent, ip, sid, pi, url, ...b }) => b),
      offen: this.speicher.rueckzahlungen(),
      gesichert: this.speicher.get('gesichert'),
      leer: this.leer(),
      stamm: this.speicher.stammleute(),
      beiseite: this.speicher.get('beiseite', []).map(({ satz, am, termine }) => ({
        satz,
        am,
        termine,
        bis: am + BEISEITE_TAGE * DAY,
      })),
    };
  }
  async abo(p) {
    const t = p.match(/^\/kalender\/([\w-]{20,60})\.ics$/)?.[1],
      want = this.speicher.aboSchluessel();
    if (!t || !want || !(await K.same(t, want))) return new Response('Nicht gefunden', { status: 404 });
    const c = this.begin();
    return new Response(
      aboDatei(
        kennung(this.env),
        this.speicher
          .rows('d >= ?', T.add(this.speicher.now().d, -KEEP_DAYS))
          .filter(b => [...IM_KALENDER, 'done'].includes(b.st)),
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
        this.speicher.set('sprache:' + code, e);
      }
    }
    return r;
  }
}
