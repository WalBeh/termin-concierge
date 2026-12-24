// Bilder zu Angeboten: immer im Format 3:2, groß für den Termin und klein für die Auswahl.
export const bildUrl = (s, klein) => s?.bild ? `/api/bild/${s.id}?${klein ? 'k=1&' : ''}v=${s.bild}` : null;
const FORMAT = 3 / 2, GROSS = 1200, KLEIN = 600;

// pos: welcher Teil sichtbar bleibt, 0 ist oben oder links, 100 unten oder rechts. rest: Es wird überhaupt etwas abgeschnitten.
export async function oeffneBild(datei) {
  const url = URL.createObjectURL(datei), i = new Image(); i.src = url;
  try { await i.decode(); if (!i.naturalWidth) throw new Error('leer'); } catch (e) { URL.revokeObjectURL(url); throw e; }
  return { url, i, pos: 50, rest: Math.abs(i.naturalWidth / i.naturalHeight / FORMAT - 1) > .02 };
}
function male(quelle, sx, sy, sw, sh, breite) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = breite; c.height = Math.round(breite / FORMAT);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); // JPG kennt kein Durchsichtig
  g.imageSmoothingQuality = 'high'; g.drawImage(quelle, sx, sy, sw, sh, 0, 0, c.width, c.height); return c;
}
function packe(c, max) { let q = .84, r; do r = c.toDataURL('image/jpeg', q); while (r.length > max && (q -= .1) > .2); return r; }
// Neu gezeichnet enthält das Bild auch keine Angaben zu Aufnahmeort und Gerät mehr
export function rechneBild({ i, pos }) {
  const w = i.naturalWidth, h = i.naturalHeight, sw = Math.min(w, h * FORMAT), sh = sw / FORMAT, gross = male(i, (w - sw) * pos / 100, (h - sh) * pos / 100, sw, sh, Math.max(1, Math.round(Math.min(GROSS, sw))));
  return { gross: packe(gross, 380000), klein: packe(male(gross, 0, 0, gross.width, gross.height, Math.min(KLEIN, gross.width)), 130000) };
}
