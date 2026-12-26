// Sprachpakete sind Markdown-Dateien: ein Kopf mit code, name und flagge, danach Zeilen der Form „- schluessel: Text“.
// Dieses Modul liest, schreibt und prüft sie. Es läuft im Browser und auf dem Server.
(function (root) {
  const CODE = /^[a-z]{2,3}(-[a-z0-9]{2,8})?$/;
  const platzhalter = s => [...new Set(s.match(/\{[a-z]+\}/g) || [])].sort().join(' ');

  // Verzeiht typische Eigenheiten von KI-Antworten: Text davor und danach, Code-Zäune, fette Schlüssel, andere Listenzeichen
  function lies(md) {
    const meta = {},
      texte = {};
    let letzter = null;
    for (const roh of String(md).replace(/\r/g, '').split('\n')) {
      if (/^\s*(```|~~~)/.test(roh) || /^\s*---\s*$/.test(roh) || /^\s*#/.test(roh) || !roh.trim()) {
        letzter = null;
        continue;
      }
      const m = roh.match(/^\s*[-*+]\s+[`*_]*([a-z][a-z0-9_-]*(?:\.[a-z0-9_-]+)+)[`*_]*\s*:[*_]*\s*(.*)$/i);
      if (m) {
        letzter = m[1].toLowerCase();
        texte[letzter] = m[2].trim();
        continue;
      }
      const k = roh.match(/^\s*(code|name|flagge)\s*:\s*(.+)$/i);
      if (k && !Object.keys(texte).length) {
        meta[k[1].toLowerCase()] = k[2].trim().replace(/^["'`]|["'`]$/g, '');
        continue;
      }
      if (letzter && /^\s{2,}\S/.test(roh)) texte[letzter] = (texte[letzter] + ' ' + roh.trim()).trim();
    }
    for (const x in texte) if (!texte[x]) delete texte[x];
    if (meta.code) meta.code = meta.code.toLowerCase().replace('_', '-');
    if (meta.flagge) meta.flagge = meta.flagge.toLowerCase();
    return { meta, texte };
  }
  // Überschriften und Reihenfolge kommen aus der Vorlage, damit jedes Paket gleich aussieht
  function gliederung(md) {
    const l = [];
    let titel = '';
    for (const z of md.split('\n')) {
      const h = z.match(/^##\s+(.+)/),
        k = z.match(/^-\s+([\w.-]+):/);
      if (h) titel = h[1].trim();
      else if (k) l.push([k[1], titel]);
    }
    return l;
  }
  function schreibe(meta, texte, plan, mitLeeren) {
    let r = `---\ncode: ${meta.code}\nname: ${meta.name}\nflagge: ${meta.flagge}\n---\n`,
      titel = null;
    const da = new Set();
    for (const [k, t] of plan) {
      da.add(k);
      if (texte[k] == null && !mitLeeren) continue;
      if (t !== titel) {
        r += `\n## ${t}\n\n`;
        titel = t;
      }
      r += `- ${k}: ${texte[k] ?? ''}\n`;
    }
    const rest = Object.keys(texte).filter(k => !da.has(k));
    if (rest.length) r += '\n## Weitere\n\n' + rest.map(k => `- ${k}: ${texte[k]}\n`).join('');
    return r;
  }
  // vorlage: alle Texte der Ausgangssprache
  function pruefe(p, vorlage) {
    const fehler = [],
      falsch = [],
      fehlt = Object.keys(vorlage).filter(k => !p.texte[k]),
      unbekannt = Object.keys(p.texte).filter(k => !(k in vorlage));
    if (!CODE.test(p.meta.code || '')) fehler.push('Im Kopf fehlt ein gültiger Sprachcode, zum Beispiel „code: it“.');
    if (!p.meta.name) fehler.push('Im Kopf fehlt der Name der Sprache, zum Beispiel „name: Italiano“.');
    if (!/^[a-z]{2}(-[a-z]{2,3})?$/.test(p.meta.flagge || ''))
      fehler.push('Im Kopf fehlt die Flagge als Länderkürzel, zum Beispiel „flagge: it“.');
    if (!Object.keys(p.texte).length)
      fehler.push('Es wurden keine Texte gefunden. Jede Zeile muss so aussehen: „- start.titel: Text“.');
    for (const k in p.texte) if (k in vorlage && platzhalter(p.texte[k]) !== platzhalter(vorlage[k])) falsch.push(k);
    return { fehler, fehlt, unbekannt, falsch };
  }
  const auftrag = (ziel, md) => `Übersetze dieses Sprachpaket einer Terminbuchung in die Sprache: ${ziel}.

Regeln:
- Gib nur das fertige Markdown zurück, in einem Code-Block, ohne Erklärung.
- Behalte jede Zeile, jeden Schlüssel links vom Doppelpunkt und die Überschriften genau so. Übersetze nur den Text rechts vom Doppelpunkt.
- Platzhalter in geschweiften Klammern wie {betrieb} oder {n} bleiben unverändert. Stell sie im Satz dorthin, wo sie sprachlich passen.
- Setz im Kopf code (z. B. it), name (die Sprache in ihrer eigenen Schreibweise, z. B. Italiano) und flagge (Länderkürzel aus zwei Buchstaben, z. B. it) passend zur neuen Sprache.
- Schreib freundlich, kurz und natürlich, so wie ein guter örtlicher Betrieb mit seinen Kunden spricht. Knöpfe bleiben kurz.

${md}`;
  const fuelle = (s, a = {}) => String(s).replace(/\{([a-z]+)\}/g, (m, k) => a[k] ?? m);
  // Dauer in Worten: 45 Min., 90 Min., 2,5 Std., 2 Std. 10 Min.
  function dauer(tx, n, lang) {
    const min = n => fuelle(tx['zeit.minuten'], { n }),
      std = n => fuelle(tx['zeit.stunden'], { n: n.toLocaleString(root.Termin.LOC(lang)) });
    return n < 60 || (n % 60 && n < 120) ? min(n) : n % 30 ? `${std(Math.floor(n / 60))} ${min(n % 60)}` : std(n / 60);
  }
  // Rhythmus in Worten, passend nach „in“ und „nach“: 10 Tagen, 5 Wochen, einem Monat
  const takt = (tx, { n, e }) => {
    const [viele, eins] = { t: ['tagen', 'tagen'], w: ['wochen', 'woche'], m: ['monaten', 'monat'] }[e];
    return fuelle(tx['zeit.in.' + (n === 1 ? eins : viele)], { n });
  };
  root.Sprache = { takt, dauer, CODE, lies, gliederung, schreibe, pruefe, auftrag, fuelle, platzhalter };
})(globalThis);
