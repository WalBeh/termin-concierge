import { XIcon } from 'lucide-react';
import { Dialog as D } from 'radix-ui';
import { createContext, useContext, useEffect, useState } from 'react';
import { Drawer as V } from 'vaul';
import { Bereich } from '@/lib/offen';
import { Verlassen } from './alert-dialog';
import { cn } from '@/lib/utils';
// Wie von shadcn empfohlen: am Handy ein Drawer zum Herunterziehen, am großen Bildschirm ein Dialog
const gross = matchMedia('(min-width: 640px)'),
  Breit = createContext(true);
// Heruntergezogen, aber nicht geschlossen: Der Drawer bleibt sonst unten stehen
const hoch = () =>
  requestAnimationFrame(() => {
    for (const e of document.querySelectorAll('[data-vaul-drawer],[data-vaul-overlay]')) {
      e.style.transform = '';
      e.style.opacity = '';
    }
  });
export function Sheet({ onOpenChange, ...p }) {
  const [liste] = useState(() => new Set()),
    [frage, setFrage] = useState(false),
    aendern = v => {
      if (!v && liste.size) {
        setFrage(true);
        hoch();
      } else onOpenChange?.(v);
    };
  const [breit, setBreit] = useState(gross.matches);
  useEffect(() => {
    const f = () => setBreit(gross.matches);
    gross.addEventListener('change', f);
    return () => gross.removeEventListener('change', f);
  }, []);
  return (
    <Bereich.Provider value={liste}>
      <Breit.Provider value={breit}>
        {breit ? <D.Root onOpenChange={aendern} {...p} /> : <V.Root onOpenChange={aendern} {...p} />}
        <Verlassen
          auf={frage}
          onBleiben={() => setFrage(false)}
          onWeg={() => {
            setFrage(false);
            onOpenChange?.(false);
          }}
        />
      </Breit.Provider>
    </Bereich.Provider>
  );
}
export function SheetContent({ className, children, title, description, zu = 'Schließen', ...p }) {
  const breit = useContext(Breit),
    X = breit ? D : V;
  const kopf = (
    <div className="flex items-start justify-between gap-3">
      <div className="grid gap-1">
        <X.Title className="font-display text-2xl leading-tight font-bold">{title}</X.Title>
        {description && <X.Description className="text-muted-foreground">{description}</X.Description>}
      </div>
      <X.Close
        className="-mt-1.5 -mr-2 grid size-11 shrink-0 place-items-center rounded-md outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
        aria-label={zu}
      >
        <XIcon className="size-5" />
      </X.Close>
    </div>
  );
  const ohne = description ? {} : { 'aria-describedby': undefined };
  return (
    <X.Portal>
      <X.Overlay className="fixed inset-0 z-40 bg-black/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      {breit ? (
        <D.Content
          data-slot="dialog-content"
          {...ohne}
          className={cn(
            'fixed top-1/2 left-1/2 z-50 grid max-h-[90dvh] w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border bg-background p-6 shadow-lg duration-200 outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95',
            className,
          )}
          {...p}
        >
          {kopf}
          {children}
        </D.Content>
      ) : (
        <V.Content
          data-slot="drawer-content"
          {...ohne}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-xl border-t bg-background outline-none"
          {...p}
        >
          <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-input" aria-hidden="true" />
          <div
            className={cn(
              'grid gap-4 overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]',
              className,
            )}
          >
            {kopf}
            {children}
          </div>
        </V.Content>
      )}
    </X.Portal>
  );
}
