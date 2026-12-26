// Zeitraum aus dem Kalender wählen (shadcn Date Range Picker)
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';
import '#/logic.js';
import { Button } from '@/components/ui/button';
import { Calendar, alsDatum, alsTag } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
const T = globalThis.Termin;
const Tag = ({ day, modifiers: m, className, ...p }) => (
  <button
    {...p}
    type="button"
    className={cn(
      'size-10 rounded-md outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:text-muted-foreground/40',
      m.range_middle && 'rounded-none bg-primary/15',
      (m.range_start || m.range_end) && 'bg-primary text-primary-foreground hover:bg-primary',
    )}
  />
);
export function Zeitraum({ from, to, min, einzeln, onChange, ...p }) {
  const [auf, setAuf] = useState(false),
    [erst, setErst] = useState(null);
  const klick = x => {
    const d = alsTag(x);
    if (einzeln) {
      onChange({ from: d, to: d });
      setAuf(false);
    } else if (!erst) {
      setErst(d);
      onChange({ from: d, to: d });
    } else {
      onChange(d < erst ? { from: d, to: erst } : { from: erst, to: d });
      setErst(null);
      setAuf(false);
    }
  };
  return (
    <Popover
      open={auf}
      onOpenChange={v => {
        setAuf(v);
        setErst(null);
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline" className="w-full justify-start font-normal" {...p}>
          <CalendarDays />
          {T.dateText(from)}
          {to !== from && ` bis ${T.dateText(to)}`}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start">
        <Calendar
          mode="range"
          selected={{ from: alsDatum(from), to: alsDatum(to) }}
          onSelect={(_, x) => klick(x)}
          disabled={{ before: alsDatum(min) }}
          defaultMonth={alsDatum(from)}
          components={{ DayButton: Tag }}
          classNames={{ month_grid: 'border-collapse' }}
        />
        <p className="pt-2 text-sm text-muted-foreground">
          {einzeln ? 'Den Tag antippen.' : erst ? 'Jetzt den letzten Tag antippen.' : 'Den ersten Tag antippen.'}
        </p>
      </PopoverContent>
    </Popover>
  );
}
