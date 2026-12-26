import '#/logic.js';
import '#/sprache.js';
export const T = globalThis.Termin;
const S = globalThis.Sprache;
export const macheT = texte => (k, a) => S.fuelle(texte?.[k] ?? '', a);
export const tagText = (b, now, lang) => `${T.dayName(b.d, now, lang)}, ${T.dateText(b.d, lang)}`;
export const wann = (b, c) => `${tagText(b, c.now, c.lang)}, ${c.t('zeit.uhr', { zeit: T.hm(b.s) })}`;
// Immer mit Wochentag und Datum, für Zeiten mitten im Satz
export const fest = (b, c) =>
  `${T.dayName(b.d, { d: '2000-01-01' }, c.lang)}, ${T.dateText(b.d, c.lang)}, ${c.t('zeit.uhr', { zeit: T.hm(b.s) })}`;
// Mitten im Satz, zum Beispiel „Dienstag, 12. Jänner“
export const langerTag = (d, lang) => {
  const o = { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' };
  return new Intl.DateTimeFormat(T.LOC(lang, o), o).format(T.toDate(d));
};
// Namen, die der Betrieb vergeben hat, in der Sprache des Kunden
export const name = (c, b) => c.t('inhalt.leistung.' + (b.svc || b.id)) || b.sname || b.name;
// Dezenter Hinweis, sobald in dieser Sprache etwas von der KI übersetzt ist
export const kiHinweis = c => (c.ki ? c.t('wahl.ki') : '');
export const dauer = (c, n) =>
  S.dauer({ 'zeit.minuten': c.t('zeit.minuten'), 'zeit.stunden': c.t('zeit.stunden') }, n, c.lang);
export const takt = (c, r) =>
  S.takt(
    Object.fromEntries(
      ['tagen', 'woche', 'wochen', 'monat', 'monaten'].map(k => ['zeit.in.' + k, c.t('zeit.in.' + k)]),
    ),
    r,
  );
export const preis = (c, s) =>
  s.price == null
    ? s.ab
      ? c.t('preis.offen')
      : ''
    : !s.price
      ? c.t('preis.frei')
      : s.ab
        ? c.t('preis.ab', { preis: c.geld(s.price) })
        : c.geld(s.price);
// Hinweis, wenn es eine Leistung nur in einem Zeitraum gibt oder sie gerade pausiert
export const zeitraumText = (c, s) => {
  if (s?.von) return c.t('wahl.zeitraum', { tage: T.zeitraum(s.von, s.bis, c.now, c.lang) });
  const [ab, bis] = T.spanne(s, c.now);
  return ab > c.now.d && ab <= bis ? c.t('wahl.ab', { tag: T.dateText(ab, c.lang) }) : '';
};
export const angebot = now => T.SERVICES.filter(s => T.angeboten(s, now));
// Letzter Termin für den nächsten Besuch: steht nur in einem Cookie dieses Browsers
export function letzter() {
  const m = document.cookie.match(/(?:^|;\s*)letzter_termin=(\d{4}-\d\d-\d\d)\.(\d{1,4})\.([^;]+)/);
  return m && T.svc(decodeURIComponent(m[3])) ? { d: m[1], s: +m[2], svc: decodeURIComponent(m[3]) } : null;
}
