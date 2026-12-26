// Zu erledigen: immer nur eine Sache im Blick. Erst entscheiden und schreiben, dann „Nächster“ oder „Überspringen“.
import {
  ArrowRight,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Hourglass,
  MapPin,
  Package,
  Phone,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Empty } from '@/components/ui/empty';
import { Progress } from '@/components/ui/progress';
import { cn, geld, vorname } from '@/lib/utils';
import { ConciergeKnopf } from './concierge.jsx';
import {
  KIND,
  T,
  antwortBis,
  aufgaben,
  dauer,
  eilt,
  kurz,
  nichtDa,
  preis,
  tagText,
  umfeld,
  useApp,
  vonSelbst,
  wann,
} from './kern.js';
import { Fehlt, Frueher, GEKLAERT, Geklaert, WEG, Wege, wege } from './nachricht.jsx';

const schluessel = a => [a.b.id, a.kind || a.was || a.art].join();
const TITEL = {
  concierge: a => (a.was === 'ende' ? 'Ende melden' : 'Beginn melden'),
  anfrage: () => 'Anfrage',
  eilig: a => KIND[a.kind],
  nachricht: a => KIND[a.kind],
};
const Anruf = ({ b, children = 'Anrufen', ...p }) =>
  b.phone ? (
    <Button variant="outline" className="rounded-full" asChild {...p}>
      <a href={'tel:' + b.phone.replace(/\s/g, '')}>
        <Phone />
        {children}
      </a>
    </Button>
  ) : null;

// Alles, was man für die Entscheidung wissen muss
function Angaben({ a: { b, art, kind } }) {
  const { rows, cfg, oeffne } = useApp(),
    anfrage = art === 'anfrage',
    weg =
      b.phone &&
      rows.some(x => x.st === 'no' && x.id !== b.id && x.phone && T.phoneKey(x.phone) === T.phoneKey(b.phone));
  return (
    <div className="grid gap-3">
      <div className="flex items-start justify-between gap-3">
        <h2 tabIndex={-1} data-slot="wer" className="min-w-0 text-3xl leading-tight font-bold break-words outline-none">
          {b.name}
        </h2>
        <Button variant="link" className="shrink-0 px-0" onClick={() => oeffne(b.id)}>
          Details
        </Button>
      </div>
      <div>
        {b.alt && <p className="text-muted-foreground line-through">{wann(b.alt)}</p>}
        <p className="text-lg">{tagText(b.d)}</p>
        <p className="font-display text-3xl leading-tight font-bold tabular-nums">
          {T.hm(b.s)}
          <span className="font-sans text-lg font-normal text-muted-foreground">
            {' '}
            bis {T.hm((b.s + b.dur) % 1440)} Uhr
          </span>
        </p>
        <p>{[b.sname, dauer(b.dur), preis(b, cfg.land)].filter(Boolean).join(', ')}</p>
      </div>
      {anfrage && (
        <ul className="grid gap-0.5 text-muted-foreground">
          {umfeld(rows, b).map(t => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      {anfrage && b.until && (
        <p
          data-slot="frist"
          className={cn('flex gap-2', eilt(b) ? 'font-medium text-warnung' : 'text-muted-foreground')}
        >
          <Hourglass className="mt-0.5 size-5 shrink-0" />
          Antworte bis {antwortBis(b)}. Sonst wird die Zeit wieder frei.
        </p>
      )}
      {kind === 'abgelehnt' && b.end?.by === 'frist' && (
        <p data-slot="frist" className="flex gap-2 text-warnung">
          <Hourglass className="mt-0.5 size-5 shrink-0" />
          Die Anfrage ist abgelaufen, die Zeit ist wieder frei. Sag kurz Bescheid oder trag eine neue Zeit ein.
        </p>
      )}
      {anfrage && weg && (
        <p className="flex gap-2 text-warnung">
          <TriangleAlert className="mt-0.5 size-5 shrink-0" />
          Ist schon einmal nicht gekommen.
        </p>
      )}
      {anfrage && (b.adr || b.felder || b.prod) && (
        <dl className="grid gap-2 rounded-lg bg-muted px-4 py-3">
          {b.adr && (
            <div className="flex gap-2">
              <dt>
                <MapPin className="mt-0.5 size-5 text-muted-foreground" />
                <span className="sr-only">Adresse</span>
              </dt>
              <dd className="min-w-0 break-words">{b.adr}</dd>
            </div>
          )}
          {b.felder?.map(f => (
            <div key={f.label}>
              <dt className="text-sm text-muted-foreground">{f.label}</dt>
              <dd className="break-words">{f.wert}</dd>
            </div>
          ))}
          {b.prod && (
            <div className="flex gap-2">
              <dt>
                <Package className="mt-0.5 size-5 text-muted-foreground" />
                <span className="sr-only">Artikel zum Mitnehmen</span>
              </dt>
              <dd>{b.prod.map(p => `${p.n} × ${p.name} (${geld(p.n * p.price, cfg.land)})`).join(', ')}</dd>
            </div>
          )}
        </dl>
      )}
      {b.notiz && (
        <p className="rounded-lg bg-muted px-4 py-3">
          <span className="block text-sm text-muted-foreground">Deine Notiz</span>
          {b.notiz}
        </p>
      )}
      {b.err && <p className="text-warnung">Automatisch hat es nicht geklappt: {b.err}</p>}
      {!b.err && ['anfrage', 'eilig', 'nachricht'].includes(art) && nichtDa(b, kind) && (
        <p data-slot="nicht-da" className="break-words text-warnung">
          {nichtDa(b, kind)}
        </p>
      )}
    </div>
  );
}
// Was zu tun ist. Oben der Hauptweg, darunter, was seltener gebraucht wird.
function Tun({ a, start }) {
  const { tu, on } = useApp(),
    { b, art, kind } = a,
    da = wege(b).length > 0;
  if (art === 'concierge') return <ConciergeKnopf b={b} was={a.was} size="lg" />;
  const ohne = { onStart: weg => start({ a, weg }), onFehler: () => start(null), leise: true };
  if (art === 'anfrage') {
    const auto = vonSelbst(on, b, 'steht'),
      stumm = (p, text) => (
        <Button {...p} onClick={() => tu('confirm', { id: b.id, ohne: true }, { ok: `${b.name} ist bestätigt.` })}>
          <Check />
          {text}
        </Button>
      );
    return (
      <>
        <Fehlt b={b} nachtragen />
        {auto ? (
          <div className="grid gap-2">
            <Button
              size="lg"
              className="rounded-full"
              onClick={() => tu('confirm', { id: b.id }, { ok: `${b.name} ist bestätigt.` })}
            >
              <Check />
              Bestätigen
            </Button>
            <p className="text-sm text-muted-foreground">
              {vorname(b.name)} bekommt die Bestätigung von selbst per {auto}.
            </p>
          </div>
        ) : da ? (
          <div className="grid gap-2">
            <b className="font-semibold">Bestätigen und schreiben per</b>
            <Wege label="Bestätigen und schreiben" b={b} kind="steht" vorher="confirm" {...ohne} />
          </div>
        ) : (
          <div className="grid gap-2">
            <p>WhatsApp und SMS gehen hier nicht. Ruf an und bestätige danach.</p>
            <div className="grid gap-2 sm:flex">
              <Anruf b={b} size="lg" variant="default" />
              {stumm({ size: 'lg', variant: 'outline', className: 'rounded-full' }, 'Am Telefon geklärt')}
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-2 border-t pt-4">
          {da && <Anruf b={b} size="sm" />}
          <Button
            size="sm"
            variant="outline"
            className="rounded-full text-destructive"
            onClick={() => tu('cancel', { id: b.id }, { ok: 'Abgelehnt. Die Zeit ist wieder frei.' })}
          >
            <X />
            Ablehnen
          </Button>
          {da && stumm({ size: 'sm', variant: 'outline', className: 'rounded-full' }, 'Ohne Nachricht bestätigen')}
        </div>
      </>
    );
  }
  return (
    <>
      <Fehlt b={b} />
      {da ? (
        <div className="grid gap-2">
          <b className="font-semibold">{art === 'eilig' ? 'Jetzt mitteilen per' : 'Schreiben per'}</b>
          <Wege label={KIND[kind]} b={b} kind={kind} {...ohne} />
        </div>
      ) : (
        <Anruf b={b} size="lg" variant="default" />
      )}
      <div className="flex flex-wrap gap-2 border-t pt-4">
        {da && <Anruf b={b} size="sm" />}
        {GEKLAERT.includes(kind) ? (
          <Geklaert b={b} kind={kind} size="sm" />
        ) : (
          <Button
            size="sm"
            variant="outline"
            className="rounded-full"
            onClick={() => tu('mark', { id: b.id, kind, how: 'weg' }, { ok: 'Aus der Liste genommen.' })}
          >
            <Check />
            {art === 'eilig' ? 'Weiß Bescheid' : 'Nicht nötig'}
          </Button>
        )}
      </div>
      {['absage', 'abgelehnt'].includes(kind) && <Frueher d={b.d} s={b.s} />}
    </>
  );
}
// Nach dem Tippen bleibt der Kunde stehen, bis man aus WhatsApp zurück ist. So weiß man, wo man war.
function Geoeffnet({ a, weg, naechster, onWeiter, onSpaeter }) {
  const { b } = a,
    kind = a.kind || 'steht';
  return (
    <Card className="gap-5" data-slot="geoeffnet">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-gut-flaeche text-gut">
          <Check className="size-6" />
        </span>
        <div className="grid min-w-0 gap-1">
          <h2 tabIndex={-1} data-slot="wer" className="text-2xl leading-tight font-bold break-words outline-none">
            {a.art === 'anfrage' ? `${b.name} ist bestätigt` : `Nachricht an ${b.name}`}
          </h2>
          <p className="text-muted-foreground">{wann(b)}</p>
        </div>
      </div>
      <p>
        {WEG[weg].name} ist offen, der Text steht schon da. Tipp dort noch auf <b>Senden</b>.
      </p>
      <Button size="lg" className="rounded-full" onClick={onWeiter}>
        {naechster ? (
          <span className="min-w-0 truncate">Gesendet, weiter zu {vorname(naechster.b.name)}</span>
        ) : (
          'Gesendet, fertig'
        )}
        <ArrowRight />
      </Button>
      <div className="grid gap-2 border-t pt-4">
        <p className="text-muted-foreground">Hat es nicht geklappt? Noch einmal öffnen:</p>
        <Wege klein label="Noch einmal öffnen" b={b} kind={kind} leise />
        <Button variant="ghost" size="sm" className="justify-self-start" onClick={onSpaeter}>
          Nicht gesendet, später schreiben
        </Button>
      </div>
      {['absage', 'abgelehnt'].includes(kind) && <Frueher d={b.d} s={b.s} />}
    </Card>
  );
}
function Neuigkeiten({ list }) {
  const { tu, oeffne } = useApp(),
    [laeuft, setLaeuft] = useState(false);
  const alle = async () => {
    setLaeuft(true);
    for (const [i, a] of list.entries()) if (!(await tu('seen', { id: a.b.id }, { ohne: i < list.length - 1 }))) break;
    setLaeuft(false);
  };
  return (
    <section className="grid gap-3" aria-labelledby="h-neu">
      <div className="flex items-center justify-between gap-3">
        <h2 id="h-neu" className="text-xl font-bold">
          Neuigkeiten
        </h2>
        {list.length > 1 && (
          <Button variant="outline" size="sm" className="rounded-full" disabled={laeuft} onClick={alle}>
            <CheckCheck />
            Alle gesehen
          </Button>
        )}
      </div>
      <ul className="divide-y rounded-xl border bg-card">
        {list.map(a => (
          <li key={a.b.id} className="grid gap-2 px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <button
                type="button"
                className="grid min-w-0 justify-items-start gap-1 text-left outline-none focus-visible:underline"
                onClick={() => oeffne(a.b.id)}
              >
                <b className="max-w-full font-semibold break-words">{a.b.name}</b>
                <Badge
                  variant={['abgesagt', 'ohne', 'still', 'verfallen'].includes(a.b.news) || a.b.err ? 'warnung' : 'gut'}
                >
                  {a.text}
                </Badge>
                <span className="text-muted-foreground">
                  {wann(a.b)}, {a.b.sname}
                </span>
              </button>
              <Button
                variant="outline"
                size="sm"
                className="rounded-full"
                aria-label={`${a.b.name}: gesehen`}
                disabled={laeuft}
                onClick={() => tu('seen', { id: a.b.id })}
              >
                <Check />
                Gesehen
              </Button>
            </div>
            {a.b.err && <p className="text-warnung">{a.b.err}</p>}
            {a.b.news === 'still' && (
              <>
                <p>
                  Die Frist ist vorbei, die vorgeschlagene Zeit ist wieder frei. Über den Link kann der Kunde noch
                  selbst eine Zeit wählen.
                </p>
                <div>
                  <Anruf b={a.b} size="sm" />
                </div>
              </>
            )}
            {a.b.news === 'verfallen' && (
              <p>
                Niemand hat rechtzeitig geantwortet, die Zeit ist wieder frei.
                {a.b.msg?.abgelehnt === 'auto' ? ' Der Kunde hat eine E-Mail oder WhatsApp bekommen.' : ''}
              </p>
            )}
            {a.b.news === 'abgesagt' && <Frueher d={a.b.d} s={a.b.s} />}
          </li>
        ))}
      </ul>
    </section>
  );
}
export function Erledigen() {
  const { rows, tu, offen, cfg } = useApp(),
    alle = aufgaben(rows, cfg),
    l = alle.filter(a => a.art !== 'news'),
    news = alle.filter(a => a.art === 'news');
  // weg: in dieser Runde übersprungen. halt: was gerade gezeigt wird, damit Neues nicht dazwischenrutscht. auf: Nachricht ist geöffnet, wartet auf „weiter“.
  const [weg, setWeg] = useState([]),
    [halt, setHalt] = useState(null),
    [auf, setAuf] = useState(null),
    [liste, setListe] = useState(false),
    [gesehen] = useState(() => new Set()),
    oben = useRef(null);
  const frei = l.filter(a => !weg.includes(schluessel(a))),
    a = frei.find(x => schluessel(x) === halt) || frei.find(x => x.b.id === halt?.split(',')[0]) || frei[0],
    k = a && schluessel(a),
    rest = auf ? frei.filter(x => x.b.id !== auf.a.b.id) : frei;
  if (!l.length && !auf) gesehen.clear();
  for (const x of l) gesehen.add(x.b.id);
  const weiter = l.length - frei.length,
    erledigt = [...gesehen].filter(id => !l.some(x => x.b.id === id)).length,
    gesamt = Math.max(1, erledigt + l.length),
    nr = Math.min(gesamt, erledigt + weiter + (auf && !l.some(x => x.b.id === auf.a.b.id) ? 0 : 1));
  const ansicht = auf ? 'auf' + schluessel(auf.a) : k,
    vorige = useRef(ansicht);
  useEffect(() => {
    if (k && !auf) setHalt(k);
  }, [k, auf]);
  // Beim Wechsel nach oben und zum Namen, auch für Vorleseprogramme
  useEffect(() => {
    if (vorige.current === ansicht) return;
    vorige.current = ansicht;
    scrollTo(0, 0);
    oben.current?.querySelector('[data-slot=wer]')?.focus({ preventScroll: true });
  }, [ansicht]);
  const zeige = x => {
    const s = schluessel(x);
    setWeg(w => w.filter(y => y !== s));
    setHalt(s);
    setAuf(null);
    setListe(false);
  };
  const ueberspringen = () => {
      setWeg(w => [...w, k]);
      setHalt(null);
    },
    zurueck = weg.findLast(s => l.some(x => schluessel(x) === s));
  const spaeter = async () => {
    const { a } = auf,
      kind = a.kind || 'steht';
    if (await tu('mark', { id: a.b.id, kind, how: 'offen' }, { ok: 'Steht noch in deiner Liste.' })) {
      setWeg(w => [...w, [a.b.id, kind].join()]);
      setHalt(null);
      setAuf(null);
    }
  };
  const Zeile = ({ x }) => {
    const s = schluessel(x),
      jetzt = !auf && s === k;
    return (
      <li>
        <button
          type="button"
          aria-current={jetzt ? 'true' : undefined}
          onClick={() => zeige(x)}
          className={cn(
            'flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left outline-none hover:bg-accent focus-visible:bg-accent',
            jetzt && 'bg-accent',
          )}
        >
          <span className="grid min-w-0">
            <b className="truncate font-semibold">{x.b.name}</b>
            <span className="text-sm text-muted-foreground">
              {kurz(x.b)}
              {weg.includes(s) && ', übersprungen'}
            </span>
          </span>
          <Badge variant={x.art === 'nachricht' ? 'secondary' : 'warnung'}>{TITEL[x.art](x)}</Badge>
        </button>
      </li>
    );
  };
  const Alle = () => (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {l.map(x => (
        <Zeile key={schluessel(x)} x={x} />
      ))}
    </ul>
  );
  if (!alle.length && !auf)
    return (
      <Empty icon={CheckCheck} titel="Alles erledigt">
        Neue Anfragen und Nachrichten erscheinen hier von selbst.
      </Empty>
    );
  return (
    <div className="mx-auto grid w-full max-w-5xl items-start gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]" ref={oben}>
      <div className="grid min-w-0 gap-8">
        {(l.length > 0 || auf) && (
          <section className="grid gap-4" aria-label="Zu erledigen">
            {(a || auf) && (
              <div className="flex items-center gap-4">
                <span className="shrink-0 font-semibold tabular-nums" aria-live="polite">
                  {nr} von {gesamt}
                </span>
                <Progress value={((nr - 1 + (auf ? 1 : 0)) / gesamt) * 100} aria-label="Fortschritt" />
              </div>
            )}
            {auf ? (
              <Geoeffnet
                key={ansicht}
                {...auf}
                naechster={rest[0]}
                onWeiter={() => {
                  setHalt(rest[0] ? schluessel(rest[0]) : null);
                  setAuf(null);
                }}
                onSpaeter={spaeter}
              />
            ) : a ? (
              <Card key={ansicht} className="gap-5" data-slot="fokus">
                <Badge variant={a.art === 'nachricht' ? 'secondary' : 'warnung'}>{TITEL[a.art](a)}</Badge>
                {a.art === 'eilig' && (
                  <p className="-mt-2 text-warnung">{vorname(a.b.name)} rechnet noch mit dem alten Termin.</p>
                )}
                <Angaben a={a} />
                <Tun a={a} start={setAuf} />
              </Card>
            ) : (
              <Empty icon={CheckCheck} titel="Für jetzt durch">
                {weiter === 1 ? 'Eine Sache hast du übersprungen.' : `${weiter} Sachen hast du übersprungen.`}
                <Button className="mt-2 rounded-full" onClick={() => setWeg([])}>
                  Noch einmal durchgehen
                </Button>
              </Empty>
            )}
            {!auf && a && (
              <div className="flex items-center justify-between gap-2">
                {zurueck ? (
                  <Button variant="ghost" onClick={() => zeige(l.find(x => schluessel(x) === zurueck))}>
                    <ChevronLeft />
                    Zurück
                  </Button>
                ) : (
                  <span />
                )}
                <Button variant="secondary" className="rounded-full" onClick={ueberspringen}>
                  Überspringen
                  <ChevronRight />
                </Button>
              </div>
            )}
            {l.length > 1 && (
              <Collapsible open={liste} onOpenChange={setListe} className="grid gap-2 lg:hidden">
                <CollapsibleTrigger asChild>
                  <Button variant="ghost" className="justify-self-center">
                    {liste ? 'Liste schließen' : `Alle ${l.length} zeigen`}
                    <ChevronDown className={cn('transition-transform', liste && 'rotate-180')} />
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <Alle />
                </CollapsibleContent>
              </Collapsible>
            )}
          </section>
        )}
        {news.length > 0 && <Neuigkeiten list={news} />}
        {offen > 0 && (
          <p className="text-muted-foreground">
            {offen} Rückzahlung{offen > 1 ? 'en laufen' : ' läuft'} noch.
          </p>
        )}
      </div>
      {l.length > 0 && (
        <aside className="hidden gap-2 lg:grid" aria-label="Alle offenen Sachen">
          <h2 className="text-lg font-bold">Offen</h2>
          <Alle />
        </aside>
      )}
    </div>
  );
}
