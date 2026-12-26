// Fängt Fehler beim Zeichnen ab. Ohne das Netz nimmt React die ganze Seite weg, und es bleibt nur eine leere Fläche.
import { Component } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

// Die Texte stehen fest hier: Was aus dem Server oder den Sprachpaketen kommt, kann selbst der Grund sein.
const TEXTE = {
  verwaltung: { titel: 'Da ist etwas schiefgegangen.', text: 'Was gespeichert war, ist noch da.', knopf: 'Neu laden' },
  kunde: {
    titel: 'Da ist etwas schiefgegangen. · Something went wrong.',
    text: 'Bitte lade die Seite neu. · Please reload the page.',
    knopf: 'Neu laden · Reload',
  },
};

export class Auffangnetz extends Component {
  state = { fehler: null };
  static getDerivedStateFromError(fehler) {
    return { fehler };
  }
  render() {
    if (!this.state.fehler) return this.props.children;
    const t = TEXTE[this.props.fuer] || TEXTE.kunde;
    return (
      <main data-slot="auffangnetz" className="mx-auto max-w-4xl px-4 py-6">
        <Alert variant="warnung">
          <AlertTitle>{t.titel}</AlertTitle>
          <AlertDescription>
            <p>{t.text}</p>
            <Button variant="outline" className="mt-2" onClick={() => location.reload()}>
              {t.knopf}
            </Button>
          </AlertDescription>
        </Alert>
      </main>
    );
  }
}
