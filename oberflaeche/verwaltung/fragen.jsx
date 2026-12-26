// Eigene Fragen beim Buchen: Text, Ankreuzen oder Auswahl.
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/components/ui/item';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { Feld, Haken } from '@/components/feld';
import { useOffen } from '@/lib/offen';
import { useApp } from './kern.js';
import { Form, Speichern } from './teile.jsx';

const ARTEN = [
  ['text', 'Kurzer Text'],
  ['lang', 'Langer Text'],
  ['janein', 'Ankreuzen'],
  ['auswahl', 'Auswahl'],
];
const Frageform = ({ werte, ...p }) => {
  useOffen(werte);
  return <Form {...p} />;
};
export function Fragen() {
  const { cfg, tu } = useApp(),
    l = cfg.felder,
    [auf, setAuf] = useState(null),
    [x, setX] = useState(null),
    set = y => setX(o => ({ ...o, ...y })),
    oeffne = (i, f) => {
      setX({ ...f, optionen: f.optionen.join('\n') });
      setAuf(i);
    };
  const sichern = async (felder, ok) => {
    if (await tu('cfg', { set: { felder } }, { ok })) setAuf(null);
  };
  return (
    <div className="grid gap-4">
      <p className="text-muted-foreground">
        Name und Handynummer fragt die App immer. Hier kommt dazu, was du sonst noch wissen musst, zum Beispiel ein
        Kennzeichen. Frag nur, was du wirklich brauchst.
      </p>
      {cfg.branche === 'arzt' && (
        <Alert variant="warnung">
          <AlertDescription>
            Frag online nicht nach Beschwerden oder Diagnosen. Gesundheitsdaten sind besonders geschützt.
          </AlertDescription>
        </Alert>
      )}
      {l.length > 0 && (
        <ItemGroup>
          {l.map((f, i) => (
            <Item key={f.id} asChild>
              <button type="button" className="hover:bg-accent/60" onClick={() => oeffne(i, f)}>
                <ItemContent>
                  <ItemTitle>{f.label}</ItemTitle>
                  <ItemDescription>
                    {ARTEN.find(a => a[0] === f.typ)[1]}
                    {f.pflicht ? ', Pflicht' : ', freiwillig'}
                  </ItemDescription>
                </ItemContent>
                <ChevronRight className="size-5 text-muted-foreground" />
              </button>
            </Item>
          ))}
        </ItemGroup>
      )}
      <Button
        variant="outline"
        className="justify-self-start"
        disabled={l.length >= 8}
        onClick={() => oeffne('neu', { id: '', label: '', typ: 'text', pflicht: false, optionen: [] })}
      >
        <Plus />
        Frage dazu
      </Button>
      <Sheet open={auf != null} onOpenChange={v => !v && setAuf(null)}>
        <SheetContent title={auf === 'neu' ? 'Neue Frage' : 'Frage ändern'}>
          {x && (
            <Frageform
              werte={x}
              onSubmit={() => {
                const f = { ...x, optionen: x.optionen.split('\n') };
                sichern(auf === 'neu' ? [...l, f] : l.map((y, i) => (i === auf ? f : y)), 'Gespeichert.');
              }}
            >
              <Feld label="Frage" value={x.label} maxLength={80} onChange={label => set({ label })} />
              <Feld label="Art der Antwort" liste={ARTEN} value={x.typ} onChange={typ => set({ typ })} />
              {x.typ === 'auswahl' && (
                <div className="grid gap-1.5">
                  <Label htmlFor="opt">Antworten, eine pro Zeile</Label>
                  <Textarea id="opt" value={x.optionen} onChange={e => set({ optionen: e.target.value })} />
                </div>
              )}
              <Haken checked={x.pflicht} onChange={pflicht => set({ pflicht })}>
                Muss beantwortet werden
              </Haken>
              <div className="flex justify-between gap-2">
                <Speichern />
                {auf !== 'neu' && (
                  <Button
                    variant="ghost"
                    className="text-destructive"
                    onClick={() =>
                      sichern(
                        l.filter((_, i) => i !== auf),
                        'Gelöscht.',
                      )
                    }
                  >
                    <Trash2 />
                    Löschen
                  </Button>
                )}
              </div>
            </Frageform>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
