// Alle wählbaren Designs. Ein neues Design braucht zwei Dinge:
// 1. eine Datei designs/<id>.css mit Farben, Schrift und Rundung unter [data-design='<id>'], in stil.css eingebunden
// 2. einen Eintrag hier. Danach steht es in den Einstellungen unter „Aussehen“ zur Auswahl.
export const DESIGNS = [
  { id: 'shadcn', name: 'shadcn', text: 'Modern und ruhig, mit runden Ecken' },
  { id: 'govuk', name: 'GOV.UK', text: 'Sehr klar und kontrastreich, nach dem britischen Design-System' },
];
