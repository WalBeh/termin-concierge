// Läuft in beiden Fenstern der Demo vor der App und verbindet sie mit dem Server in der Seite darüber, statt mit dem Netz.
(() => {
  const demo = parent !== window && parent.Demo;
  if (!demo) return location.replace('../');
  const rolle = /admin/.test(location.pathname) ? 'betrieb' : 'kunde',
    echt = window.fetch.bind(window);
  window.fetch = async (u, o = {}) => {
    if (!String(u).startsWith('/api')) return echt(u, o);
    const r = await demo.anfrage(rolle, String(u), o.body ?? null);
    return new Response(r.body, { status: r.status, headers: { 'Content-Type': r.typ } });
  };
  window.WebSocket = class {
    constructor() {
      this.readyState = 0;
      demo
        .leitung(rolle, x => this.onmessage?.({ data: x }))
        .then(zu => {
          this.zu = zu;
          if (this.readyState === 3) return zu();
          this.readyState = 1;
          this.onopen?.();
        });
    }
    send() {}
    close() {
      this.readyState = 3;
      this.zu?.();
      this.onclose?.();
    }
  };
  // Die App setzt Adressen ab der Wurzel, hier liegt sie in einem Unterordner
  for (const f of ['pushState', 'replaceState']) {
    const alt = history[f].bind(history);
    history[f] = (x, t, u) =>
      alt(x, t, typeof u === 'string' && u.startsWith('/') ? location.pathname + (u.match(/#.*/)?.[0] || '') : u);
  }
  // Auch Sprache und Aussehen merkt sich die Demo nur, solange sie offen ist
  const merk = ((demo.merk ??= {})[rolle] ??= {});
  Object.defineProperty(window, 'localStorage', {
    value: {
      getItem: k => merk[k] ?? null,
      setItem: (k, v) => {
        merk[k] = String(v);
      },
      removeItem: k => {
        delete merk[k];
      },
    },
  });
  // Bilder: hochgeladene kommen aus dem Server der Demo, Flaggen liegen neben der App
  const setze = HTMLImageElement.prototype.setAttribute;
  HTMLImageElement.prototype.setAttribute = function (k, v) {
    v = String(v);
    if (k !== 'src' || !v.startsWith('/api/')) return setze.call(this, k, k === 'src' ? v.replace(/^\//, './') : v);
    demo.anfrage(rolle, v).then(r => {
      if (r.status === 200) setze.call(this, 'src', URL.createObjectURL(new Blob([r.body], { type: r.typ })));
    });
  };
  // Links, die die App verlassen, zeigt die Seite darüber. Das passiert nach der App, damit sie den Tipp selbst auch bemerkt.
  addEventListener('click', e => {
    const a = e.target.closest?.('a[href]'),
      h = a?.getAttribute('href');
    if (!h || /^(#|blob:|data:)/.test(h)) return;
    e.preventDefault();
    demo.link(rolle, h);
  });
  window.open = u => {
    demo.link(rolle, String(u));
    return null;
  };
})();
