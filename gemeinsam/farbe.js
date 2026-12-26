// Aus einer Hauptfarbe werden gut lesbare Farben für hell und dunkel, samt passender Schriftfarbe.
(function (root) {
  const zahl = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)),
    hex = a =>
      '#' +
      a
        .map(x =>
          Math.round(Math.max(0, Math.min(255, x)))
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
  const lum = h => {
    const [r, g, b] = zahl(h).map(x => {
      x /= 255;
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const kontrast = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const misch = (a, b, t) => {
    const x = zahl(a),
      y = zahl(b);
    return hex(x.map((v, i) => v + (y[i] - v) * t));
  };
  // Zieht die Farbe so weit zu Schwarz oder Weiß, bis sie sich vom Hintergrund genug abhebt
  const lesbar = (f, grund, ziel, min = 4.6) => {
    for (let t = 0; t <= 1; t += 0.04) {
      const x = misch(f, ziel, t);
      if (kontrast(x, grund) >= min) return x;
    }
    return ziel;
  };
  const schrift = f => (kontrast(f, '#ffffff') >= 4.5 ? '#ffffff' : '#0a0a0a');
  function toene(f, { hell = '#ffffff', dunkel = '#0a0a0a' } = {}) {
    const h = lesbar(f, hell, '#000000'),
      d = lesbar(f, dunkel, '#ffffff', 5.5);
    return { hell: { farbe: h, schrift: schrift(h) }, dunkel: { farbe: d, schrift: schrift(d) } };
  }
  const STANDARD = '#2546c7'; // Hauptfarbe, bis der Betrieb eine eigene wählt. Dieselbe steht in designs/shadcn.css, statisch/icon.svg und docs-site/src/styles/custom.css
  root.Farbe = { STANDARD, toene, kontrast, schrift, ok: x => /^#[0-9a-f]{6}$/.test(x) };
})(globalThis);
