import {
  CalendarDays,
  CircleAlert,
  CircleQuestionMark,
  ExternalLink,
  ListTodo,
  LockKeyhole,
  Plus,
  Settings,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Auffangnetz } from '@/components/auffangnetz';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Verlassen } from '@/components/ui/alert-dialog';
import { Toaster, toast } from '@/components/ui/sonner';
import { ThemaKnopf } from '@/components/thema';
import { api, useLaden, useLeitung, useTakt } from '@/lib/server';
import { offen } from '@/lib/offen';
import { cn } from '@/lib/utils';
import { zeigeVerwaltung } from '@/lib/look';
import { Marke } from '@/components/piktogramm';
import { Anmelden } from './anmelden.jsx';
import { Einrichtung } from './einrichtung.jsx';
import { Einstellungen } from './einstellungen.jsx';
import { Eintragen } from './eintragen.jsx';
import { Erledigen } from './erledigen.jsx';
import { Kontext, N, T, aufgaben, fehlend, now } from './kern.js';
import { Angehalten } from './schluessel.jsx';
import { Naechster, Tag, Uebersicht } from './tag.jsx';
import { TerminBlatt } from './termin.jsx';

const TABS = [
  ['tag', 'Kalender', CalendarDays],
  ['tun', 'Zu erledigen', ListTodo],
  ['set', 'Einstellungen', Settings],
];
// Jede Ansicht hat eine eigene Adresse, damit „Zurück“ und Neuladen funktionieren
const WEG = { tag: '#kalender', tun: '#zu-erledigen', set: '#einstellungen' };
const lies = () => {
  const [t, z] = location.hash.split('/'),
    k = Object.keys(WEG).find(k => WEG[k] === t);
  return { tab: k || 'tag', ziel: (k === 'set' && z) || null };
};
const OBEN =
  'flex min-h-11 items-center gap-1.5 text-sm underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50';
// Bleibt beim Scrollen stehen, damit niemand die Verwaltung mit der Kundenseite verwechselt
const Leiste = ({ titel }) => (
  <div
    data-slot="leiste"
    className="sticky top-0 z-20 border-b bg-foreground text-background dark:bg-muted dark:text-foreground"
  >
    <div className="mx-auto flex min-h-11 max-w-7xl items-center justify-between gap-3 px-4">
      <p className="flex min-w-0 items-center gap-2 font-semibold">
        <LockKeyhole className="size-4.5 shrink-0" />
        <span className="truncate">{titel}</span>
        <span className="hidden font-normal opacity-80 sm:inline">nur für dich sichtbar</span>
      </p>
      <span className="flex shrink-0 items-center gap-4">
        <a href="/docs/" target="_blank" rel="noopener" className={OBEN}>
          <CircleQuestionMark className="size-5 sm:size-4" />
          <span className="max-sm:sr-only">Hilfe</span>
        </a>
        <a href="/" target="_blank" rel="noopener" className={cn(OBEN, 'underline')}>
          Kundenseite
          <ExternalLink className="size-4" />
        </a>
      </span>
    </div>
  </div>
);
function App() {
  const code = location.hash.match(/^#start=([\w-]{16,80})$/)?.[1],
    [neu, setNeu] = useState(!!code);
  const { stand: s, setStand, fehler, laden } = useLaden('/admin', !neu);
  useLeitung('/api/live?admin=1', laden, !!s);
  useTakt();
  const [{ tab, ziel }, setWeg] = useState(lies),
    [frage, setFrage] = useState(null),
    weg = useRef(location.hash),
    [tag, setTag] = useState(null),
    [offenId, setOffen] = useState(null),
    [eintrag, setEintrag] = useState(null),
    [seite, setSeite] = useState({ k: 0 });
  useEffect(() => {
    const los = () => {
      const h = location.hash;
      if (h === weg.current) return;
      if (offen.ja) {
        history.pushState(null, '', weg.current || '#kalender');
        return setFrage(() => () => history.back());
      }
      weg.current = h;
      setWeg(lies());
    };
    const zu = e => {
      if (offen.ja) e.preventDefault();
    };
    history.scrollRestoration = 'manual';
    addEventListener('hashchange', los);
    addEventListener('beforeunload', zu);
    return () => {
      removeEventListener('hashchange', los);
      removeEventListener('beforeunload', zu);
    };
  }, []);
  useEffect(() => {
    if (tab !== 'set') scrollTo(0, 0);
  }, [tab]);
  useMemo(() => s && T.configure(s.cfg), [s]);
  const breit = matchMedia('(min-width: 1024px)').matches,
    sehrBreit = matchMedia('(min-width: 1280px)').matches,
    zahl = s ? aufgaben(s.rows, s.cfg).length : 0;
  const [texte, setTexte] = useState({}),
    an = s?.cfg.sprachen.an.join();
  useEffect(() => {
    if (an)
      Promise.all(an.split(',').map(async l => [l, (await api('/sprache/' + l)).texte])).then(
        x => setTexte(Object.fromEntries(x)),
        () => {},
      );
  }, [an, s?.sv]);
  useEffect(() => {
    if (s) zeigeVerwaltung(s.cfg.look, `${zahl ? `(${zahl}) ` : ''}Verwaltung, ${s.cfg.salon.name}`);
  }, [zahl, s?.cfg.look, s?.cfg.salon.name]);
  if (neu || fehler?.status === 401)
    return (
      <>
        <Anmelden
          code={neu ? code : null}
          fresh={fehler?.daten.fresh}
          onDrin={() => {
            setNeu(false);
            laden();
          }}
        />
        <Toaster />
      </>
    );
  if (fehler?.daten?.error === 'schluessel')
    return (
      <>
        <Angehalten d={fehler.daten} laden={laden} />
        <Toaster />
      </>
    );
  if (!s)
    return (
      <main className="mx-auto grid max-w-3xl gap-4 p-4">
        {fehler ? (
          <>
            <p role="alert">{fehler.daten?.text || fehler.message}</p>
            <Button onClick={laden}>Noch einmal versuchen</Button>
          </>
        ) : (
          <>
            <Skeleton className="h-12" />
            <Skeleton className="h-96" />
          </>
        )}
      </main>
    );
  // Jede Änderung geht sofort an den Server. Danach zeigt ein kurzer Hinweis, was passiert ist, oft mit Rückgängig.
  async function tu(op, x = {}, { ok, fn, leise, ohne } = {}) {
    try {
      const r = await api('/admin/op', { op, ...x });
      if (!ohne) await laden();
      const text = fn ? fn(r) : ok;
      if (text && !leise)
        toast(text, {
          id: 'tat',
          duration: r.undo ? 7000 : 3500,
          action: undefined,
          ...(r.undo
            ? {
                action: {
                  label: 'Rückgängig',
                  onClick: () => tu('undo', { undo: r.undo }, { ok: 'Rückgängig gemacht.' }),
                },
              }
            : {}),
        });
      return r;
    } catch (e) {
      toast.error(e.message);
      if (e.status === 401 || e.status === 409) laden();
      return null;
    }
  }
  const nachricht = (kind, b, extra) =>
    N.message(kind, b, {
      tx: texte[b.lang] || texte[s.cfg.sprachen.std],
      betrieb: s.cfg.salon.name,
      base: s.cfg.base,
      extra: extra ?? b.extra,
    });
  if (!texte[s.cfg.sprachen.std])
    return (
      <main className="mx-auto grid max-w-3xl gap-4 p-4">
        <Skeleton className="h-12" />
        <Skeleton className="h-96" />
      </main>
    );
  const kontakt = b => N.kontakt(b, { tx: texte[b.lang] || texte[s.cfg.sprachen.std], betrieb: s.cfg.salon.name });
  const c = { ...s, tu, laden, nachricht, kontakt, oeffne: setOffen, zuSeite: k => geheTab('set', k) },
    d = tag || now().d;
  const fehlt = s.cfg.setup < 9 ? [] : fehlend(s),
    geheTab = (k, z = null) => {
      const h = WEG[k] + (z ? '/' + z : ''),
        los = () => {
          location.hash = h;
        };
      if (h === location.hash) scrollTo(0, 0);
      else if (offen.ja) setFrage(() => los);
      else los();
    },
    setTab = k => geheTab(k);
  // Eine angetippte Lücke übernimmt das Formular daneben, ohne den gewählten Kunden zu vergessen. Alles andere fängt neu an.
  const daneben = sehrBreit && tab === 'tag',
    eintragen = x => {
      if (daneben) setSeite(o => ({ k: o.k + !x?.fix, start: x }));
      else setEintrag(x || {});
    };
  const fertig = t => {
    setTag(t);
    setTab('tag');
  };
  fertig.zu = () => setEintrag(null);
  return (
    <Kontext.Provider value={c}>
      <Leiste titel={s.cfg.setup < 9 ? 'Einrichtung' : tab === 'tag' ? 'Verwaltungskalender' : 'Verwaltung'} />
      <header data-slot="kopf" className="border-b">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5">
          <Marke look={s.cfg.look} name={s.cfg.salon.name} />
          <div className="flex items-center gap-1">
            {s.cfg.setup >= 9 && (
              <nav className="hidden gap-1 lg:flex">
                {TABS.map(([k, l, I]) => (
                  <Button
                    key={k}
                    variant={tab === k ? 'secondary' : 'ghost'}
                    aria-current={tab === k ? 'page' : undefined}
                    onClick={() => geheTab(k)}
                  >
                    <I />
                    {l}
                    {k === 'tun' && zahl > 0 && <Zahl n={zahl} />}
                  </Button>
                ))}
              </nav>
            )}
            {!daneben && (breit || tab !== 'tag') && s.cfg.setup >= 9 && (
              <Button onClick={() => eintragen()}>
                <Plus />
                Eintragen
              </Button>
            )}
            <ThemaKnopf />
          </div>
        </div>
      </header>
      <div className="mx-auto min-h-dvh max-w-7xl px-4 pt-5 pb-44 lg:pb-10">
        {s.cfg.setup < 9 ? (
          <Einrichtung />
        ) : (
          <main className="grid gap-4 pt-1">
            {tab === 'tag' && (
              <div className="grid items-start gap-8 lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[21rem_minmax(0,1fr)_23rem]">
                {breit && (
                  <Card className="sticky top-15 p-3 sm:p-3">
                    <Uebersicht tag={d} setTag={setTag} />
                  </Card>
                )}
                <div className="grid min-w-0 gap-4">
                  {zahl > 0 && (
                    <button
                      type="button"
                      onClick={() => setTab('tun')}
                      className="flex min-h-12 items-center justify-between rounded-lg bg-warnung-flaeche px-4 text-left font-semibold text-warnung outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    >
                      <span>{zahl === 1 ? '1 Sache wartet auf dich' : `${zahl} Sachen warten auf dich`}</span>
                      <span className="underline underline-offset-4">Ansehen</span>
                    </button>
                  )}
                  {fehlt.length > 0 && (
                    <button
                      type="button"
                      data-slot="fehlt"
                      onClick={() => geheTab('set', fehlt.length === 1 ? fehlt[0][0] : null)}
                      className="flex min-h-12 items-center justify-between gap-3 rounded-lg bg-warnung-flaeche px-4 py-2 text-left text-warnung outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    >
                      <span className="flex items-center gap-2">
                        <CircleAlert className="size-5 shrink-0" />
                        <span>
                          {fehlt.length === 1 ? (
                            fehlt[0][1]
                          ) : (
                            <>
                              <b className="font-semibold">In den Einstellungen fehlt noch etwas.</b> {fehlt.length}{' '}
                              Punkte sind offen.
                            </>
                          )}
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold underline underline-offset-4">Ergänzen</span>
                    </button>
                  )}
                  <Naechster />
                  <Tag tag={d} setTag={setTag} onLuecke={x => eintragen({ fix: x })} />
                </div>
                {sehrBreit && (
                  <Card className="sticky top-15">
                    <CardTitle>Termin eintragen</CardTitle>
                    <Eintragen key={seite.k} start={seite.start} tag={tag} onFertig={fertig} />
                  </Card>
                )}
              </div>
            )}
            {tab === 'tun' && <Erledigen />}
            {tab === 'set' && (
              <Einstellungen
                auf={ziel}
                gehe={z => geheTab('set', z)}
                onAb={() => {
                  setStand(null);
                  laden();
                }}
              />
            )}
          </main>
        )}
      </div>
      {s.cfg.setup >= 9 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          {tab === 'tag' && (
            <div className="px-4 pt-3">
              <Button size="lg" className="w-full" onClick={() => eintragen()}>
                <Plus />
                Termin eintragen
              </Button>
            </div>
          )}
          <nav className="grid grid-cols-3">
            {TABS.map(([k, l, I]) => (
              <button
                key={k}
                type="button"
                aria-current={tab === k ? 'page' : undefined}
                onClick={() => geheTab(k)}
                className={cn(
                  'relative grid min-h-15 content-center justify-items-center gap-0.5 text-sm font-medium outline-none focus-visible:bg-accent',
                  tab === k ? 'text-primary' : 'text-muted-foreground',
                )}
              >
                <span className="relative">
                  <I className="size-6" />
                  {k === 'tun' && zahl > 0 && <Zahl n={zahl} className="absolute -top-1.5 left-4" />}
                </span>
                {l}
              </button>
            ))}
          </nav>
        </div>
      )}
      <Sheet open={!!eintrag} onOpenChange={v => !v && setEintrag(null)}>
        <SheetContent title="Termin eintragen">
          {eintrag && <Eintragen start={eintrag} tag={tag} onFertig={fertig} />}
        </SheetContent>
      </Sheet>
      {offenId && (
        <TerminBlatt
          key={offenId}
          id={offenId}
          onZu={() => setOffen(null)}
          setTag={setTag}
          onWieder={(b, takt) => {
            setTab('tag');
            eintragen({ von: b.id, svc: b.svc, kasse: { svc: b.svc, d: b.d, takt } });
          }}
        />
      )}
      <Verlassen
        auf={!!frage}
        onBleiben={() => setFrage(null)}
        onWeg={() => {
          offen.verwerfen();
          setFrage(null);
          frage();
        }}
      />
      <Toaster />
    </Kontext.Provider>
  );
}
const Zahl = ({ n, className }) => (
  <span
    className={cn(
      'grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-xs font-bold text-destructive-foreground',
      className,
    )}
  >
    {n}
  </span>
);
createRoot(document.getElementById('app')).render(
  <Auffangnetz fuer="verwaltung">
    <App />
  </Auffangnetz>,
);
