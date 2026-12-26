import {
  AlertCircle,
  MessageSquareText,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Globe,
  Hourglass,
  Lock,
  Phone,
  Plus,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Empty } from '@/components/ui/empty';
import { Legende, Monat, Tagesbalken, balken } from '@/components/monat';
import { cn } from '@/lib/utils';
import { T, dauer, kommt, kurz, luecken, now, tagText, useApp } from './kern.js';
import { ProfilLegende, TagesProfil, Zeichen } from './profile.jsx';
import { Countdown } from '@/kunde/buchen.jsx';
const anzahl = (rows, d) => rows.filter(b => b.d === d && T.active(b) && b.src !== 'priv').length;
// Monat mit Auslastung und Zahl der Termine je Tag
export function Uebersicht({ tag, setTag }) {
  const { rows, cfg } = useApp(),
    n = now(),
    von = T.add(n.d, -28),
    bis = T.add(n.d, 400);
  const info = d => {
    if (d < von || d > bis) return null;
    const z = anzahl(rows, d),
      x = balken(rows, d, d === n.d ? { d: '', m: 0 } : n),
      text = `${z} ${z === 1 ? 'Termin' : 'Termine'}`,
      p = d >= n.d && T.ausnahme(cfg, d);
    if (!x) return { art: 'zu', text: 'geschlossen' };
    return {
      art: d < n.d ? 'vorbei' : x.frei < 0.05 ? 'voll' : x.frei < 0.4 ? 'wenig' : 'viel',
      zu: x.zu,
      zahl: z || '\u00a0',
      text: `${text}, ${Math.round((1 - x.frei) * 100)} Prozent belegt${p ? `, online: ${p.name}` : ''}`,
      marke: p && <Zeichen p={p} className="size-3.5" />,
    };
  };
  return (
    <div className="grid gap-3">
      <Monat immer von={von} bis={bis} heute={n.d} tag={tag} onTag={setTag} info={info} />
      <Legende texte={{ viel: 'viel frei', wenig: 'wenig frei', voll: 'voll', zu: 'zu' }} />
      <ProfilLegende />
      <p className="text-sm text-muted-foreground">
        Die Zahl sind deine Termine, der Balken zeigt den Tag von früh bis spät.
      </p>
    </div>
  );
}
// Der nächste Termin, höchstens eine Woche voraus. Ein Tipp öffnet ihn.
export function Naechster() {
  const { rows, oeffne } = useApp(),
    n = now(),
    b = rows
      .filter(b => b.st === 'ok' && b.src !== 'priv' && kommt(b) && T.diff(n.d, b.d) < 7)
      .sort((a, b) => T.toMs(a.d, a.s) - T.toMs(b.d, b.s))[0];
  if (!b) return null;
  return (
    <button
      type="button"
      data-slot="naechster"
      onClick={() => oeffne(b.id)}
      className="flex min-h-12 items-center gap-3 rounded-lg border bg-card px-4 py-2 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span className="grid min-w-0 flex-1">
        <span className="text-sm text-muted-foreground">
          Als Nächstes:{' '}
          <span className="font-semibold text-foreground tabular-nums">{b.d === n.d ? T.hm(b.s) : kurz(b)}</span>
          {b.d === n.d && `, in ${dauer(b.s - n.m)}`}
        </span>
        <span className="truncate">
          <b>{b.name || 'Ohne Namen'}</b>
          {b.sname && `, ${b.sname}`}
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
    </button>
  );
}
// Gleichzeitige Termine nebeneinander legen
function spuren(l, min) {
  const r = new Map();
  let gruppe = [],
    ende = -1;
  const zu = () => {
    const n = Math.max(min, ...gruppe.map(x => x.i + 1));
    for (const x of gruppe) r.set(x.b.id, [x.i, n]);
    gruppe = [];
  };
  for (const b of [...l].sort((a, c) => a.s - c.s)) {
    if (b.s >= ende) zu();
    let i = 0;
    while (gruppe.some(x => x.i === i && x.b.s + T.span(x.b) > b.s)) i++;
    gruppe.push({ b, i });
    ende = Math.max(ende, b.s + T.span(b));
  }
  zu();
  return r;
}
export function Tag({ tag, setTag, onLuecke }) {
  const { rows, cfg, oeffne } = useApp(),
    n = now(),
    [monat, setMonat] = useState(false),
    PX = Math.min(3, Math.max(1.25, 36 / T.cfg.dur)),
    pause = T.awayOn(tag) ? null : T.OPEN[T.wd(tag)]?.slice(2),
    day = rows.filter(b => b.d === tag && b.st !== 'off'),
    h = T.hours(tag),
    zu = T.awayOn(tag),
    frei = luecken(rows, tag),
    min = frei.reduce((s, g) => s + g[1] - g[0], 0),
    zahl = day.filter(b => b.src !== 'priv' && T.active(b)).length;
  const gehe = r => {
    let d = tag,
      i = 0;
    do d = T.add(d, r);
    while (!T.OPEN[T.wd(d)] && !rows.some(b => b.d === d && T.active(b)) && ++i < 7);
    setTag(d);
  };
  const o = [Math.min(...day.map(b => b.s), h ? h[0] : 1440), Math.max(...day.map(b => b.s + T.span(b)), h ? h[1] : 0)];
  o[0] -= o[0] % 60;
  const y = m => (m - o[0]) * PX,
    box = (a, b) => ({ top: y(a) + 1, height: (b - a) * PX - 3 }),
    stunden = [];
  for (let m = o[0]; m <= o[1]; m += 60) stunden.push(m);
  // Bei mehreren Plätzen hat jeder Platz seine eigene Spalte mit eigenen Lücken
  const spalten = lage =>
    T.cfg.plaetze < 2
      ? frei.map(f => [f, {}])
      : Array.from({ length: T.cfg.plaetze }, (_, i) =>
          luecken(
            rows.filter(b => b.d !== tag || b.voll || (lage.get(b.id) || [])[0] === i),
            tag,
            1,
          ).map(f => [
            f,
            { left: `calc(${(i / T.cfg.plaetze) * 100}% + 4px)`, width: `calc(${100 / T.cfg.plaetze}% - 6px)` },
          ]),
        ).flat();
  const woche = Array.from({ length: 7 }, (_, i) => T.add(T.weekOf(tag), i)).filter(
    d => T.OPEN[T.wd(d)] || rows.some(b => b.d === d && T.active(b)),
  );
  const lage = spuren(
      day.filter(b => b.st !== 'no' && !b.voll),
      T.cfg.plaetze,
    ),
    breite = b => {
      const [i, n] = lage.get(b.id) || [0, 1];
      return { left: `calc(${(i / n) * 100}% + 4px)`, width: `calc(${100 / n}% - 6px)` };
    };
  return (
    <section className="grid gap-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl leading-tight font-bold sm:text-2xl">{tagText(tag)}</h1>
          <p className="text-muted-foreground">
            {h
              ? `${zahl} ${zahl === 1 ? 'Termin' : 'Termine'}, ${min ? `noch ${dauer(min)} frei` : 'nichts mehr frei'}`
              : zu
                ? `${zu.note}, geschlossen`
                : 'Geschlossen'}
          </p>
        </div>
        <div className="flex gap-1">
          {tag !== n.d && (
            <Button variant="secondary" className="px-2.5" onClick={() => setTag(n.d)}>
              Heute
            </Button>
          )}
          <Button variant="outline" size="icon" aria-label="Tag davor" onClick={() => gehe(-1)}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon" aria-label="Tag danach" onClick={() => gehe(1)}>
            <ChevronRight />
          </Button>
        </div>
      </div>
      <Collapsible open={monat} onOpenChange={setMonat} className="grid gap-3 lg:hidden">
        <div className="flex gap-1.5">
          {woche.map(d => {
            const z = anzahl(rows, d),
              x = balken(rows, d, { d: '', m: 0 }),
              an = d === tag,
              p = d >= n.d && T.hours(d) && T.ausnahme(cfg, d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={an}
                aria-label={`${tagText(d)}, ${z} Termine${p ? `, online: ${p.name}` : ''}`}
                onClick={() => setTag(d)}
                className={cn(
                  'relative grid flex-1 justify-items-center gap-0.5 rounded-lg px-1.5 py-1.5 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  an ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary dark:bg-primary/20',
                  !x && !an && 'bg-muted dark:bg-muted text-muted-foreground',
                  d === n.d && !an && 'ring-1 ring-primary',
                )}
              >
                {p && <Zeichen p={p} className="absolute -top-1.5 -right-1 size-4.5 ring-2 ring-background" />}
                {T.dayShort(d)}
                <b className={cn('text-lg leading-tight', !an && x && 'text-foreground')}>{T.toDate(d).getUTCDate()}</b>
                {x ? (
                  <Tagesbalken
                    zu={x.zu}
                    className={
                      an ? '[&>span]:bg-[color-mix(in_oklab,var(--primary),var(--primary-foreground)_30%)]' : ''
                    }
                  />
                ) : (
                  <span className="h-1.5" />
                )}
              </button>
            );
          })}
          <CollapsibleTrigger asChild>
            <Button variant="outline" className="h-auto px-2.5" aria-label={monat ? 'Monat schließen' : 'Monat zeigen'}>
              <CalendarDays />
            </Button>
          </CollapsibleTrigger>
        </div>
        <CollapsibleContent className="rounded-xl border p-3">
          <Uebersicht
            tag={tag}
            setTag={d => {
              setTag(d);
              setMonat(false);
            }}
          />
        </CollapsibleContent>
      </Collapsible>
      <TagesProfil tag={tag} />
      {zu && (
        <p className="rounded-lg bg-warnung-flaeche px-4 py-3 text-warnung">
          <b>{zu.note}</b>
          {!zu.feiertag && ` bis ${T.dateText(zu.to)}`}. Kunden sehen nur, dass zu ist.
          {day.length > 0 && ' Diese Termine stehen noch:'}
        </p>
      )}
      {!h && !day.length ? (
        !zu && <Empty icon={Lock} titel="An diesem Tag ist zu" />
      ) : (
        <div className="relative ml-12" style={{ height: y(o[1]) + 12 }}>
          {stunden.map(m => (
            <div key={m} className="absolute inset-x-0 border-t" style={{ top: y(m) }}>
              <span className="absolute -top-2.5 -left-12 text-sm text-muted-foreground tabular-nums">{T.hm(m)}</span>
            </div>
          ))}
          {pause?.length > 0 && (
            <div
              style={box(...pause)}
              className="absolute inset-x-1 flex items-center justify-center gap-1.5 rounded-lg bg-muted text-sm text-muted-foreground"
            >
              <Coffee className="size-4" />
              Pause
            </div>
          )}
          {spalten(lage).map(([[a, b], platz]) => (
            <button
              key={a + (platz.left || '')}
              type="button"
              aria-label={`${T.hm(a)} bis ${T.hm(b)} frei, eintragen`}
              onClick={() => onLuecke({ d: tag, s: a })}
              style={{ ...box(a, b), ...platz }}
              className="absolute inset-x-1 flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-input bg-background text-sm font-medium text-muted-foreground outline-none hover:border-primary hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <Plus className="size-4" />
              {T.cfg.plaetze > 2 ? T.hm(a) : `${T.hm(a)} bis ${T.hm(b)} frei`}
            </button>
          ))}
          {[...day]
            .sort((a, b) => !!b.voll - !!a.voll)
            .map(b => {
              if (b.st === 'hold')
                return (
                  <div
                    key={b.id}
                    style={{ ...box(b.s, b.s + T.span(b)), ...breite(b) }}
                    className="absolute flex items-center justify-between gap-2 overflow-hidden rounded-lg border border-dashed bg-muted px-3 text-sm text-muted-foreground"
                  >
                    <span>Jemand bucht gerade online</span>
                    <Countdown bis={b.until} />
                  </div>
                );
              const wartet = ['req', 'verify', 'pay', 'vor'].includes(b.st),
                schreiben = Object.values(b.msg || {}).includes('offen'),
                weg = b.st === 'no',
                ende = weg ? Math.max(b.s + 15, b.s + b.dur / 3) : b.s + T.span(b),
                eng = (lage.get(b.id)?.[1] || 1) > 1,
                hoch = (ende - b.s) * PX;
              const [I, txt] =
                b.src === 'priv'
                  ? [Lock, 'für mich']
                  : wartet
                    ? [
                        Hourglass,
                        {
                          req: 'Anfrage',
                          verify: 'wartet auf Kunde',
                          pay: 'Zahlung läuft',
                          vor: schreiben ? 'noch schreiben' : 'Vorschlag offen',
                        }[b.st],
                      ]
                    : weg
                      ? [AlertCircle, 'nicht gekommen']
                      : b.st === 'done'
                        ? [Check, 'erledigt']
                        : schreiben
                          ? [MessageSquareText, 'Nachricht offen']
                          : b.src === 'tel'
                            ? [Phone, 'von dir']
                            : [Globe, 'online'];
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => oeffne(b.id)}
                  style={{ ...box(b.s, ende), ...breite(b) }}
                  className={cn(
                    'absolute flex items-start justify-between gap-2 overflow-hidden rounded-lg border-l-4 px-3 text-left',
                    hoch < 40 ? 'py-1' : 'py-1.5',
                    ' outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                    wartet
                      ? 'border-warnung bg-warnung-flaeche text-warnung'
                      : b.src === 'priv' || weg || b.st === 'done'
                        ? 'border-input bg-muted text-muted-foreground'
                        : 'border-primary bg-primary/12 dark:bg-primary/25 text-foreground',
                  )}
                >
                  <span className="grid min-w-0">
                    <b className={cn('truncate', weg && 'line-through')}>
                      {hoch < 48 && <span className="font-medium tabular-nums">{T.hm(b.s)} </span>}
                      {b.name}
                    </b>
                    {hoch >= 48 && (
                      <span className="truncate text-sm">
                        {T.hm(b.s)} bis {T.hm(b.s + b.dur)}
                        {b.src !== 'priv' && `, ${b.sname}`}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-sm">
                    <I className="size-4" />
                    {eng ? <span className="sr-only">{txt}</span> : txt}
                  </span>
                </button>
              );
            })}
          {tag === n.d && n.m > o[0] && n.m < o[1] && (
            <div
              className="pointer-events-none absolute -left-2 right-0 z-10 border-t-2 border-destructive"
              style={{ top: y(n.m) }}
            >
              <span className="absolute -top-[5px] left-0 size-2 rounded-full bg-destructive" />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
