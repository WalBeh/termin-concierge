// Prüft, was der Betrieb in den Einstellungen ändert, und legt die Bilder zu Angeboten ab.
import * as K from '../krypto.js';
import { F, T } from './gemeinsam.js';
import { bildAus, isDay, isMail, isMin, must, str } from './hilfen.js';
import { waOn } from './kanaele.js';
import { alleSprachen } from './sprachen.js';
import { START } from './vorgaben.js';

const kennung = (x, p) => (/^[a-z][a-z0-9_-]{0,30}$/.test(x || '') ? x : p + K.code(6).toLowerCase()),
  symbol = x => (/^[a-z][a-z0-9-]{1,40}$/.test(x || '') ? x : 'calendar-days'),
  einmal = l => must(new Set(l.map(x => x.id)).size === l.length, 'Ungültig.'),
  geld = (x, t) => {
    const p = typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN;
    must(Number.isFinite(p) && p >= 0 && p <= 20000, t);
    return Math.round(p * 100) / 100;
  },
  pick = (v, list, t) => {
    must(list.includes(v), t);
    return v;
  };

// Zu jeder Einstellung die Prüfung. n ist der neue Stand, in den sie schreibt, v der Wunsch des Betriebs, c der bisherige Stand.
const PRUEFUNG = {
  open(n, v) {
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
  },
  plaetze(n, v) {
    n.plaetze = pick(v, [1, 2, 3, 4, 5, 6], 'Bitte prüf die Zahl der Termine gleichzeitig.');
  },
  slot(n, v) {
    must(Number.isInteger(v) && v >= 5 && v <= 480 && v % 5 === 0, 'Bitte prüf die Slotlänge.');
    n.slot = v;
  },
  sicher(n, v) {
    must(Number.isInteger(v) && v >= -50 && v <= 100, 'Die Sicherheit geht von -50 bis +100 Prozent.');
    n.sicher = v;
  },
  land(n, v) {
    n.land = pick(v, ['AT', 'DE', 'CH'], 'Dieses Land kennt die App nicht.');
  },
  look(n, v) {
    n.look = {
      ...n.look,
      design: /^[a-z][a-z0-9-]{0,30}$/.test(v?.design ?? n.look.design) ? (v?.design ?? n.look.design) : 'shadcn',
      icon: symbol(v?.icon ?? n.look.icon),
      farbe: String(v?.farbe ?? n.look.farbe).toLowerCase(),
      titelPos: Math.round(Math.max(0, Math.min(100, Number(v?.titelPos ?? n.look.titelPos) || 0))),
    };
    must(F.ok(n.look.farbe), 'Bitte prüf die Farbe.');
  },
  sprachen(n, v, { c, salon }) {
    const da = alleSprachen(salon, c).map(s => s.code),
      an = [...new Set(Array.isArray(v?.an) ? v.an : [])].filter(x => da.includes(x));
    must(da.includes(v?.std), 'Diese Sprache gibt es nicht.');
    n.sprachen = { std: v.std, an: [v.std, ...an.filter(x => x !== v.std)] };
  },
  felder(n, v) {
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
  },
  produkte(n, v) {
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
  },
  cancel(n, v) {
    n.cancel = pick(v, [0, 12, 24, 48, 72], 'Bitte prüf die Absagefrist.');
  },
  anfrageFrist(n, v) {
    n.anfrageFrist = pick(v, [12, 24, 48, 72, 168], 'Bitte prüf die Frist für Anfragen.');
  },
  concierge(n, v) {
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
  },
  setup(n, v) {
    n.setup = Math.max(n.setup, pick(v, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 'Ungültig.'));
  },
  prof(n, v) {
    n.prof = { max: pick(v?.max, [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20], 'Ungültig.') };
  },
  std(n, v) {
    n.std = String(v);
  },
  profile(n, v) {
    const hoechst = x => {
      must(x === null || (Number.isInteger(x) && x >= 0 && x <= 20), 'Bitte prüf, wie viele Termine online gehen.');
      return x;
    };
    must(Array.isArray(v) && v.length >= 1 && v.length <= 12, 'Es braucht mindestens ein und höchstens 12 Profile.');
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
  },
  services(n, v, { c, salon, bilder }) {
    must(Array.isArray(v) && v.length >= 1 && v.length <= 30, 'Es braucht mindestens ein und höchstens 30 Angebote.');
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
        !von || T.diff(salon.speicher.now().d, von) <= 365,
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
      if (s.bildNeu) bilder[id] = { gross: bildAus(s.bildNeu.gross, 400000), klein: bildAus(s.bildNeu.klein, 150000) };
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
  },
  salon(n, v) {
    for (const f of Object.keys(START.salon)) if (f in v) n.salon[f] = str(v[f], f === 'ueber' ? 500 : 100);
    must(n.salon.name.length >= 2, 'Bitte gib den Namen deines Betriebs ein.');
    must(!n.salon.whatsapp || T.phoneOk(n.salon.whatsapp), 'Bitte prüf die WhatsApp-Nummer.');
    must(!n.salon.email || isMail(n.salon.email), 'Bitte prüf deine E-Mail-Adresse.');
  },
  mail(n, v, { c }) {
    if (typeof v?.aus === 'boolean') n.mail = { ...n.mail, aus: v.aus };
    if (v?.from === undefined) return;
    const f = str(v.from, 140),
      a = f.match(/<([^<>]+)>$/)?.[1] || f;
    must(isMail(a), 'Bitte prüf den Absender, zum Beispiel termine@deine-domain.at.');
    const from = f.includes('<') ? f : `${n.salon.name.replace(/[<>"]/g, '')} <${f}>`;
    n.mail = { ...n.mail, from, ok: from === c.mail.from && c.mail.ok };
  },
  dep(n, v, { salon }) {
    const a = Number(v?.amount ?? n.dep.amount);
    must(Number.isInteger(a) && a >= 1 && a <= 200, 'Bitte prüf die Höhe der Anzahlung.');
    must(
      !v.on || (salon.speicher.has('stripe') && salon.speicher.has('stripeHook')),
      'Trag zuerst den Stripe-Schlüssel ein.',
    );
    n.dep = { on: v.on === true, amount: a };
  },
  wa(n, v, { c, salon }) {
    const f = x => {
      const s = str(x, 30);
      must(!s || /^\d{5,30}$/.test(s), 'Die beiden Meta-Nummern bestehen nur aus Ziffern.');
      return s;
    };
    const phoneId = f(v.phoneId ?? n.wa.phoneId),
      wabaId = f(v.wabaId ?? n.wa.wabaId),
      gleich = phoneId === c.wa.phoneId && wabaId === c.wa.wabaId;
    must(
      !v.on || (gleich && salon.speicher.has('wa') && waOn(salon, { ...c, wa: { ...c.wa, on: true } })),
      'Erst müssen alle Vorlagen von Meta freigegeben sein.',
    );
    n.wa = { on: v.on === true, phoneId, wabaId };
    if (!gleich) salon.speicher.del('waOk');
  },
  bot(n, v) {
    n.bot = { site: str(v?.site, 80) };
  },
};
for (const k of ['web', 'frei', 'adrSpaet', 'aboNeutral', 'uebersetzen'])
  PRUEFUNG[k] = (n, v) => {
    n[k] = v === true;
  };

// Prüft jede Einstellung einzeln und übernimmt nur Bekanntes. Neue Bilder kommen nach bilder, gespeichert werden sie erst, wenn alles stimmt.
export function pruefeEinstellungen(salon, c, set, bilder = {}) {
  const n = structuredClone(c);
  for (const [k, v] of Object.entries(set)) {
    must(Object.hasOwn(PRUEFUNG, k), 'Unbekannte Einstellung.');
    PRUEFUNG[k](n, v, { salon, c, bilder });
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

// Neue Bilder zu Angeboten speichern und löschen, was zu keinem Angebot mehr gehört
export function legeBilder(salon, c, neu = {}) {
  for (const id in neu) salon.speicher.set('bild:' + id, neu[id]);
  const da = new Set(c.services.filter(s => s.bild).map(s => 'bild:' + s.id));
  for (const k in salon.speicher.werte('bild:')) if (!da.has(k)) salon.speicher.del(k);
}
