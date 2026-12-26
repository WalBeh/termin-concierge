// Aktuelle Einstellungen des Betriebs (Öffnungszeiten, Leistungen, Land, Slot, Sicherheit) und Regeln zu Buchbarkeit und Telefonnummern.
import { add, feiertag, wd } from './zeit.js';

export const STEP = 15,
  HORIZON = 56,
  WEB_LEAD = 60;

// Vom Betrieb änderbar: Wochentag (0 = Sonntag) auf [von, bis, Pause von, Pause bis] in Minuten, Absagefrist in Stunden,
// plaetze: wie viele Termine gleichzeitig möglich sind.
// slot: übliche Länge eines Termins in Minuten, gilt für jede Leistung ohne eigene Dauer. sicher: Sicherheit in Prozent,
// +20 verplant je Termin mehr Zeit als angegeben, -20 weniger, dann passen mehr hinein. cfg.dur ist die kürzeste verplante Zeit.
export const OPEN = {},
  SERVICES = [],
  cfg = { dur: 60, cancel: 48, plaetze: 1, land: 'AT', slot: 60, sicher: 0 };

export const DEFAULTS = {
  open: { 1: [540, 1020], 2: [540, 1020], 3: [540, 1020], 4: [540, 1020], 5: [540, 1020] },
  cancel: 48,
  away: [],
  frei: true,
  land: 'AT',
  plaetze: 1,
  slot: 60,
  sicher: 0,
};

// Suchwörter für die schnelle Eingabe. Jede Leistung wird außerdem an ihrem Namen erkannt.
const WORDS = {
  herren: 'herrenschnitt|haarschnitt|haare schneiden|schneiden|schnitt|herren',
  bartschnitt: 'schnitt (?:und|&|\\+|mit) bart|haare (?:und|&|\\+|mit) bart|komplett',
  bart: 'bartpflege|bart|rasur|rasieren',
  kinder: 'kinderschnitt|kinder|kind|bub|sohn',
  damen: 'damenschnitt|damen|waschen(?:,)? schneiden(?:,)? föhnen|föhnen',
  farbe: 'farbe (?:und|&|\\+) schnitt|farbe|färben|strähnen|tönung',
  reifen: 'reifen|räder',
  pickerl: 'pickerl|begutachtung|tüv',
  stoerung: 'störung|kurzschluss|notfall',
  kontrolle: 'kontrolle|kontrolltermin',
  befund: 'befund',
};

// Verplante Zeit für eine Dauer: ab einer halben Stunde auf 5 Minuten gerundet, damit die Uhrzeiten rund bleiben
export const planen = (dur, sicher = cfg.sicher) => {
  const x = dur * (1 + sicher / 100);
  return Math.max(5, x >= 30 ? Math.round(x / 5) * 5 : Math.round(x));
};
// Zeit, die ein Termin im Kalender belegt, samt Puffer danach (Anfahrt, Aufräumen). Steht beim Termin fest und ändert sich später nicht mehr.
export const span = b => b.plan ?? (b.dur || 60) + (b.puf || 0);
export const svc = id => SERVICES.find(s => s.id === id);

function setServices(list) {
  const quote = n => n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  SERVICES.splice(
    0,
    SERVICES.length,
    ...list.map(s => {
      const dur = s.dur || cfg.slot;
      return {
        ...s,
        dur,
        plan: s.plan ?? planen(dur) + (s.puf || 0),
        words: quote(s.name) + (WORDS[s.id] ? '|' + WORDS[s.id] : ''),
      };
    }),
  );
}

export function configure(c) {
  for (const k in OPEN) delete OPEN[k];
  Object.assign(OPEN, c.open);
  cfg.cancel = c.cancel;
  cfg.away = c.away || [];
  cfg.frei = c.frei !== false;
  cfg.land = c.land || 'AT';
  cfg.plaetze = c.plaetze || 1;
  cfg.slot = c.slot || 60;
  cfg.sicher = c.sicher || 0;
  if (c.services) setServices(c.services);
  cfg.dur = SERVICES.length ? Math.min(...SERVICES.map(span)) : 60;
}

export const holiday = d => feiertag(d, cfg.land);
// Urlaub oder andere geschlossene Tage: [{ id, from, to, note }]. Die Notiz darf der Server nie an Kunden schicken.
export const awayOn = d =>
  (cfg.away || []).find(a => a.from <= d && d <= a.to) ||
  (cfg.frei && holiday(d) ? { from: d, to: d, note: holiday(d), feiertag: true } : undefined);
export const hours = d => (awayOn(d) ? undefined : OPEN[wd(d)]);

// Wann eine Leistung online buchbar ist. Es zählt der Tag des Termins, nicht der Tag der Buchung.
// von, bis: gibt es nur in diesem Zeitraum. pause { von, ab }: abgeschaltet ab dem Tag von, ab dem Tag ab wieder da, ab null = bis der Betrieb sie einschaltet.
export const passt = (s, d) =>
  !s || ((!s.von || (s.von <= d && d <= s.bis)) && !(s.pause && s.pause.von <= d && (!s.pause.ab || d < s.pause.ab)));
// Erster und letzter Tag für Kunden: acht Wochen ab heute, bei einem späteren Zeitraum acht Wochen ab dessen Beginn, nie mehr als ein Jahr voraus. Erster nach letztem = gar nicht.
export function spanne(s, now) {
  let von = s?.von > now.d ? s.von : now.d;
  const bis = [add(von, HORIZON), add(now.d, 365), s?.bis || '9999-12-31'].sort()[0];
  while (von <= bis && !passt(s, von)) von = add(von, 1);
  return [von, bis];
}
export const buchbar = (s, d, now) => {
  const [von, bis] = spanne(s, now);
  return von <= d && d <= bis && passt(s, d);
};
export const angeboten = (s, now) => {
  const [von, bis] = spanne(s, now);
  return von <= bis;
};

// Einheitliche Nummer, egal ob 0664… oder +43 664…; ohne Vorwahl gilt das Land des Betriebs
const VORWAHL = { AT: '+43', DE: '+49', CH: '+41' };
export const phoneKey = p =>
  p
    .replace(/\(0\)/, '')
    .replace(/[^\d+]/g, '')
    .replace(/^00/, '+')
    .replace(/^0/, VORWAHL[cfg.land] || '+43');
export const phoneOk = p => /^\+[1-9]\d{7,14}$/.test(phoneKey(p));
// Festnetz bekommt kein WhatsApp. Bei anderen Ländern lässt sich das nicht erkennen.
export const mobil = p => {
  const k = phoneKey(p || '');
  return phoneOk(p || '') && (!/^\+(43|49|41)/.test(k) || /^\+(436|491[567]|417[4-9])/.test(k));
};
