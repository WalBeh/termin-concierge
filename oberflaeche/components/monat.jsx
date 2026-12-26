// Monatsübersicht. In der Verwaltung zeigt jeder Tag als kleiner Balken, wann er belegt ist. Kunden sehen nur, ob ein Tag buchbar ist.
import { useEffect, useRef, useState } from 'react';
import '#/logic.js';
import { Calendar, alsDatum, alsTag } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
const T = globalThis.Termin;
// Belegte Stücke eines Tages, von 0 (Öffnung) bis 1 (Schluss). halb: Hälften, die online zu oder voll sind, zählen als belegt.
export function balken(bs, d, now, halb) {
  const o = T.hours(d);
  if (!o) return null;
  const l = T.busy(bs, d);
  if (d === now.d) l.push([o[0], now.m]);
  if (halb?.[0]) l.push([o[0], T.MITTAG]);
  if (halb?.[1]) l.push([T.MITTAG, o[1]]);
  const r = [];
  for (const [a, b] of l
    .map(([a, b]) => [Math.max(a, o[0]), Math.min(b, o[1])])
    .filter(x => x[1] > x[0])
    .sort((a, b) => a[0] - b[0])) {
    const z = r.at(-1);
    if (z && a <= z[1]) z[1] = Math.max(z[1], b);
    else r.push([a, b]);
  }
  const n = o[1] - o[0];
  return {
    zu: r.map(([a, b]) => [(a - o[0]) / n, (b - o[0]) / n]),
    frei: 1 - r.reduce((s, [a, b]) => s + b - a, 0) / n,
  };
}
export const Tagesbalken = ({ zu, className }) => (
  <span
    aria-hidden="true"
    className={cn('relative block h-1.5 w-full overflow-hidden rounded-full bg-current', className)}
  >
    {zu.map(([a, b]) => (
      <span key={a} className="absolute inset-y-0 bg-zu" style={{ left: a * 100 + '%', width: (b - a) * 100 + '%' }} />
    ))}
  </span>
);
const ART = {
  frei: 'bg-primary/12 text-primary hover:bg-primary/20 dark:bg-primary/20 dark:hover:bg-primary/30',
  viel: 'bg-primary/12 text-primary hover:bg-primary/20 dark:bg-primary/20 dark:hover:bg-primary/30',
  wenig: 'border-dashed border-warnung/60 bg-warnung-flaeche text-warnung hover:border-warnung',
  voll: 'text-muted-foreground',
  vorbei: 'text-muted-foreground',
  zu: 'text-muted-foreground/70',
};
// Ein Tag für Kunden: getönt und antippbar oder blass. Was sonst wichtig ist, steht als Wort darunter (x.kurz), das braucht keine Legende. oben: Wochentag in der Wochenleiste
export const TagKnopf = ({ d, x, an, heute, oben, className, ...p }) => (
  <button
    {...p}
    type="button"
    data-tag={d}
    data-art={x.art}
    aria-pressed={an}
    disabled={x.art !== 'frei'}
    className={cn(
      'grid w-full place-content-center justify-items-center gap-0.5 rounded-lg text-lg leading-tight tabular-nums transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-base',
      an
        ? 'bg-primary font-semibold text-primary-foreground'
        : x.art === 'frei'
          ? cn(ART.frei, 'font-semibold')
          : x.art === 'voll'
            ? 'text-muted-foreground'
            : 'text-muted-foreground/70',
      className,
    )}
  >
    {oben && <span className={cn('text-xs font-medium', !an && 'text-muted-foreground')}>{oben}</span>}
    <span
      className={cn(!an && x.art === 'frei' && 'text-foreground', heute && 'underline decoration-2 underline-offset-4')}
    >
      {+d.slice(8)}
    </span>
    {x.kurz && <span className="text-[.6875rem] leading-none font-medium whitespace-nowrap">{x.kurz}</span>}
  </button>
);
// info(d) liefert { art: viel | wenig | voll | zu, bei Kunden frei | voll | zu, zu: belegte Stücke, text: für Vorleseprogramme, zahl: kleine Zahl unter dem Tag, marke: kleines Zeichen in der Ecke }
// Ohne tag ist noch nichts gewählt, start sagt dann, welcher Monat zuerst zu sehen ist
// leer: Texte { hier, tag(d) } für Monate, in denen kein Tag frei ist, darunter führt ein Knopf zum nächsten freien Tag
export function Monat({ von, bis, tag, start = tag, onTag, info, lang, heute, immer, vor, nach, leer, className }) {
  const [monat, setMonat] = useState(() => start.slice(0, 7));
  function Tag({ day, modifiers, className: _, children, ...p }) {
    const d = alsTag(day.date),
      x = info(d),
      ref = useRef(null);
    useEffect(() => {
      if (modifiers.focused) ref.current?.focus();
    }, [modifiers.focused]);
    if (!x)
      return (
        <span
          className={cn(
            'grid h-14 content-start justify-center pt-1.5 text-muted-foreground/40',
            immer ? 'sm:h-16' : 'h-12 place-content-center pt-0 text-lg md:h-11 md:text-base',
          )}
        >
          {day.date.getDate()}
        </span>
      );
    const an = d === tag;
    if (!immer)
      return (
        <TagKnopf
          ref={ref}
          {...p}
          d={d}
          x={x}
          an={an}
          heute={d === heute}
          aria-label={`${p['aria-label']}, ${x.text}`}
          className="h-12 md:h-11"
        />
      );
    return (
      <button
        ref={ref}
        {...p}
        type="button"
        data-tag={d}
        data-art={x.art}
        aria-pressed={an}
        aria-label={`${p['aria-label']}, ${x.text}`}
        className={cn(
          'relative grid h-14 w-full content-between justify-items-center rounded-lg border border-transparent px-1.5 pt-1 pb-2 transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:h-16 sm:px-2',
          ART[x.art],
          an &&
            'border-solid border-primary bg-primary text-primary-foreground hover:bg-primary dark:bg-primary dark:hover:bg-primary',
        )}
      >
        {x.marke && <span className="absolute -top-1.5 -right-1.5 rounded-full ring-2 ring-card">{x.marke}</span>}
        <span
          className={cn(
            'text-lg leading-tight font-semibold tabular-nums',
            !an && 'text-foreground',
            !an && ['voll', 'zu', 'vorbei'].includes(x.art) && 'font-normal text-muted-foreground',
            x.art === 'voll' && 'line-through',
            d === heute && 'underline decoration-2 underline-offset-4',
          )}
        >
          {day.date.getDate()}
        </span>
        {x.art === 'zu' ? (
          <span aria-hidden="true" className="h-1.5 w-2 border-t-2 border-current opacity-60" />
        ) : (
          <span className="grid w-full gap-0.5">
            {x.zahl != null && <span className="text-xs leading-none font-medium tabular-nums">{x.zahl}</span>}
            <Tagesbalken
              zu={x.zu}
              className={
                an
                  ? '[&>span]:bg-[color-mix(in_oklab,var(--primary),var(--primary-foreground)_30%)]'
                  : x.art === 'voll'
                    ? 'bg-zu'
                    : x.art === 'vorbei'
                      ? 'opacity-50'
                      : ''
              }
            />
          </span>
        )}
      </button>
    );
  }
  const C = useRef(null),
    stand = useRef(null);
  stand.current = Tag;
  C.current ||= p => stand.current(p); // gleiche Komponente behalten, sonst verliert der Kalender den Fokus
  // Kunden sehen keine vergangenen Wochen. Ist der Monat fast um, steht der nächste gleich darunter.
  const W = useRef(null);
  W.current ||= ({ week, ...p }) => (week.days.every(x => alsTag(x.date) < von) ? null : <tr {...p} />);
  const knapp =
      !immer && T.diff(von, von.slice(0, 8) + String(new Date(+von.slice(0, 4), +von.slice(5, 7), 0).getDate())) < 10,
    n = knapp ? 2 : 1;
  // Was gerade zu sehen ist: bei zwei Monaten rückt der letzte nie nach oben
  const plus = (m, i) => alsTag(new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + i, 1)).slice(0, 7),
    a = [monat, plus(bis, 1 - n)].sort()[0],
    z = plus(a, n - 1),
    frei = [];
  if (leer) for (let d = von; d <= bis; d = T.add(d, 1)) if (info(d)?.art === 'frei') frei.push(d);
  const naechster =
    leer &&
    !frei.some(d => d.slice(0, 7) >= a && d.slice(0, 7) <= z) &&
    (frei.find(d => d.slice(0, 7) > z) || frei.at(-1));
  return (
    <>
      <Calendar
        mode="single"
        lang={lang}
        selected={tag ? alsDatum(tag) : undefined}
        onSelect={x => x && onTag(alsTag(x))}
        required
        startMonth={alsDatum(von)}
        endMonth={alsDatum(bis)}
        month={alsDatum(monat + '-01')}
        onMonthChange={x => setMonat(alsTag(x).slice(0, 7))}
        vor={vor}
        nach={nach}
        className={className}
        components={{ DayButton: C.current, ...(immer ? {} : { Week: W.current }) }}
        numberOfMonths={n}
      />
      {naechster && (
        <div data-slot="leer" className="grid justify-items-start gap-2" role="status">
          <p className="text-muted-foreground">{leer.hier}</p>
          <Button
            variant="outline"
            className="h-auto min-h-11 whitespace-normal"
            onClick={() => {
              setMonat(naechster.slice(0, 7));
              onTag(naechster);
            }}
          >
            {leer.tag(naechster)}
          </Button>
        </div>
      )}
    </>
  );
}
export const Legende = ({ texte }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground" aria-hidden="true">
    {[
      ['viel', 'bg-primary/12 text-primary dark:bg-primary/20', [[0.3, 0.45]]],
      [
        'wenig',
        'border-dashed border-warnung/60 bg-warnung-flaeche text-warnung',
        [
          [0, 0.4],
          [0.55, 1],
        ],
      ],
      ['voll', 'border-border text-zu', [[0, 1]]],
    ].map(([k, c, zu]) => (
      <span key={k} className="flex items-center gap-1.5">
        <span className={cn('grid h-5 w-8 items-center rounded border border-transparent px-1', c)}>
          <Tagesbalken zu={zu} className="h-1" />
        </span>
        {texte[k]}
      </span>
    ))}
    <span className="flex items-center gap-1.5">
      <span className="grid h-5 w-4 place-items-center">
        <span className="w-2 border-t-2 border-current opacity-60" />
      </span>
      {texte.zu}
    </span>
  </div>
);
