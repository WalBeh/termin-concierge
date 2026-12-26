// Wählt ein Piktogramm aus den gruppierten Symbolen für Angebote, Artikel und das eigene Logo.
import { Button } from '@/components/ui/button';
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { GRUPPEN, Piktogramm } from '@/components/piktogramm';

export function Symbolwahl({ wert, onChange, label = 'Piktogramm wählen' }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" className="size-12" aria-label={label}>
          <Piktogramm name={wert} className="size-6" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="grid max-h-80 w-76 gap-3 overflow-y-auto">
        {Object.entries(GRUPPEN).map(([g, l]) => (
          <div key={g} className="grid gap-1">
            <span className="text-sm font-medium text-muted-foreground">{g}</span>
            <div className="grid grid-cols-6 gap-1">
              {l.map(n => (
                <PopoverClose key={n} asChild>
                  <Button
                    variant={n === wert ? 'default' : 'ghost'}
                    size="icon"
                    aria-label={n}
                    onClick={() => onChange(n)}
                  >
                    <Piktogramm name={n} className="size-5" />
                  </Button>
                </PopoverClose>
              ))}
            </div>
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}
