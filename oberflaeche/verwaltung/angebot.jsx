// Angebote des Betriebs (im Code „services“): Übersicht, Assistent zum Anlegen und Bearbeiten im Blatt.
import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Entscheidung } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Progress } from '@/components/ui/progress';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { toast } from '@/components/ui/sonner';
import { Switch } from '@/components/ui/switch';
import { Feld, Haken } from '@/components/feld';
import { Piktogramm } from '@/components/piktogramm';
import { bildUrl, rechneBild } from '@/lib/bild';
import { useOffen } from '@/lib/offen';
import { cn, preisText, preisZahl, waehrung } from '@/lib/utils';
import { Bildwahl, EINHEITEN, ORTE, Verfuegbar, Wiederkommen } from './angebot-teile.jsx';
import { DirektLink, Uebersetzungen } from './angebot-uebersetzung.jsx';
import { DAUERN, T, dauer, now, preis, stand, takt, useApp } from './kern.js';
import { Symbolwahl } from './symbolwahl.jsx';
import { Form, Speichern } from './teile.jsx';

// Die Teile eines Angebots. Beim Anlegen kommen sie als Schritte nacheinander, beim Ändern stehen sie zum Aufklappen untereinander.
// kurz fasst zusammen, was eingestellt ist. pruefe nennt den Fehler, den sonst erst der Server beim Speichern meldet.
const TEILE = [
  {
    titel: 'Name und Bild',
    frage: 'Was bietest du an?',
    kurz: x => `${x.name.trim() || 'Noch kein Name'}, ${x.bild || x.foto ? 'mit' : 'ohne'} Bild`,
    pruefe: x => x.name.trim().length < 2 && 'Bitte gib dem Angebot einen Namen.',
  },
  {
    titel: 'Dauer und Preis',
    frage: 'Wie lange dauert es und was kostet es?',
    kurz: (x, cfg) =>
      [
        dauer(x.dur || cfg.slot) + (x.puf ? ` + ${x.puf} Min. Pause` : ''),
        Number.isNaN(preisZahl(x.price))
          ? 'Preis stimmt noch nicht'
          : preis({ ...x, price: preisZahl(x.price) }, cfg.land) || 'ohne Preis',
      ].join(', '),
    pruefe: x => {
      const n = preisZahl(x.price);
      return n != null && !(n >= 0 && n <= 20000) && 'Bitte prüf den Preis, zum Beispiel 25 oder 25,50.';
    },
  },
  {
    titel: 'Ort',
    frage: 'Wo findet der Termin statt?',
    kurz: x => (x.ort === 'hier' && x.wo?.trim()) || ORTE.find(o => o[0] === x.ort)[1],
  },
  {
    titel: 'Wann buchbar',
    frage: 'Wann können Kunden es buchen?',
    kurz: x => stand(x).text || 'Immer, wenn du geöffnet hast',
    pruefe: x => x.von && T.diff(now().d, x.von) > 365 && 'Der Zeitraum darf höchstens ein Jahr voraus beginnen.',
  },
  {
    titel: 'Wiederkommen',
    frage: 'Wann kommen Kunden wieder?',
    kurz: x =>
      !x.rhythmus
        ? 'Kein fester Rhythmus'
        : !T.rhythmusOk({ ...x.rhythmus, n: +x.rhythmus.n })
          ? 'Rhythmus stimmt noch nicht'
          : `Nach ${takt({ ...x.rhythmus, n: +x.rhythmus.n })}, ${x.erinnern ? 'mit' : 'ohne'} Erinnerung`,
    pruefe: x =>
      x.rhythmus &&
      !T.rhythmusOk({ ...x.rhythmus, n: +x.rhythmus.n }) &&
      `Bitte ${T.RHYTHMUS[x.rhythmus.e].join(' bis ')} ${EINHEITEN.find(e => e[0] === x.rhythmus.e)[1]} eintragen.`,
  },
];
function Teil({ nr, x, set, foto, setFoto, fehler }) {
  const { cfg } = useApp();
  if (nr === 0)
    return (
      <>
        <div className="grid grid-cols-[auto_1fr] items-start gap-3">
          <div className="pt-7.5">
            <Symbolwahl wert={x.icon} onChange={icon => set({ icon })} />
          </div>
          <Feld label="Name" value={x.name} onChange={name => set({ name })} maxLength={60} fehler={fehler} />
        </div>
        <Feld
          label="Kurze Beschreibung"
          zusatz="freiwillig"
          value={x.info}
          onChange={info => set({ info })}
          maxLength={160}
        />
        <Bildwahl
          x={x}
          foto={foto}
          setFoto={setFoto}
          onWeg={() => {
            setFoto(null);
            set({ bild: null });
          }}
        />
      </>
    );
  if (nr === 1)
    return (
      <>
        <div className="grid grid-cols-2 gap-3">
          <Feld
            label="Dauer"
            liste={[[0, `Standard (${dauer(cfg.slot)})`], ...DAUERN.map(d => [d, dauer(d)])]}
            value={x.dur || 0}
            onChange={d => set({ dur: d || null })}
          />
          <Feld
            label="Pause danach"
            liste={[0, 5, 10, 15, 20, 30, 45, 60, 90, 120].map(d => [d, d ? dauer(d) : 'keine'])}
            value={x.puf}
            onChange={puf => set({ puf })}
          />
        </div>
        <p className="-mt-2 text-sm text-muted-foreground">
          Der Kalender hält dafür {dauer(T.planen(x.dur || cfg.slot, cfg.sicher || 0) + x.puf)} frei, samt Pause. Die
          ist zum Beispiel für Anfahrt oder Aufräumen.
        </p>
        <Feld
          label={`Preis in ${waehrung(cfg.land)}`}
          hint="Leer lassen, wenn kein Preis dastehen soll. 0 heißt kostenlos."
          inputMode="decimal"
          value={x.price}
          onChange={price => set({ price })}
          fehler={fehler}
        />
        {preisZahl(x.price) !== 0 && (
          <Haken checked={x.ab} onChange={ab => set({ ab })}>
            {x.price.trim() ? 'Das ist ein Mindestpreis, zeig „ab“ davor' : '„nach Aufwand“ dazuschreiben'}
          </Haken>
        )}
      </>
    );
  if (nr === 2)
    return (
      <>
        <Feld
          label="Wo findet der Termin statt?"
          liste={ORTE}
          value={x.ort}
          onChange={ort => set({ ort })}
          hint={x.ort === 'online' ? 'Den Link zum Gespräch schickst du deinen Kunden selbst.' : undefined}
        />
        {x.ort === 'hier' && (
          <Feld
            label="Andere Adresse"
            zusatz="freiwillig"
            hint="Zum Beispiel auf einer Tour. Leer heißt: an deiner eigenen Adresse."
            value={x.wo || ''}
            onChange={wo => set({ wo })}
            maxLength={120}
          />
        )}
      </>
    );
  if (nr === 4) return <Wiederkommen x={x} set={set} fehler={fehler} />;
  return (
    <>
      <Verfuegbar x={x} set={set} />
      {fehler && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {fehler}
        </p>
      )}
    </>
  );
}
// Gemeinsam für Anlegen und Ändern: der Entwurf, die Prüfung je Teil und das Speichern samt Bild
function useEntwurf(s, onOk) {
  const [x, setX] = useState({ ...s, price: preisText(s.price) }),
    [foto, setFoto] = useState(null),
    [fehler, setFehler] = useState(null),
    [laeuft, setLaeuft] = useState(false);
  useEffect(() => {
    if (foto) return () => URL.revokeObjectURL(foto.url);
  }, [foto?.url]);
  useOffen([x, foto]);
  const pruefe = nr => {
    const t = TEILE[nr].pruefe?.(x);
    setFehler(t ? { nr, text: t } : null);
    return !t;
  };
  const sichern = async () => {
    if (laeuft) return;
    setLaeuft(true);
    try {
      let bildNeu;
      try {
        bildNeu = foto && (await rechneBild(foto));
      } catch {
        return toast.error('Dieses Bild lässt sich nicht verarbeiten. Nimm bitte ein anderes.');
      }
      await onOk({
        ...x,
        price: preisZahl(x.price),
        rhythmus: x.rhythmus ? { ...x.rhythmus, n: +x.rhythmus.n } : null,
        ...(bildNeu ? { bildNeu } : {}),
      });
    } finally {
      setLaeuft(false);
    }
  };
  const teil = nr => ({
    nr,
    x,
    foto,
    setFoto,
    set: y => {
      setX(o => ({ ...o, ...y }));
      setFehler(null);
    },
    fehler: fehler?.nr === nr ? fehler.text : undefined,
  });
  return { teil, pruefe, sichern, laeuft, kurz: (nr, cfg) => TEILE[nr].kurz({ ...x, foto }, cfg) };
}
// Neues Angebot: ein Schritt nach dem anderen, am Ende ein Überblick. Gespeichert wird erst dort.
function Assistent({ s, onOk }) {
  const { cfg } = useApp(),
    e = useEntwurf(s, onOk),
    [nr, setNr] = useState(0),
    [gesehen, setGesehen] = useState(false),
    kopf = useRef(null),
    letzter = TEILE.length,
    ende = nr === letzter;
  const geh = n => {
    setNr(n);
    if (n === letzter) setGesehen(true);
  };
  useEffect(() => {
    if (!nr && !gesehen) return;
    kopf.current.closest('.overflow-y-auto')?.scrollTo(0, 0);
    kopf.current.focus({ preventScroll: true });
  }, [nr]);
  return (
    <Form onSubmit={() => (ende ? e.sichern() : e.pruefe(nr) && geh(gesehen ? letzter : nr + 1))}>
      <div className="grid gap-2">
        <Progress value={((nr + 1) / (letzter + 1)) * 100} aria-label="Fortschritt" />
        <p className="text-sm text-muted-foreground">
          Schritt {nr + 1} von {letzter + 1}
        </p>
        <h3 ref={kopf} tabIndex={-1} className="text-xl leading-snug font-semibold outline-none">
          {ende ? 'Passt alles?' : TEILE[nr].frage}
        </h3>
      </div>
      {ende ? (
        <>
          <p className="-mt-2 text-muted-foreground">Tipp auf eine Zeile, um sie zu ändern.</p>
          <ItemGroup>
            {TEILE.map((t, i) => (
              <Item key={t.titel} asChild>
                <button type="button" className="hover:bg-accent/60" onClick={() => geh(i)}>
                  <ItemContent>
                    <ItemDescription>{t.titel}</ItemDescription>
                    <ItemTitle className="break-words first-letter:uppercase">{e.kurz(i, cfg)}</ItemTitle>
                  </ItemContent>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                </button>
              </Item>
            ))}
          </ItemGroup>
        </>
      ) : (
        <Teil key={nr} {...e.teil(nr)} />
      )}
      <div className="flex justify-between gap-2">
        {nr > 0 ? (
          <Button variant="outline" disabled={e.laeuft} onClick={() => geh(nr - 1)}>
            Zurück
          </Button>
        ) : (
          <span />
        )}
        <Speichern text={ende ? 'Hinzufügen' : gesehen ? 'Zum Überblick' : 'Weiter'} disabled={e.laeuft} />
      </div>
    </Form>
  );
}
// Bestehendes Angebot: alle Teile auf einen Blick, nur der angetippte ist offen
function LeistungBlatt({ s, onOk, onWeg }) {
  const { cfg } = useApp(),
    e = useEntwurf(s, onOk),
    [auf, setAuf] = useState(null);
  const los = () => {
    const falsch = TEILE.findIndex((_, i) => !e.pruefe(i));
    if (falsch < 0) return e.sichern();
    setAuf(falsch);
  };
  return (
    <Form onSubmit={los}>
      <ItemGroup>
        {TEILE.map((t, i) => (
          <Collapsible key={t.titel} open={auf === i} onOpenChange={v => setAuf(v ? i : null)}>
            <CollapsibleTrigger asChild>
              <Item asChild>
                <button type="button" className="group hover:bg-accent/60">
                  <ItemContent>
                    <ItemTitle>{t.titel}</ItemTitle>
                    <ItemDescription className="break-words first-letter:uppercase">{e.kurz(i, cfg)}</ItemDescription>
                  </ItemContent>
                  <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
                </button>
              </Item>
            </CollapsibleTrigger>
            <CollapsibleContent className="grid grid-cols-1 gap-5 px-4 pt-2 pb-5">
              <Teil {...e.teil(i)} />
            </CollapsibleContent>
          </Collapsible>
        ))}
      </ItemGroup>
      <DirektLink id={s.id} />
      <div className="flex justify-between gap-2">
        <Speichern disabled={e.laeuft} />
        {onWeg && (
          <Button variant="ghost" className="text-destructive" onClick={onWeg}>
            <Trash2 />
            Löschen
          </Button>
        )}
      </div>
    </Form>
  );
}
export function Leistungen() {
  const { cfg, tu } = useApp(),
    l = cfg.services,
    [auf, setAuf] = useState(null),
    s =
      auf === 'neu'
        ? { id: '', name: '', icon: cfg.look.icon, dur: null, puf: 0, price: null, ab: false, ort: 'hier', info: '' }
        : l[auf];
  // Hat der Betrieb Übersetzungen selbst geschrieben und ändert nun das Original, entscheidet er, ob sie noch passen
  const [frage, setFrage] = useState(null);
  const sichern = async (services, ok, x = { fragen: true }) => {
    const r = await tu('cfg', { set: { services }, ...x }, { fn: r => (r.frage ? '' : ok) });
    if (r?.frage) setFrage({ services, ok, sprachen: r.frage });
    else if (r) setAuf(null);
  };
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Mit dem Schalter nimmst du etwas aus der Online-Buchung. Tipp auf den Namen, um etwas zu ändern. Unter „Wann
        buchbar“ stehen Zeitraum und Pause.
      </p>
      <ItemGroup>
        {l.map((s, i) => {
          const z = stand(s);
          return (
            <div key={s.id} className="flex items-center">
              <Item asChild className="min-w-0 flex-1">
                <button type="button" onClick={() => setAuf(i)} className="hover:bg-accent/60">
                  {s.bild ? (
                    <img
                      src={bildUrl(s, true)}
                      alt=""
                      className={cn(
                        'size-10 shrink-0 rounded-lg object-cover',
                        (z.aus || z.vorbei) && 'opacity-50 grayscale',
                      )}
                    />
                  ) : (
                    <ItemMedia className={z.aus || z.vorbei ? 'bg-muted text-muted-foreground' : ''}>
                      <Piktogramm name={s.icon} />
                    </ItemMedia>
                  )}
                  <ItemContent>
                    <ItemTitle>{s.name}</ItemTitle>
                    <ItemDescription>
                      {dauer(s.dur || cfg.slot)}
                      {s.puf ? ` + ${s.puf} Min. Pause` : ''}
                      {preis(s, cfg.land) && `, ${preis(s, cfg.land)}`}
                      {s.ort !== 'hier' && `, ${s.ort === 'kunde' ? 'beim Kunden' : 'online'}`}
                    </ItemDescription>
                    {z.text && (
                      <ItemDescription className="font-medium text-warnung first-letter:uppercase">
                        {z.text}
                      </ItemDescription>
                    )}
                  </ItemContent>
                  <ItemActions>
                    <ChevronRight className="size-5 text-muted-foreground" />
                  </ItemActions>
                </button>
              </Item>
              {!z.vorbei && (
                <span className="px-4">
                  <Switch
                    checked={!z.aus}
                    aria-label={`${s.name} online buchbar`}
                    onCheckedChange={v =>
                      sichern(
                        l.map((y, k) => (k === i ? { ...y, pause: v ? null : { von: now().d, ab: null } } : y)),
                        v ? `${s.name} ist wieder online buchbar.` : `${s.name} ist aus. Gebuchte Termine bleiben.`,
                      )
                    }
                  />
                </span>
              )}
            </div>
          );
        })}
      </ItemGroup>
      <Button variant="outline" className="justify-self-start" disabled={l.length >= 30} onClick={() => setAuf('neu')}>
        <Plus />
        Angebot dazu
      </Button>
      <Sheet open={!!s} onOpenChange={v => !v && setAuf(null)}>
        <SheetContent title={auf === 'neu' ? 'Neues Angebot' : 'Angebot ändern'}>
          {auf === 'neu' ? (
            <Assistent s={s} onOk={x => sichern([...l, x], `${x.name.trim()} ist dabei.`)} />
          ) : (
            s && (
              <LeistungBlatt
                key={auf}
                s={s}
                onOk={x =>
                  sichern(
                    l.map((y, i) => (i === auf ? x : y)),
                    'Gespeichert.',
                  )
                }
                onWeg={
                  l.length > 1
                    ? () =>
                        sichern(
                          l.filter((_, i) => i !== auf),
                          'Gelöscht. Schon gebuchte Termine bleiben.',
                        )
                    : null
                }
              />
            )
          )}
          {s && auf !== 'neu' && <Uebersetzungen id={s.id} />}
        </SheetContent>
      </Sheet>
      <Entscheidung
        auf={!!frage}
        titel="Passen deine Übersetzungen noch?"
        text={`Du hast den Text geändert, aber eigene Übersetzungen dafür geschrieben: ${frage?.sprachen.join(', ')}.`}
        ja="Ja, behalten"
        nein={cfg.uebersetzen ? 'Neu übersetzen' : 'Verwerfen'}
        onZu={() => setFrage(null)}
        onWahl={behalten => {
          const { services, ok } = frage;
          setFrage(null);
          sichern(services, ok, { behalten });
        }}
      />
    </div>
  );
}
