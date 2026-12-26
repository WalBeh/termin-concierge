// Rahmen der Kundenseite: Kopf- und Fußzeile, Sprachauswahl, Probebanner, Abmeldung und Lade-/Fehlerzustände.
import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/sonner';
import { Marke } from '@/components/piktogramm';
import { ThemaKnopf } from '@/components/thema';
import { api } from '@/lib/server';

export const Probe = ({ onEnde }) => (
  <div data-slot="probe" className="sticky top-0 z-20 bg-foreground text-background dark:bg-muted dark:text-foreground">
    <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-2 text-sm">
      <p>
        <b>Nur ein Test.</b> Es entsteht kein Termin, und niemand bekommt eine Nachricht.
      </p>
      <button
        type="button"
        className="min-h-11 shrink-0 font-semibold underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        onClick={onEnde}
      >
        Beenden
      </button>
    </div>
  </div>
);

export function SchluesselFehler({ daten, onNeu }) {
  const { name, phone } = daten;
  return (
    <main className="mx-auto max-w-4xl px-4 py-6">
      <Alert variant="warnung">
        <AlertTitle>Online-Buchung ist gerade nicht möglich. · Online booking is currently unavailable.</AlertTitle>
        <AlertDescription>
          {phone && (
            <p>
              {name}:{' '}
              <a className="font-semibold underline underline-offset-4" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
                {phone}
              </a>
            </p>
          )}
          <Button variant="outline" className="mt-2" onClick={onNeu}>
            Noch einmal · Try again
          </Button>
        </AlertDescription>
      </Alert>
    </main>
  );
}

// Ohne Verbindung gibt es noch keine Texte, deshalb steht dieser eine Hinweis fest hier
export function LadeZustand({ fehler, onNeu }) {
  return (
    <main className="mx-auto max-w-4xl px-4 py-6">
      {fehler ? (
        <Alert variant="warnung">
          <AlertTitle>
            {fehler.status === 503
              ? 'Hier entsteht gerade eine Terminbuchung.'
              : 'Die Seite lädt gerade nicht. · The page can’t load right now.'}
          </AlertTitle>
          <AlertDescription>
            <Button variant="outline" className="mt-2" onClick={onNeu}>
              Noch einmal · Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <div className="grid gap-4">
          <Skeleton className="h-12 w-56" />
          <Skeleton className="h-44" />
          <Skeleton className="h-80" />
        </div>
      )}
    </main>
  );
}

// Erst der Knopf meldet ab, denn manche Mailprogramme öffnen Links von selbst
export function Abmelden({ schluessel, c, onHome }) {
  const { t } = c,
    [fertig, setFertig] = useState(false),
    [laeuft, setLaeuft] = useState(false);
  const los = async () => {
    setLaeuft(true);
    try {
      await api('/aus/' + schluessel, {});
      setFertig(true);
    } catch (e) {
      toast.error(c.fehler(e));
    } finally {
      setLaeuft(false);
    }
  };
  return (
    <div className="grid justify-items-start gap-4" aria-live="polite">
      <h1 className="text-3xl font-bold">{t(fertig ? 'abmelden.fertig' : 'abmelden.titel')}</h1>
      <p className="text-lg text-muted-foreground">{t(fertig ? 'abmelden.fertig.text' : 'abmelden.text')}</p>
      <div className="flex flex-wrap gap-2">
        {!fertig && (
          <Button size="lg" disabled={laeuft} onClick={los}>
            {t('abmelden.ja')}
          </Button>
        )}
        <Button size="lg" variant="outline" onClick={onHome}>
          {t('app.start')}
        </Button>
      </div>
    </div>
  );
}

// Nach jedem Schritt oben anfangen und die neue Überschrift ansteuern, damit Vorleseprogramme mitkommen
export function Fokus({ stufe }) {
  const vorher = useRef(stufe);
  useEffect(() => {
    if (vorher.current === stufe) return;
    vorher.current = stufe;
    if (stufe === 'alles') return;
    document
      .getElementById({ angebot: 'h-svc', tag: 'h-wann', uhrzeit: 'h-zeit' }[stufe])
      ?.focus({ preventScroll: true });
    scrollTo(0, 0);
  }, [stufe]);
  return null;
}

export function Weg({ onWeg }) {
  useEffect(onWeg, []);
  return null;
}

// Oben nur das Kürzel, in der Liste jede Sprache mit ihrem eigenen Namen. Flaggen stehen für Länder, nicht für Sprachen.
const KUERZEL = { bs: 'BKS' },
  kuerzel = code => KUERZEL[code] || code.split('-')[0].toUpperCase();
export function Sprachen({ liste, lang, setze, t }) {
  if (liste.length < 2) return null;
  const name = s => s.name.replace(/ \(Sie\)$/, ''),
    jetzt = liste.find(s => s.code === lang) || liste[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="min-w-11 gap-1 px-2.5 text-sm"
          aria-label={`${t('app.sprache')}: ${name(jetzt)}`}
        >
          {kuerzel(jetzt.code)}
          <ChevronDown className="size-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        collisionPadding={12}
        className="max-h-(--radix-dropdown-menu-content-available-height) min-w-52 overflow-y-auto"
      >
        <DropdownMenuRadioGroup value={lang} onValueChange={setze}>
          {liste.map(s => (
            <DropdownMenuRadioItem key={s.code} value={s.code} lang={s.code}>
              {name(s)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Kopf({ st, t, lang, sprache, immerDunkel, versteckeMarke, onHome }) {
  return (
    <header data-slot="kopf" className="border-b">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-2.5">
        <button
          type="button"
          onClick={onHome}
          aria-label={`${st.salon.name}, ${t('app.start')}`}
          className="min-w-0 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Marke look={st.look} name={st.salon.name} className={versteckeMarke && 'sr-only'} />
        </button>
        <div className="flex shrink-0 items-center">
          <Sprachen liste={st.sprachen} lang={lang} setze={sprache} t={t} />
          {!immerDunkel && <ThemaKnopf t={t} />}
        </div>
      </div>
    </header>
  );
}

export function Fuss({ salon, t }) {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-4xl flex-wrap gap-x-5 gap-y-1 px-4 py-6 text-sm text-muted-foreground">
        {salon.street && (
          <span>
            {salon.name}, {salon.street}, {salon.city}
          </span>
        )}
        <a className="underline underline-offset-4" href="/impressum">
          {t('app.impressum')}
        </a>
        <a className="underline underline-offset-4" href="/datenschutz">
          {t('app.datenschutz')}
        </a>
      </div>
    </footer>
  );
}
