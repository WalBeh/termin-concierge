// Läuft vor dem ersten Bild, damit nichts aufblitzt: Hell oder dunkel nach Wahl oder Gerät, dazu Design und Farbe vom letzten Besuch.
(function () {
  function look(l) { var h = document.documentElement, k; h.dataset.design = l.design; for (k in l.farben) h.style.setProperty(k, l.farben[k]); }
  try { var l = JSON.parse(localStorage.getItem('look')); if (l) look(l); } catch (e) {}
  var m = matchMedia('(prefers-color-scheme: dark)');
  function wahl() { try { return localStorage.getItem('thema') || 'geraet'; } catch (e) { return 'geraet'; } }
  function an() { var w = wahl(), d = w === 'dunkel' || (w === 'geraet' && m.matches), h = document.documentElement; h.classList.toggle('dark', d); h.style.colorScheme = d ? 'dark' : 'light'; }
  window.Thema = { look: function (l) { look(l); try { localStorage.setItem('look', JSON.stringify(l)); } catch (e) {} }, wahl: wahl, setze: function (w) { try { w === 'geraet' ? localStorage.removeItem('thema') : localStorage.setItem('thema', w); } catch (e) {} an(); } };
  m.addEventListener('change', an); addEventListener('storage', an); an();
})();
