// Vorlagen je Branche: ein sinnvoller Anfang, den der Betrieb danach frei ändert.
// slot: übliche Länge eines Termins. Leistung: id, Name, Piktogramm, Minuten, Preis (null = nach Aufwand), Zusätze. ort: hier, kunde (Hausbesuch) oder online.
(function (root) {
  const L = (id, name, icon, dur, price, x = {}) => ({
    id,
    name,
    icon,
    dur,
    price,
    puf: 0,
    ab: false,
    ort: 'hier',
    info: '',
    ...x,
  });
  const F = (id, label, x = {}) => ({ id, label, typ: 'text', pflicht: false, optionen: [], ...x });
  const MOFR = (a, b, pa, pb) => Object.fromEntries([1, 2, 3, 4, 5].map(d => [d, pa ? [a, b, pa, pb] : [a, b]]));
  const BRANCHEN = [
    {
      id: 'friseur',
      name: 'Friseur, Barbier',
      icon: 'scissors',
      slot: 60,
      sprache: 'de',
      taetigkeit: 'Friseur und Perückenmacher (Stylist)',
      open: MOFR(540, 1020),
      felder: [],
      services: [
        L('herren', 'Herrenschnitt', 'scissors', 60, 45),
        L('bartschnitt', 'Schnitt & Bart', 'user-round', 60, 58),
        L('bart', 'Bart', 'smile', 60, 28),
        L('kinder', 'Kinderschnitt', 'baby', 60, 25),
        L('damen', 'Damenschnitt', 'sparkles', 60, 62),
        L('farbe', 'Farbe & Schnitt', 'palette', 60, 95),
      ],
      produkte: [
        ['shampoo', 'Shampoo', 'droplets', 14],
        ['bartoel', 'Bartöl', 'droplet', 18],
      ],
    },
    {
      id: 'arzt',
      name: 'Arzt, Therapie',
      icon: 'stethoscope',
      slot: 15,
      kammer: 'Ärztekammer',
      sprache: 'de-sie',
      taetigkeit: 'Ärztliche Ordination',
      open: MOFR(480, 1020, 720, 840),
      felder: [
        F('neu', 'Sind Sie zum ersten Mal bei uns?', { typ: 'auswahl', pflicht: true, optionen: ['Ja', 'Nein'] }),
      ],
      services: [
        L('erstgespraech', 'Erstgespräch', 'clipboard-list', 45, null, { puf: 15 }),
        L('kontrolle', 'Kontrolle', 'heart-pulse', 15, null),
        L('befund', 'Befundbesprechung', 'file-text', 30, null),
        L('impfung', 'Impfung', 'syringe', 15, null),
        L('video', 'Videosprechstunde', 'video', 15, null, { ort: 'online' }),
      ],
      produkte: [],
      hinweis:
        'Frag online nicht nach Beschwerden oder Diagnosen. Gesundheitsdaten sind besonders geschützt, die gehören ins Gespräch. Auch die Art des Termins kann schon etwas verraten: Lass vor dem Start prüfen, ob das für deine Ordination passt.',
    },
    {
      id: 'werkstatt',
      name: 'Autowerkstatt',
      icon: 'car',
      slot: 60,
      sprache: 'de',
      taetigkeit: 'Kraftfahrzeugtechnik',
      plaetze: 2,
      open: MOFR(450, 1020, 720, 780),
      felder: [
        F('kennzeichen', 'Kennzeichen', { pflicht: true }),
        F('fahrzeug', 'Marke und Modell', { pflicht: true }),
        F('problem', 'Was ist zu tun?', { typ: 'lang' }),
      ],
      services: [
        L('service', 'Service', 'wrench', 120, 180, { ab: true }),
        L('reifen', 'Reifenwechsel', 'circle-dot', 45, 39),
        L('pickerl', '§57a-Begutachtung', 'badge-check', 60, 75),
        L('bremsen', 'Bremsen prüfen', 'disc', 60, null, { ab: true }),
        L('diagnose', 'Fehlersuche', 'search', 60, 89, { ab: true }),
      ],
      produkte: [
        ['wischer', 'Scheibenwischer', 'cloud-rain', 29],
        ['frostschutz', 'Frostschutz 5 l', 'snowflake', 15],
      ],
    },
    {
      id: 'handwerk',
      name: 'Elektriker, Installateur, Handwerk',
      icon: 'plug-zap',
      slot: 60,
      sprache: 'de',
      taetigkeit: 'Elektrotechnik',
      open: MOFR(420, 1020, 720, 780),
      felder: [F('anliegen', 'Worum geht es?', { typ: 'lang', pflicht: true })],
      services: [
        L('stoerung', 'Störung beheben', 'zap', 60, 95, { ab: true, puf: 30, ort: 'kunde' }),
        L('montage', 'Montage', 'hammer', 120, null, { ab: true, puf: 30, ort: 'kunde' }),
        L('pruefung', 'Anlage prüfen', 'clipboard-check', 90, 150, { ab: true, puf: 30, ort: 'kunde' }),
        L('angebot', 'Besichtigung für ein Angebot', 'ruler', 45, 0, { puf: 30, ort: 'kunde' }),
      ],
      produkte: [],
    },
    {
      id: 'beratung',
      name: 'Beratung, Coaching',
      icon: 'messages-square',
      slot: 60,
      sprache: 'de-sie',
      taetigkeit: 'Unternehmensberatung',
      open: MOFR(540, 1020),
      felder: [F('thema', 'Worum geht es?', { typ: 'lang' })],
      services: [
        L('kennenlernen', 'Kennenlernen', 'coffee', 30, 0, { ort: 'online' }),
        L('gespraech', 'Beratungsgespräch', 'messages-square', 60, 120, { puf: 15 }),
        L('workshop', 'Workshop', 'presentation', 180, 480, { ab: true }),
      ],
      produkte: [],
    },
    {
      id: 'leer',
      name: 'Etwas anderes',
      icon: 'calendar-days',
      slot: 30,
      kammer: '',
      sprache: 'de',
      taetigkeit: '',
      open: MOFR(540, 1020),
      felder: [],
      services: [L('termin', 'Termin', 'calendar-days', 30, null)],
      produkte: [],
    },
  ].map(b => ({
    plaetze: 1,
    hinweis: '',
    kammer: 'Wirtschaftskammer Österreich',
    ...b,
    services: b.services.map(s => ({ ...s, dur: s.dur === b.slot ? null : s.dur })),
    produkte: b.produkte.map(([id, name, icon, price]) => ({ id, name, icon, price })),
  }));
  // Namen der Vorlagen, damit fertige Übersetzungen nur gelten, solange der Betrieb sie nicht umbenannt hat
  const ORIGINAL = {};
  for (const b of BRANCHEN) {
    for (const s of b.services) ORIGINAL[`inhalt.leistung.${s.id}`] = s.name;
    for (const f of b.felder) {
      ORIGINAL[`inhalt.feld.${f.id}`] = f.label;
      f.optionen.forEach((o, i) => {
        ORIGINAL[`inhalt.feld.${f.id}.${i + 1}`] = o;
      });
    }
    for (const p of b.produkte) ORIGINAL[`inhalt.produkt.${p.id}`] = p.name;
  }
  // Alles, was der Betrieb selbst benennt und was Kunden sehen
  const inhalte = c => ({
    ...(c.salon.slogan ? { 'inhalt.slogan': c.salon.slogan } : {}),
    ...(c.salon.ueber ? { 'inhalt.ueber': c.salon.ueber } : {}),
    ...Object.fromEntries(
      c.services.flatMap(s => [
        [`inhalt.leistung.${s.id}`, s.name],
        ...(s.info ? [[`inhalt.leistung.${s.id}.info`, s.info]] : []),
      ]),
    ),
    ...Object.fromEntries(
      c.felder.flatMap(f => [
        [`inhalt.feld.${f.id}`, f.label],
        ...f.optionen.map((o, i) => [`inhalt.feld.${f.id}.${i + 1}`, o]),
      ]),
    ),
    ...(c.produkte.an ? Object.fromEntries(c.produkte.liste.map(p => [`inhalt.produkt.${p.id}`, p.name])) : {}),
  });
  root.Branchen = { BRANCHEN, ORIGINAL, inhalte };
})(globalThis);
