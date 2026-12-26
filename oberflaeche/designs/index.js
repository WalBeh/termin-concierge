// Alle wählbaren Designs. Ein neues Design braucht zwei Dinge:
// 1. eine Datei designs/<id>.css mit Farben, Schrift und Rundung unter [data-design='<id>'], in stil.css eingebunden
// 2. einen Eintrag hier. Danach steht es in den Einstellungen unter „Aussehen“ zur Auswahl.
// satz: was der Betrieb über seine Seite sagen würde, danach sucht er aus. Gebucht wird in jedem Design auf demselben Weg.
// auftakt: eigener Anfang der Kundenseite, siehe kunde/auftakt.jsx. grund: Hintergrund, auf dem die Hauptfarbe lesbar sein muss.
// immerDunkel: ohne helle Fassung. verwaltung: gilt auch unter /admin, sonst ist es dort „Klar“.
// Die id steht in den Einstellungen der Betriebe und darf sich nie ändern, der Name schon.
export const DESIGNS = [
  { id: 'shadcn', name: 'Klar', satz: 'Meine Kunden sollen schnell fertig sein.', verwaltung: true },
  {
    id: 'persoenlich',
    name: 'Persönlich',
    satz: 'Die Leute kommen wegen mir.',
    auftakt: 'persoenlich',
    portrait: true,
    grund: { hell: '#faf6ef', dunkel: '#1b1714' },
  },
  {
    id: 'kraeftig',
    name: 'Kräftig',
    satz: 'Man soll gleich spüren, wo man ist.',
    auftakt: 'kraeftig',
    immerDunkel: true,
  },
  { id: 'govuk', name: 'Kontrastreich', satz: 'Jeder muss es gut lesen können.', verwaltung: true },
];
export const designZu = id => DESIGNS.find(d => d.id === id) || DESIGNS[0];
