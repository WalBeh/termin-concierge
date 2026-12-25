// Monatsübersicht: jeder Tag zeigt als kleiner Balken, wann er belegt und wann er frei ist.
import { useEffect, useRef } from 'react';
import '#/logic.js';
import { Calendar, alsDatum, alsTag } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
const T = globalThis.Termin;
// Belegte Stücke eines Tages, von 0 (Öffnung) bis 1 (Schluss). halb: Hälften, die online zu oder voll sind, zählen als belegt.
export function balken(bs, d, now, halb) {
  const o = T.hours(d); if (!o) return null;
  const l = T.busy(bs, d); if (d === now.d) l.push([o[0], now.m]); if (halb?.[0]) l.push([o[0], T.MITTAG]); if (halb?.[1]) l.push([T.MITTAG, o[1]]);
  const r = []; for (const [a, b] of l.map(([a, b]) => [Math.max(a, o[0]), Math.min(b, o[1])]).filter(x => x[1] > x[0]).sort((a, b) => a[0] - b[0])) { const z = r.at(-1); if (z && a <= z[1]) z[1] = Math.max(z[1], b); else r.push([a, b]); }
  const n = o[1] - o[0]; return { zu: r.map(([a, b]) => [(a - o[0]) / n, (b - o[0]) / n]), frei: 1 - r.reduce((s, [a, b]) => s + b - a, 0) / n };
}
export const Tagesbalken = ({ zu, className }) => (
  <span aria-hidden="true" className={cn('relative block h-1.5 w-full overflow-hidden rounded-full bg-current', className)}>{zu.map(([a, b]) => <span key={a} className="absolute inset-y-0 bg-zu" style={{ left: a * 100 + '%', width: (b - a) * 100 + '%' }} />)}</span>
);
const ART = {
  viel: 'bg-primary/12 text-primary hover:bg-primary/20 dark:bg-primary/20 dark:hover:bg-primary/30', wenig: 'border-dashed border-warnung/60 bg-warnung-flaeche text-warnung hover:border-warnung', voll: 'text-muted-foreground', vorbei: 'text-muted-foreground', zu: 'text-muted-foreground/70',
};
// info(d) liefert { art: viel | wenig | voll | zu, zu: belegte Stücke, text: für Vorleseprogramme, zahl: kleine Zahl unter dem Tag, marke: kleines Zeichen in der Ecke }
// Ohne tag ist noch nichts gewählt, start sagt dann, welcher Monat zuerst zu sehen ist
export function Monat({ von, bis, tag, start = tag, onTag, info, lang, heute, immer, vor, nach, className }) {
  function Tag({ day, modifiers, className: _, children, ...p }) {
    const d = alsTag(day.date), x = info(d), ref = useRef(null); useEffect(() => { if (modifiers.focused) ref.current?.focus(); }, [modifiers.focused]);
    if (!x) return <span className={cn('grid h-14 content-start justify-center pt-1.5 text-muted-foreground/40', immer ? 'sm:h-16' : 'md:h-12 md:pt-0.5')}>{day.date.getDate()}</span>;
    const an = d === tag;
    return <button ref={ref} {...p} type="button" data-tag={d} data-art={x.art} aria-pressed={an} disabled={!immer && ['voll', 'zu'].includes(x.art)} aria-label={`${p['aria-label']}, ${x.text}`}
      className={cn('relative grid h-14 w-full content-between justify-items-center rounded-lg border border-transparent px-1.5 pt-1 pb-2 transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50', immer ? 'sm:h-16 sm:px-2' : 'md:h-12 md:px-1.5 md:pt-0.5 md:pb-1.5', ART[x.art], an && 'border-solid border-primary bg-primary text-primary-foreground hover:bg-primary dark:bg-primary dark:hover:bg-primary')}>
      {x.marke && <span className="absolute -top-1.5 -right-1.5 rounded-full ring-2 ring-card">{x.marke}</span>}
      <span className={cn('text-lg leading-tight font-semibold tabular-nums', !immer && 'md:text-base', !an && 'text-foreground', !an && ['voll', 'zu', 'vorbei'].includes(x.art) && 'font-normal text-muted-foreground', x.art === 'voll' && 'line-through', d === heute && 'underline decoration-2 underline-offset-4')}>{day.date.getDate()}</span>
      {x.art === 'zu' ? <span aria-hidden="true" className="h-1.5 w-2 border-t-2 border-current opacity-60" /> : <span className="grid w-full gap-0.5">{x.zahl != null && <span className="text-xs leading-none font-medium tabular-nums">{x.zahl}</span>}<Tagesbalken zu={x.zu} className={an ? '[&>span]:bg-[color-mix(in_oklab,var(--primary),var(--primary-foreground)_30%)]' : x.art === 'voll' ? 'bg-zu' : x.art === 'vorbei' ? 'opacity-50' : ''} /></span>}
    </button>;
  }
  const C = useRef(null), stand = useRef(null); stand.current = Tag; C.current ||= p => stand.current(p); // gleiche Komponente behalten, sonst verliert der Kalender den Fokus
  // Kunden sehen keine vergangenen Wochen. Ist der Monat fast um, steht der nächste gleich darunter.
  const W = useRef(null); W.current ||= ({ week, ...p }) => week.days.every(x => alsTag(x.date) < von) ? null : <tr {...p} />;
  const knapp = !immer && T.diff(von, von.slice(0, 8) + String(new Date(+von.slice(0, 4), +von.slice(5, 7), 0).getDate())) < 10;
  return <Calendar mode="single" lang={lang} selected={tag ? alsDatum(tag) : undefined} onSelect={x => x && onTag(alsTag(x))} required startMonth={alsDatum(von)} endMonth={alsDatum(bis)} defaultMonth={alsDatum(start)} vor={vor} nach={nach} className={className} components={{ DayButton: C.current, ...(immer ? {} : { Week: W.current }) }} numberOfMonths={knapp ? 2 : 1} />;
}
export const Legende = ({ texte }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground" aria-hidden="true">
    {[['viel', 'bg-primary/12 text-primary dark:bg-primary/20', [[.3, .45]]], ['wenig', 'border-dashed border-warnung/60 bg-warnung-flaeche text-warnung', [[0, .4], [.55, 1]]], ['voll', 'border-border text-zu', [[0, 1]]]].map(([k, c, zu]) => <span key={k} className="flex items-center gap-1.5"><span className={cn('grid h-5 w-8 items-center rounded border border-transparent px-1', c)}><Tagesbalken zu={zu} className="h-1" /></span>{texte[k]}</span>)}
    <span className="flex items-center gap-1.5"><span className="grid h-5 w-4 place-items-center"><span className="w-2 border-t-2 border-current opacity-60" /></span>{texte.zu}</span>
  </div>
);
