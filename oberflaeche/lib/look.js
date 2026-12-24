// Aussehen des Betriebs anwenden: Design, Farbe, Titel und Symbol im Browser.
import '#/farbe.js';
import { DESIGNS } from '@/designs';
export function zeigeLook(look, titel) {
  const design = DESIGNS.some(d => d.id === look.design) ? look.design : 'shadcn', { hell, dunkel } = globalThis.Farbe.toene(look.farbe);
  window.Thema.look({ design, farben: { '--betrieb-hell': hell.farbe, '--betrieb-hell-schrift': hell.schrift, '--betrieb-dunkel': dunkel.farbe, '--betrieb-dunkel-schrift': dunkel.schrift } });
  if (titel) document.title = titel;
  const l = document.querySelector('link[rel=icon]'); if (l && look.logo) { l.removeAttribute('type'); l.href = '/api/logo?v=' + look.logo; }
}
