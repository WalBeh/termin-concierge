// Sprachpakete, einzelne Texte und die Übersetzung mit KI.
import { PAKETE, vorlage } from '../../pakete.js';
import { S } from '../gemeinsam.js';
import { HOUR, json, must, str, str2 } from '../hilfen.js';
import { alleSprachen, eigenesPaket, kiGemerkt, kiTexte } from '../sprachen.js';
import { kiZiele } from '../uebersetzung.js';

export const aktionen = {
  // Sprachpaket einlesen. Mit probe wird nur geprüft und berichtet.
  sprache(salon, x, { c }) {
    const p = S.lies(str2(x.md, 200000)),
      q = S.pruefe(p, vorlage(c));
    must(!q.fehler.length, q.fehler.join(' '));
    const { code } = p.meta,
      gut = Object.fromEntries(
        Object.entries(p.texte)
          .filter(([k]) => !q.unbekannt.includes(k) && !q.falsch.includes(k))
          .map(([k, v]) => [k, str(v, 1200)]),
      );
    const out = {
      code,
      name: p.meta.name,
      flagge: p.meta.flagge,
      da: !!(PAKETE[code] || eigenesPaket(salon, code)),
      anzahl: Object.keys(gut).length,
      fehlt: q.fehlt,
      unbekannt: q.unbekannt,
      falsch: q.falsch,
    };
    if (x.probe) return json({ ok: true, ...out });
    must(eigenesPaket(salon, code) || alleSprachen(salon, c).length < 40, 'Mehr als 40 Sprachen gehen nicht.');
    const alt = { ...PAKETE[code]?.texte },
      neu = PAKETE[code] ? Object.fromEntries(Object.entries(gut).filter(([k, v]) => alt[k] !== v)) : gut;
    const e = eigenesPaket(salon, code)?.texte || {},
      ki = kiTexte(salon, code, c);
    for (const k in neu) if (!(k in e) && ki[k] === neu[k]) delete neu[k]; // was die KI geschrieben hat, wird durch Herunterladen und Einfügen nicht zu einem eigenen Text
    salon.speicher.set('sprache:' + code, {
      meta: { code, name: str(p.meta.name, 40), flagge: p.meta.flagge },
      texte: neu,
    });
    salon.speicher.texteNeu();
    return out;
  },
  spracheText(salon, x, { c }) {
    // einzelnen Text ändern, leer = zurück zum mitgelieferten
    const v = vorlage(c),
      m = alleSprachen(salon, c).find(s => s.code === x.code);
    must(m && x.key in v, 'Diesen Text gibt es nicht.');
    const e = eigenesPaket(salon, x.code) || {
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
    salon.speicher.set('sprache:' + x.code, e);
    salon.speicher.texteNeu();
  },
  kiJetzt(salon, x, { c }) {
    // auf Wunsch gleich noch einmal, auch was die KI schon aufgegeben hatte
    must(
      salon.speicher.limit('kiJetzt', 10, HOUR),
      'Das hast du gerade schon ein paar Mal versucht. Bitte warte eine Stunde.',
      429,
    );
    salon.speicher.del('kiStand');
    for (const code of kiZiele(c))
      salon.speicher.set(
        'ki:' + code,
        Object.fromEntries(Object.entries(kiGemerkt(salon, code)).filter(([, v]) => v.text)),
      );
    salon.speicher.texteNeu();
  },
  spracheWeg(salon, x, { c }) {
    must(PAKETE[x.code] || !c.sprachen.an.includes(x.code), 'Schalte die Sprache zuerst aus.');
    salon.speicher.del('sprache:' + x.code);
    if (!PAKETE[x.code]) salon.speicher.del('ki:' + x.code);
    salon.speicher.texteNeu();
  },
};
