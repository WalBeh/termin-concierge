// Läuft vor dem ersten Bild, damit nichts aufblitzt: Hell oder dunkel nach Wahl oder Gerät, dazu Design und Farbe vom letzten Besuch.
// Die Verwaltung merkt sich ihr Aussehen getrennt, denn die Kundenseite kann ein anderes Design haben.
(function () {
  var ORT = /^\/admin/.test(location.pathname) ? 'look-verwaltung' : 'look',
    immerDunkel = false;
  function look(l) {
    var h = document.documentElement,
      k;
    immerDunkel = !!l.dunkel;
    h.dataset.design = l.design;
    for (k in l.farben) h.style.setProperty(k, l.farben[k]);
  }
  try {
    var l = JSON.parse(localStorage.getItem(ORT));
    if (l) look(l);
  } catch (e) {}
  var m = matchMedia('(prefers-color-scheme: dark)');
  function wahl() {
    try {
      return localStorage.getItem('thema') || 'geraet';
    } catch (e) {
      return 'geraet';
    }
  }
  function an() {
    var w = wahl(),
      d = immerDunkel || w === 'dunkel' || (w === 'geraet' && m.matches),
      h = document.documentElement;
    h.classList.toggle('dark', d);
    h.style.colorScheme = d ? 'dark' : 'light';
  }
  window.Thema = {
    look: function (l) {
      look(l);
      an();
      try {
        localStorage.setItem(ORT, JSON.stringify(l));
      } catch (e) {}
    },
    wahl: wahl,
    setze: function (w) {
      try {
        w === 'geraet' ? localStorage.removeItem('thema') : localStorage.setItem('thema', w);
      } catch (e) {}
      an();
    },
  };
  m.addEventListener('change', an);
  addEventListener('storage', an);
  an();
})();
