// Direktlink und Übersetzungen eines einzelnen Angebots.
import { ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Item, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { Textarea } from '@/components/ui/textarea';
import { Flagge } from '@/components/piktogramm';
import { useOffen } from '@/lib/offen';
import { api } from '@/lib/server';
import { useApp } from './kern.js';
import { KopierLink } from './teilen.jsx';

// Führt Kunden gleich zu diesem Angebot. Die Kennung bleibt beim Umbenennen gleich, verteilte Links gelten also weiter.
export function DirektLink({ id }) {
  return (
    <div data-slot="direktlink" className="grid gap-2">
      <b className="font-medium">Eigener Link</b>
      <p className="text-sm text-muted-foreground">
        Öffnet die Kundenseite gleich mit diesem Angebot. Zum Beispiel für Instagram, eine Nachricht oder einen QR-Code.
      </p>
      <KopierLink link={`${location.origin}/#angebot=${id}`} />
    </div>
  );
}

// Was Kunden in anderen Sprachen lesen. Die KI übersetzt nach dem Speichern, hier lässt sich jeder Text ausbessern. Eigene Texte überschreibt sie nicht.
const HERKUNFT = {
  ki: ['secondary', 'Mit KI übersetzt'],
  eigen: ['outline', 'Von dir'],
  fest: ['outline', 'Mitgeliefert'],
};
function Uebersetzt({ code, x, name, onNeu }) {
  const { tu } = useApp(),
    [v, setV] = useState(x.text),
    info = x.key.endsWith('.info'),
    [variant, text] = HERKUNFT[x.art] || ['warnung', 'Kunden sehen das Original'];
  useEffect(() => setV(x.text), [x.text]);
  const gesichert = useOffen(v),
    sichern = async (t, ok) => {
      if (await tu('spracheText', { code, key: x.key, text: t }, { ok })) {
        gesichert();
        onNeu();
      }
    };
  return (
    <div className="grid gap-1.5">
      <Textarea
        rows={1}
        className="min-h-11 [field-sizing:content]"
        lang={code}
        maxLength={info ? 400 : 150}
        aria-label={`${info ? 'Beschreibung' : 'Name'} auf ${name}`}
        placeholder={info ? 'Beschreibung' : 'Name'}
        value={v}
        onChange={e => setV(e.target.value)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={variant}>{text}</Badge>
        {v !== x.text && v.trim() && (
          <Button size="sm" onClick={() => sichern(v, 'Gespeichert.')}>
            Speichern
          </Button>
        )}
        {x.art === 'eigen' && (
          <Button size="sm" variant="ghost" onClick={() => sichern('', 'Zurückgesetzt.')}>
            Zurücksetzen
          </Button>
        )}
      </div>
    </div>
  );
}
export function Uebersetzungen({ id }) {
  const { sv, ki, cfg } = useApp(),
    [l, setL] = useState(null),
    lade = () =>
      api('/admin/angebot/' + id).then(
        r => setL(r.sprachen),
        () => setL([]),
      );
  useEffect(() => {
    lade();
  }, [id, sv]);
  if (!l?.length) return null;
  const ohne = l.filter(s => s.texte.some(x => !x.art)).length;
  return (
    <Collapsible data-slot="uebersetzungen">
      <CollapsibleTrigger asChild>
        <Item asChild variant="outline">
          <button type="button" className="group w-full hover:bg-accent/60">
            <ItemContent>
              <ItemTitle>In anderen Sprachen</ItemTitle>
              <ItemDescription>
                {ohne
                  ? cfg.uebersetzen && ki.offen && !ki.grund
                    ? 'Wird gerade übersetzt …'
                    : `In ${ohne === 1 ? 'einer Sprache' : `${ohne} Sprachen`} sehen Kunden das Original`
                  : l.length === 1
                    ? l[0].name
                    : `${l.length} Sprachen, ansehen und ausbessern`}
              </ItemDescription>
            </ItemContent>
            <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
          </button>
        </Item>
      </CollapsibleTrigger>
      <CollapsibleContent className="grid grid-cols-1 gap-5 px-1 pt-4">
        {l.map(s => (
          <section key={s.code} className="grid gap-2">
            <h3 className="flex items-center gap-2 font-medium">
              <Flagge code={s.flagge} className="size-5" />
              {s.name}
            </h3>
            {s.texte.map(x => (
              <Uebersetzt key={x.key} code={s.code} name={s.name} x={x} onNeu={lade} />
            ))}
          </section>
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}
