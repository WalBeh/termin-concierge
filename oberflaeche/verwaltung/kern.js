// Gemeinsames für die Verwaltung: Zeitlogik, Aufgabenliste.
import '#/logic.js';
import '#/sprache.js';
import '#/branchen.js';
import '#/nachrichten.js';
import '#/kunden.js';
import { createContext, useContext } from 'react';
import { jetzt } from '@/lib/server';
import { geld } from '@/lib/utils';
export const T = globalThis.Termin,
  N = globalThis.Nachricht,
  S = globalThis.Sprache,
  B = globalThis.Branchen,
  K = globalThis.Kunden;
export const Kontext = createContext(null),
  useApp = () => useContext(Kontext);
export const now = () => T.wien(jetzt());
export const tagText = d => `${T.dayName(d, now())}, ${T.dateText(d)}`;
export const wann = b => `${tagText(b.d)}, ${T.hm(b.s)} Uhr`;
export const kurz = b =>
  `${T.diff(now().d, b.d) < 2 && b.d >= now().d ? T.dayName(b.d, now()) : T.dayShort(b.d) + ', ' + T.dateText(b.d)}, ${T.hm(b.s)}`;
export const kommt = b => {
  const n = now();
  return b.d > n.d || (b.d === n.d && b.s > n.m);
};
export const KIND = {
  steht: 'Bestätigung',
  erinnerung: 'Erinnerung',
  verschoben: 'Neue Zeit mitteilen',
  laenger: 'Neue Dauer mitteilen',
  vorschlag: 'Vorschlag mitteilen',
  absage: 'Absage mitteilen',
  abgelehnt: 'Absage der Anfrage',
};
const NEWS = {
  neu: 'Neu online gebucht',
  abgesagt: 'Hat abgesagt',
  verschoben: 'Hat verschoben',
  zugesagt: 'Hat zugesagt',
  gewaehlt: 'Hat eine andere Zeit gewählt',
  ohne: 'Möchte keinen neuen Termin',
  still: 'Keine Antwort',
  verfallen: 'Anfrage abgelaufen',
};
// Bis wann eine Anfrage beantwortet sein muss, danach ist die Zeit wieder frei
export const antwortBis = b => {
  const w = T.wien(b.until);
  return `${w.d === now().d ? 'heute' : tagText(w.d)}, ${T.hm(w.m)} Uhr`;
};
export const eilt = b => b.until - jetzt() < 6 * 36e5;
// Beginn melden: ab 15 Minuten vorher bis zum Ende. Ende melden: sobald der Beginn gemeldet ist, der Termin aber vorbei, fertig oder vermerkt ist.
export function conciergeFaellig(b) {
  if (b.src === 'priv' || !['ok', 'done', 'no'].includes(b.st)) return null;
  const c = b.concierge || {},
    t = jetzt(),
    a = T.toMs(b.d, b.s),
    e = a + b.dur * 6e4;
  if (c.beginn) return !c.ende && (b.st !== 'ok' || t >= e) ? 'ende' : null;
  return b.st === 'ok' && t >= a - 9e5 && t < e ? 'beginn' : null;
}
// Diese Kunden rechnen noch mit ihrem alten Termin. Das steht ganz oben und bleibt, bis es erledigt ist.
export const EILIG = ['vorschlag', 'absage'];
// Alles, worum sich der Betrieb kümmern sollte: Anfragen zuerst, dann Nachrichten, dann Neuigkeiten
export function aufgaben(rows, cfg) {
  const r = [];
  for (const b of rows) {
    const melden = cfg?.concierge.an && conciergeFaellig(b);
    if (melden) r.push({ art: 'concierge', was: melden, b, p: -2 });
    if (b.st === 'req' && kommt(b)) r.push({ art: 'anfrage', b, p: 0 });
    for (const k in KIND)
      if (b.msg?.[k] === 'offen' && (EILIG.includes(k) || kommt(b)))
        r.push({ art: EILIG.includes(k) ? 'eilig' : 'nachricht', kind: k, b, p: EILIG.includes(k) ? -1 : 1 });
    // Steht die Absage einer abgelaufenen Anfrage schon in der Liste oder ist sie geschrieben, braucht es dazu keine Neuigkeit
    if (
      b.news === 'verfallen' &&
      !b.err &&
      b.phone &&
      b.msg?.abgelehnt !== 'auto' &&
      (b.msg?.abgelehnt !== 'offen' || kommt(b))
    )
      continue;
    if (NEWS[b.news] || b.err) r.push({ art: 'news', b, text: NEWS[b.news] || 'Hinweis', p: 2 });
  }
  return r.sort(
    (x, y) =>
      x.p - y.p ||
      (x.art === 'anfrage' ? x.b.until - y.b.until : 0) ||
      (x.b.d + x.b.s.toString().padStart(4, '0')).localeCompare(y.b.d + y.b.s.toString().padStart(4, '0')),
  );
}
// Was Resend zu einer E-Mail gemeldet hat. „Zugestellt“ verspricht nur, was sicher ist: Der Mailserver des Kunden hat sie angenommen.
export const POST = {
  raus: 'E-Mail verschickt',
  da: 'E-Mail zugestellt',
  spaeter: 'E-Mail verzögert',
  nicht: 'E-Mail kam nicht an',
};
const GRUND = {
  adresse: 'Die Adresse gibt es nicht, oder sie nimmt nichts an.',
  sperre: 'Resend schickt an diese Adresse nichts mehr, meist weil dort schon einmal eine E-Mail zurückkam.',
  voll: 'Das Postfach war nicht erreichbar, vielleicht ist es voll.',
  limit: 'Bei Resend ist die Höchstzahl an E-Mails erreicht.',
  versand: 'Resend konnte sie nicht verschicken. Prüf dort dein Konto und deine Domain.',
};
export const grund = p => GRUND[p?.grund] || '';
// Warum der Betrieb selbst schreiben oder anrufen muss, sonst nichts. kind: die Nachricht, bei einer Anfrage die mit dem Bestätigungslink
export function nichtDa(b, kind = 'bestaetigen') {
  const p = b.post?.[kind];
  if (p?.st === 'nicht')
    return `Die E-Mail an ${b.email} kam nicht an. ${grund(p)}${kind === 'bestaetigen' ? ' Damit fehlte der Link zum Bestätigen, deshalb ist die Buchung jetzt eine Anfrage.' : ''}`;
  return b.mailTot ? `An ${b.email} kommt keine E-Mail an.` : '';
}
// Geht diese Nachricht automatisch raus? Dann muss der Betrieb nichts schreiben.
export const vonSelbst = (on, b, kind) =>
  b.email && !b.mailTot && on.mail
    ? 'E-Mail'
    : b.via === 'wa' && b.phone && on.waFrei?.includes(kind)
      ? 'WhatsApp'
      : null;
// Was am selben Tag davor und danach steht, damit man beim Bestätigen nicht erst im Kalender nachsehen muss
export function umfeld(rows, b) {
  const l = rows.filter(x => x.d === b.d && x.id !== b.id && T.active(x)).sort((x, y) => x.s - y.s),
    wer = x => (x.src === 'priv' ? x.name || 'eigene Zeit' : x.name);
  const v = l.filter(x => x.s <= b.s).at(-1),
    n = l.find(x => x.s > b.s);
  return l.length
    ? [v && `Davor ${wer(v)}, bis ${T.hm(v.s + v.dur)} Uhr`, n && `Danach ${wer(n)}, ab ${T.hm(n.s)} Uhr`].filter(
        Boolean,
      )
    : ['Bisher der einzige Termin an diesem Tag'];
}
// Was in den Einstellungen noch fehlt: [Seite, kurzer Text]. Nur Dinge, die Kunden merken oder die ins Impressum müssen.
export function fehlend({ cfg, on, luecken: ohne = {}, sprachen }) {
  const s = cfg.salon,
    r = [],
    da = k => String(s[k] || '').trim(),
    n = [
      ['owner', 'dein voller Name'],
      ['street', 'die Straße'],
      ['city', 'PLZ und Ort'],
      ['phone', 'die Telefonnummer'],
      ['email', 'deine E-Mail-Adresse'],
    ]
      .filter(([k]) => !da(k))
      .map(x => x[1]);
  if (n.length)
    r.push([
      'betrieb',
      `Bei „Dein Betrieb“ fehlt ${n.length > 1 ? n.slice(0, -1).join(', ') + ' und ' + n.at(-1) : n[0]}.`,
    ]);
  if (!Object.values(cfg.open).some(Boolean)) r.push(['zeiten', 'Kein Tag ist geöffnet, deshalb kann niemand buchen.']);
  if (cfg.web && !T.SERVICES.some(s => T.angeboten(s, now())))
    r.push(['leistungen', 'Alle Angebote sind aus oder vorbei, deshalb kann niemand online buchen.']);
  if (cfg.mail.from && !cfg.mail.aus && !on.mail)
    r.push(['mail', 'E-Mail ist noch nicht fertig eingerichtet. Schick dir eine Testmail.']);
  if (cfg.dep.on && !on.dep) r.push(['dep', 'Die Anzahlung ist eingeschaltet, aber Stripe ist noch nicht verbunden.']);
  if (on.waNeu) r.push(['wa', 'Für automatisches WhatsApp gibt es neue Nachrichten. Reich sie bei Meta ein.']);
  if (cfg.wa.on && !on.wa) r.push(['wa', 'Automatisches WhatsApp wartet noch auf die Freigabe von Meta.']);
  for (const [code, z] of Object.entries(ohne))
    if (z)
      r.push([
        'sprachen',
        `${sprachen.find(x => x.code === code)?.name || code}: ${z === 1 ? 'Ein Text ist' : `${z} Texte sind`} noch nicht übersetzt.`,
      ]);
  return r;
}
// Was die App dem Betrieb für eine Leistung vorschlägt: nur Tage, an denen es sie gibt. Ist sie ganz aus oder vorbei, zählt jeder Tag.
export const regel = b => {
  const s = T.svc(b.svc || b.id) || b;
  return T.angeboten(s, now()) ? s : undefined;
};
// Rhythmus einer Leistung, ohne eigenen gelten fünf Wochen. In Worten passend nach „in“: 10 Tagen, einem Monat
export const rhythmus = svc => T.svc(svc)?.rhythmus || { n: 5, e: 'w' };
export const takt = ({ n, e }) =>
  n === 1 ? { w: 'einer Woche', m: 'einem Monat' }[e] : `${n} ${{ t: 'Tagen', w: 'Wochen', m: 'Monaten' }[e]}`;
// Dasselbe nach „kommt“: alle 5 Wochen, jeden Monat
export const alleN = ({ n, e }) =>
  n === 1
    ? { t: 'jeden Tag', w: 'jede Woche', m: 'jeden Monat' }[e]
    : `alle ${n} ${{ t: 'Tage', w: 'Wochen', m: 'Monate' }[e]}`;
export const tagKurz = d => T.zeitraum(d, d, now());
// Stand einer Leistung in Worten. aus: Kunden können sie heute nicht buchen, weil sie abgeschaltet ist.
export function stand(s) {
  const n = now(),
    p = s.pause,
    vorbei = !!s.bis && s.bis < n.d,
    weg = !!p?.ab && p.ab <= n.d,
    aus = !!p && !weg && p.von <= n.d;
  const r = s.von ? [vorbei ? `vorbei seit ${tagKurz(s.bis)}` : `nur ${T.zeitraum(s.von, s.bis, n)}`] : [];
  if (p && !weg && !vorbei)
    r.push(
      aus
        ? p.ab
          ? `aus, ab ${tagKurz(p.ab)} wieder da`
          : 'aus'
        : p.ab
          ? `Pause ${T.zeitraum(p.von, T.add(p.ab, -1), n)}`
          : `aus ab ${tagKurz(p.von)}`,
    );
  return { vorbei, aus, text: r.join(', ') };
}
export function luecken(rows, d, plaetze) {
  const o = T.hours(d),
    n = now();
  if (!o || d < n.d) return [];
  let t = d === n.d ? Math.max(o[0], Math.ceil(n.m / 15) * 15) : o[0];
  const r = [],
    min = Math.min(15, T.cfg.dur);
  for (const [a, b] of T.busy(rows, d, null, plaetze)) {
    if (a - t >= min) r.push([t, a]);
    t = Math.max(t, b);
  }
  if (o[1] - t >= min) r.push([t, o[1]]);
  return r;
}
export const dauer = n => (n < 60 ? `${n} Min.` : `${Math.floor(n / 60)} Std.${n % 60 ? ` ${n % 60} Min.` : ''}`);
export const DAUERN = [5, 10, 15, 20, 25, 30, 40, 45, 50, 60, 75, 90, 105, 120, 150, 180, 240, 300, 360, 480];
export const preis = (s, land) =>
  s.price == null ? (s.ab ? 'nach Aufwand' : '') : !s.price ? 'kostenlos' : (s.ab ? 'ab ' : '') + geld(s.price, land);
