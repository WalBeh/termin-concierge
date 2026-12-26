// Aussehen des Betriebs anwenden: Design, Farbe, Titel und Symbol im Browser.
import '#/farbe.js';
import { designZu } from '@/designs';
export function farben(look) {
  const { hell, dunkel } = globalThis.Farbe.toene(look.farbe, designZu(look.design).grund);
  return {
    '--betrieb-hell': hell.farbe,
    '--betrieb-hell-schrift': hell.schrift,
    '--betrieb-dunkel': dunkel.farbe,
    '--betrieb-dunkel-schrift': dunkel.schrift,
  };
}
export function zeigeLook(look, titel) {
  const d = designZu(look.design);
  window.Thema.look({ design: d.id, dunkel: !!d.immerDunkel, farben: farben(look) });
  if (titel) document.title = titel;
  const l = document.querySelector('link[rel=icon]');
  if (l && look.logo) {
    l.removeAttribute('type');
    l.href = '/api/logo?v=' + look.logo;
  }
}
// Die Verwaltung ist ein Werkzeug und bleibt ruhig, auch wenn die Kundenseite ein Design mit Charakter hat
export const zeigeVerwaltung = (look, titel) =>
  zeigeLook(designZu(look.design).verwaltung ? look : { ...look, design: 'shadcn' }, titel);
