// Bilder zu Angeboten: immer im Format 3:2, groß für den Termin und klein für die Auswahl.
export const bildUrl = (s, klein) => (s?.bild ? `/api/bild/${s.id}?${klein ? 'k=1&' : ''}v=${s.bild}` : null);
const FORMAT = 3 / 2,
  GROSS = 1200,
  KLEIN = 600;

// pos: welcher Teil sichtbar bleibt, 0 ist oben oder links, 100 unten oder rechts. rest: Es wird überhaupt etwas abgeschnitten.
export async function oeffneBild(datei) {
  const url = URL.createObjectURL(datei),
    i = new Image();
  i.src = url;
  try {
    await i.decode();
    if (!i.naturalWidth) throw new Error('leer');
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  return { url, i, pos: 50, rest: Math.abs(i.naturalWidth / i.naturalHeight / FORMAT - 1) > 0.02 };
}
function male(quelle, sx, sy, sw, sh, breite) {
  const c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = breite;
  c.height = Math.round(breite / FORMAT);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height); // JPG kennt kein Durchsichtig
  g.imageSmoothingQuality = 'high';
  g.drawImage(quelle, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}
function packe(c, max) {
  let q = 0.84,
    r;
  do r = c.toDataURL('image/jpeg', q);
  while (r.length > max && (q -= 0.1) > 0.2);
  return r;
}
// Neu gezeichnet enthält das Bild auch keine Angaben zu Aufnahmeort und Gerät mehr
export function rechneBild({ i, pos }) {
  const w = i.naturalWidth,
    h = i.naturalHeight,
    sw = Math.min(w, h * FORMAT),
    sh = sw / FORMAT,
    gross = male(
      i,
      ((w - sw) * pos) / 100,
      ((h - sh) * pos) / 100,
      sw,
      sh,
      Math.max(1, Math.round(Math.min(GROSS, sw))),
    );
  return {
    gross: packe(gross, 380000),
    klein: packe(male(gross, 0, 0, gross.width, gross.height, Math.min(KLEIN, gross.width)), 130000),
  };
}

// Titelbild und Porträt des Betriebs. Das Titelbild bleibt im eigenen Format, welcher Teil zu sehen ist, sagt look.titelPos. Das Porträt wird quadratisch.
export const fotoUrl = (look, art) => (look[art] ? `/api/foto/${art}?v=${look[art]}` : null);
export async function rechneLogo(datei) {
  const { url, i } = await oeffneBild(datei);
  try {
    const m = Math.min(1, 480 / Math.max(i.naturalWidth, i.naturalHeight)),
      c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(i.naturalWidth * m));
    c.height = Math.max(1, Math.round(i.naturalHeight * m));
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function rechneFoto(datei, art) {
  const { url, i } = await oeffneBild(datei),
    w = i.naturalWidth,
    h = i.naturalHeight;
  URL.revokeObjectURL(url);
  const c = document.createElement('canvas'),
    g = c.getContext('2d'),
    s = Math.min(w, h),
    [sx, sy, sw, sh] = art === 'portrait' ? [(w - s) / 2, (h - s) / 4, s, s] : [0, 0, w, h],
    m = Math.min(1, (art === 'portrait' ? 512 : 1600) / Math.max(sw, sh));
  c.width = Math.max(1, Math.round(sw * m));
  c.height = Math.max(1, Math.round(sh * m));
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(i, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return packe(c, 380000);
}
