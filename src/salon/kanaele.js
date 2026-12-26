// Welche Wege gerade offen sind: E-Mail, automatisches WhatsApp, Anzahlung.
import { fremd } from '../pakete.js';
import { N, S } from './gemeinsam.js';
import { texteIn } from './sprachen.js';
import { FELDER, WA_EXTRA, WA_KINDS } from './vorgaben.js';

// aus: vom Betrieb abgeschaltet, Schlüssel und Absender bleiben gespeichert
export function mailOn(salon, c) {
  return !!(c.mail.ok && !c.mail.aus && salon.speicher.has('resend'));
}

// Kann dieser Kunde gerade automatisch E-Mail bekommen? mailTot: Resend hat gemeldet, dass an der Adresse nichts ankommt.
export function mailAn(salon, b, c) {
  return !!(b.email && !b.mailTot && mailOn(salon, c));
}

// Nur an, solange Meta genau die heutigen Texte freigegeben hat
export function waOn(salon, c) {
  if (!c.wa.on || !salon.speicher.has('wa')) return false;
  const ok = salon.speicher.get('waOk', []);
  return Array.isArray(ok) && vorlagen(salon, c).every(v => WA_EXTRA.includes(v.kind) || ok.includes(v.name));
}

export function waFrei(salon, c) {
  const ok = salon.speicher.get('waOk', []);
  return waOn(salon, c) ? WA_KINDS.filter(k => vorlagen(salon, c).every(v => v.kind !== k || ok.includes(v.name))) : [];
}

export function depOn(salon, c) {
  return !!(c.dep.on && salon.speicher.has('stripe') && salon.speicher.has('stripeHook'));
}

// WhatsApp-Vorlagen für alle aktiven Sprachen. Der Name enthält eine Prüfsumme: Ändert sich ein Text, braucht es eine neue Freigabe.
export function vorlagen(salon, c) {
  const merk = [salon.speicher.get('sv', 0), c.salon.name, c.base, c.sprachen.an.join()].join('|');
  if (salon.wv?.merk === merk) return salon.wv.l;
  const l = c.sprachen.an.flatMap(code => {
    const t = texteIn(salon, code, c);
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
      for (const x of body + button + c.base + (kind === 'absage' ? '#t' : '')) h = ((h * 33) ^ x.charCodeAt(0)) >>> 0;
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
  salon.wv = { merk, l };
  return l;
}
