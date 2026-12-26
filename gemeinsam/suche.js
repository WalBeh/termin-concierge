// Unscharfe Kundensuche: findet Namen, Nummern und E-Mails auch mit Tippfehlern oder anderer Schreibweise.
import './logic.js';
(root => {
  const T = root.Termin,
    klein = s =>
      String(s || '')
        .trim()
        .toLowerCase();
  // Was gleich klingt, wird gleich geschrieben: Müller und Mueller, Meier und Mayer, Schmidt und Schmitt, Sophie und Sofie
  const klang = s =>
    T.fold(s)
      .replace(/ae/g, 'a')
      .replace(/oe/g, 'o')
      .replace(/ue/g, 'u')
      .replace(/[ae][iy]/g, 'ei')
      .replace(/y/g, 'i')
      .replace(/ph/g, 'f')
      .replace(/th|dt/g, 't')
      .replace(/ck|c(?!h)/g, 'k')
      .replace(/(.)\1+/g, '$1');
  const worte = s => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  // Zahl der Tippfehler. Ein Dreher zweier Nachbarn zählt als einer.
  function abstand(a, b) {
    let vor = [],
      alt = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const neu = [i];
      for (let j = 1; j <= b.length; j++) {
        neu[j] = Math.min(alt[j] + 1, neu[j - 1] + 1, alt[j - 1] + (a[i - 1] !== b[j - 1]));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) neu[j] = Math.min(neu[j], vor[j - 2] + 1);
      }
      vor = alt;
      alt = neu;
    }
    return alt[b.length];
  }
  const erlaubt = n => (n >= 8 ? 2 : n >= 4 ? 1 : 0);
  // Kurze Eingaben nur am Wortanfang, längere auch mit Tippfehlern, ganz oder als Anfang eines längeren Namens
  const wort = (q, w) =>
    w.startsWith(q) || (q.length > 3 && w.includes(q))
      ? 1
      : erlaubt(q.length) && [w, w.slice(0, q.length)].some(x => abstand(q, x) <= erlaubt(q.length))
        ? 2
        : 9;
  function name(q, n) {
    if (!n) return 9;
    if (T.fold(q) === T.fold(n)) return 0;
    const direkt = worte(T.fold(n)),
      roh = worte(T.fold(q));
    if (!roh.length) return 9;
    if (roh.every(x => direkt.some(w => w.startsWith(x)))) return 1;
    const da = worte(klang(n));
    return Math.max(2, ...worte(klang(q)).map(x => Math.min(...da.map(w => wort(x, w)), 9)));
  }
  function nummer(q, p) {
    const roh = q.replace(/\D/g, '');
    if (!p || !/^[\d\s+()/.-]+$/.test(q) || roh.length < 3) return 9;
    const a = T.phoneKey(q).replace('+', ''),
      b = T.phoneKey(p).replace('+', '');
    if (a === b) return 0;
    if (b.includes(a) || b.includes(roh)) return 1; // roh: die letzten Ziffern können mit 0 beginnen
    const ohne = roh.replace(/^0+/, '');
    if (ohne.length > 3 && b.includes(ohne)) return 1; // 0171 … ohne Ländervorwahl, auch wenn die Nummer aus dem Nachbarland ist
    return a.length >= 7 && Math.min(abstand(a, b), abstand(a, b.slice(-a.length))) <= 1 ? 2 : 9;
  }
  function mail(q, m) {
    if (!m || /\s/.test(q)) return 9;
    const a = klein(q),
      b = klein(m);
    if (a === b) return 0;
    if (a.includes('@')) return b.includes(a) ? 1 : abstand(a, b) <= erlaubt(a.length) ? 2 : 9;
    return a.length > 2 && b.split('@')[0].includes(a) ? 1 : 9; // ohne @ zählt der Anbieter nicht, sonst fände „gmail“ fast alle
  }
  // 0 genau, 1 Teil davon, 2 ähnlich, 9 passt nicht
  const treffer = (q, x) => {
    q = String(q || '').trim();
    return q.length < 2 ? 9 : Math.min(name(q, x.name), nummer(q, x.phone), ...[x.email].flat().map(m => mail(q, m)));
  };
  root.Suche = { treffer, abstand };
})(globalThis);
