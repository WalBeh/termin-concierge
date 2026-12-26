// Übersetzung mit KI. Läuft nach dem Speichern im Hintergrund. Speichern, Anzeigen und Buchen warten nie darauf. Klappt sie nicht, sehen Kunden das Original.
import * as D from '../dienste.js';
import { KI_PAKET } from '../uebersetzer.js';
import { B } from './gemeinsam.js';
import { DAY, MIN, must } from './hilfen.js';
import { alleSprachen, eigenesPaket, kiGemerkt, kiQuelle, kiTexte, vonHand } from './sprachen.js';
import { KI_AM_TAG, KI_VERSUCHE, KI_ZUGLEICH } from './vorgaben.js';

// Der Betrieb schreibt in seiner Standardsprache. Ist die nicht Deutsch, tippt er vielleicht trotzdem Deutsch, dann entscheidet die KI je Text.
export function kiZiele(c) {
  return c.uebersetzen && c.sprachen.an.length > 1
    ? c.sprachen.an.filter(x => !(/^de/.test(c.sprachen.std) && /^de/.test(x)))
    : [];
}

export function kiOffen(salon, c) {
  const sv = salon.speicher.get('sv', 0);
  if (salon.kiMerk?.sv === sv) return salon.kiMerk.l;
  const l = kiZiele(c)
    .map(code => {
      const q = kiQuelle(code, c),
        t = vonHand(salon, code, c),
        ki = kiGemerkt(salon, code);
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
  salon.kiMerk = { sv, l };
  return l;
}

export function starteUebersetzung(salon) {
  if (salon.halt) return; // angehalten: nichts verschicken
  return (salon.kiLauf ||= kiRunde(salon).finally(() => {
    salon.kiLauf = null;
  }));
}

export async function kiRunde(salon) {
  for (let i = 0; i < 80; i++) {
    const c = salon.speicher.cfg(),
      l = kiOffen(salon, c),
      stand = salon.speicher.get('kiStand');
    if (!l.length) {
      if (stand) {
        salon.speicher.del('kiStand');
        salon.push(c);
      }
      break;
    }
    if (stand?.ab > Date.now()) break;
    const fehler = (await Promise.allSettled(l.slice(0, KI_ZUGLEICH).map(o => kiSprache(salon, o, c))))
      .filter(r => r.status === 'rejected')
      .map(r => r.reason);
    if (!fehler.length) {
      if (stand) {
        salon.speicher.del('kiStand');
        salon.push();
      }
      continue;
    }
    const n = (stand?.n || 0) + 1,
      voll = fehler.some(e => e.code === 'kontingent');
    if (!fehler.every(e => e instanceof D.DienstFehler)) console.error('Übersetzung: ' + fehler[0]?.name);
    salon.speicher.set('kiStand', {
      n,
      grund: voll ? 'kontingent' : 'dienst',
      ab: voll ? D.neuerTag() + Math.random() * 20 * MIN : Date.now() + MIN * 5 ** Math.min(n, 4),
    });
    salon.push();
    break;
  }
  await salon.wake();
}

export async function kiSprache(salon, { code, keys }, c) {
  if (!salon.speicher.limit('ki', KI_AM_TAG, DAY))
    throw new D.DienstFehler('Für heute sind es genug Übersetzungen.', 429, 'kontingent');
  const q = kiQuelle(code, c),
    texte = Object.fromEntries(keys.slice(0, KI_PAKET).map(k => [k, q[k]])),
    gut = await D.uebersetze(
      salon.env,
      alleSprachen(salon, c).find(x => x.code === code),
      texte,
      c.salon.taetigkeit,
    );
  // Inzwischen kann der Betrieb weitergearbeitet haben. Behalten wird, was noch zum Original passt.
  const jetzt = kiQuelle(code, salon.speicher.cfg()),
    ki = Object.fromEntries(Object.entries(kiGemerkt(salon, code)).filter(([k, x]) => x.von === jetzt[k]));
  for (const [k, von] of Object.entries(texte))
    if (jetzt[k] === von) ki[k] = gut[k] ? { von, text: gut[k] } : { von, nein: (ki[k]?.nein || 0) + 1 };
  salon.speicher.set('ki:' + code, ki);
  salon.speicher.texteNeu();
  salon.push();
}

// Für die Verwaltung: ein Angebot in allen Sprachen, und woher der Text stammt. eigen: vom Betrieb, ki: automatisch, fest: mitgeliefert, null: Kunden sehen das Original
export function uebersetzungenVon(salon, id) {
  const c = salon.speicher.cfg(),
    s = c.services.find(x => x.id === id);
  must(s, 'Dieses Angebot gibt es nicht.', 404);
  const an = c.sprachen.an.filter(x => x !== c.sprachen.std && !(/^de/.test(c.sprachen.std) && /^de/.test(x)));
  return {
    sprachen: an.map(code => {
      const e = eigenesPaket(salon, code)?.texte || {},
        t = vonHand(salon, code, c),
        ki = c.uebersetzen ? kiTexte(salon, code, c) : {},
        { name, flagge } = alleSprachen(salon, c).find(x => x.code === code);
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
