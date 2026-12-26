// Der einzige Weg zur Datenbank. Alles hier läuft ohne Wartezeit: Zwischen Prüfen und Eintragen darf keine Pause entstehen, sonst könnte dieselbe Zeit zweimal vergeben werden.
// Ausnahmen sind secret(), wer() und abmeldung(), sie rechnen mit crypto.subtle. Nach jedem await muss neu gelesen und geprüft werden.
// Eigenes SQL haben sonst nur Sicherung und Schlüsselwechsel, weil sie über alle Tabellen gehen.
import { MIT_FRIST, VERFAELLT } from '../../gemeinsam/zustand.js';
import * as K from '../krypto.js';
import { istZu } from '../tresor.js';
import { Kunden, T } from './gemeinsam.js';
import { DAY } from './hilfen.js';
import { ANLEGEN } from './tabellen.js';
import { ausV1, CFG_ZU, START } from './vorgaben.js';

const LESBAR = ['pay', 'dur', 'plan']; // was von einem Termin neben Tag, Uhrzeit, Stand und Frist lesbar gespeichert wird
export const sqlListe = l => l.map(x => `'${x}'`).join(); // nur für feste Listen aus dem Code

export class Speicher {
  constructor(sql, env) {
    this.sql = sql;
    this.env = env;
    this.tresor = null; // kommt beim Aufschließen dazu
    sql.exec(ANLEGEN);
  }

  /* ---------- Werte und Einstellungen ---------- */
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
  // Werte, deren Name mit einem dieser Anfänge beginnt
  werte(...anfaenge) {
    return Object.fromEntries(
      anfaenge.flatMap(a =>
        this.sql
          .exec('SELECT k, v FROM werte WHERE k LIKE ?', a.endsWith(':') ? a + '%' : a)
          .toArray()
          .map(r => [r.k, JSON.parse(r.v)]),
      ),
    );
  }
  // Der Stand aller Texte. Ändert er sich, laden offene Seiten sie neu.
  texteNeu() {
    this.set('sv', this.get('sv', 0) + 1);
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
  async secret(name) {
    const v = this.get('geheim:' + name);
    return v && K.unseal(this.env.APP_SECRET, v);
  }
  has(name) {
    return this.get('geheim:' + name) != null;
  }

  /* ---------- Termine ---------- */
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
  verfalleneWeg() {
    return this.sql.exec(`DELETE FROM termine WHERE st IN (${sqlListe(VERFAELLT)}) AND until <= ?`, Date.now())
      .rowsWritten;
  }
  naechsteFrist() {
    return this.sql
      .exec(`SELECT MIN(until) m FROM termine WHERE until IS NOT NULL AND st IN (${sqlListe(MIT_FRIST)})`)
      .one().m;
  }
  // Was die Fristen überschritten hat. ab: Tag, vor dem Termine verschwinden, abBezahlt: dasselbe für nicht wahrgenommene mit Anzahlung
  fristenLoeschung(ab, abBezahlt) {
    this.sql.exec(
      "DELETE FROM termine WHERE d < ? AND NOT (st = 'no' AND json_extract(data, '$.pay') IS NOT NULL)",
      ab,
    );
    this.sql.exec('DELETE FROM termine WHERE d < ?', abBezahlt);
    // Beiseitegelegtes ohne Schlüssel: dieselben Fristen, höchstens aber 180 Tage
    this.sql.exec(
      "DELETE FROM beiseite WHERE art = 'termin' AND (d < ? OR (d < ? AND NOT (st = 'no' AND pay IS NOT NULL)))",
      abBezahlt,
      ab,
    );
    this.sql.exec('DELETE FROM bremse WHERE bis < ?', Date.now());
    this.sql.exec('DELETE FROM sitzungen WHERE bis < ?', Date.now());
    this.sql.exec('DELETE FROM zahlungen WHERE zeit < ?', Date.now() - 2920 * DAY);
  }

  /* ---------- Ausgang: Nachrichten und Rückzahlungen, die noch rausmüssen ---------- */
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
  ausgangNaechste() {
    return this.sql.exec('SELECT * FROM ausgang WHERE ab <= ? ORDER BY ab LIMIT 1', Date.now()).toArray()[0];
  }
  ausgangErledigt(id) {
    this.sql.exec('DELETE FROM ausgang WHERE id = ?', id);
  }
  ausgangSpaeter(id, versuche, ab) {
    this.sql.exec('UPDATE ausgang SET versuche = ?, ab = ? WHERE id = ?', versuche, ab, id);
  }
  ausgangHat(art, termin) {
    return this.sql.exec('SELECT 1 FROM ausgang WHERE art = ? AND termin = ?', art, termin).toArray().length > 0;
  }
  // Rückzahlungen bleiben immer, auch wenn der Termin weg ist
  ausgangLeeren(termin) {
    this.sql.exec("DELETE FROM ausgang WHERE termin = ? AND art <> 'refund'", termin);
  }
  ausgangAb() {
    return this.sql.exec('SELECT MIN(ab) m FROM ausgang').one().m;
  }
  rueckzahlungen() {
    return this.sql.exec("SELECT COUNT(*) n FROM ausgang WHERE art = 'refund'").one().n;
  }

  /* ---------- Gutscheine und Belege ---------- */
  gutscheinAnlegen(code, betrag) {
    this.sql.exec('INSERT INTO gutscheine (code, betrag, erstellt) VALUES (?, ?, ?)', code, betrag, Date.now());
  }
  gutscheinOffen(code) {
    return this.sql.exec('SELECT 1 FROM gutscheine WHERE code = ? AND benutzt IS NULL', code).toArray().length > 0;
  }
  // true, wenn es ihn gab und er noch offen war
  gutscheinEinloesen(code) {
    return (
      this.sql.exec('UPDATE gutscheine SET benutzt = ? WHERE code = ? AND benutzt IS NULL', Date.now(), code)
        .rowsWritten > 0
    );
  }
  // true, wenn dieser Beleg neu ist. Stripe meldet manches doppelt.
  zahlung(sid, betrag, art, termin) {
    return (
      this.sql.exec(
        'INSERT OR IGNORE INTO zahlungen (sid, zeit, betrag, art, termin) VALUES (?, ?, ?, ?, ?)',
        sid,
        Date.now(),
        betrag,
        art,
        termin,
      ).rowsWritten > 0
    );
  }

  /* ---------- Bremse und Anmeldungen ---------- */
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
  limitWeg(k) {
    this.sql.exec('DELETE FROM bremse WHERE k = ?', k);
  }
  sitzung(hash) {
    return (
      this.sql.exec('SELECT hash FROM sitzungen WHERE hash = ? AND bis > ?', hash, Date.now()).toArray()[0]?.hash ||
      null
    );
  }
  sitzungAnlegen(hash, bis) {
    this.sql.exec('INSERT INTO sitzungen (hash, bis) VALUES (?, ?)', hash, bis);
  }
  sitzungWeg(hash) {
    this.sql.exec('DELETE FROM sitzungen WHERE hash = ?', hash);
  }
  // Alle abmelden, auf Wunsch bis auf eine
  sitzungenWeg(ausser = '') {
    this.sql.exec('DELETE FROM sitzungen WHERE hash <> ?', ausser);
  }

  /* ---------- Erinnerung an den nächsten Termin ---------- */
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
  wiederLoeschen(id) {
    this.sql.exec('DELETE FROM wieder WHERE id = ?', id);
  }
  wiederLoeschenVon(email) {
    this.sql.exec('DELETE FROM wieder WHERE email = ?', this.mailKennung(email));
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

  /* ---------- Übliche Zeiten ---------- */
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
  ungewohnt(id) {
    this.sql.exec('DELETE FROM gewohnt WHERE id = ?', id);
  }

  /* ---------- Stammkunden, nur mit ihrem Ja ---------- */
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
    return Kunden.stammVon(b, l);
  }
  stammWeg(id) {
    this.sql.exec('DELETE FROM stamm WHERE id = ?', id);
  }
}
