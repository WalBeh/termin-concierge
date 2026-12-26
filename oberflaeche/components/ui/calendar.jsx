import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { DayPicker } from 'react-day-picker';
import '#/logic.js';
import { cn } from '@/lib/utils';
import { buttonVariants } from './button';
const T = globalThis.Termin;
// Aufbau wie shadcn Calendar auf react-day-picker. Tage sind überall Texte wie „2027-01-14“, hier werden sie zu Datumsobjekten.
export const alsDatum = k => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const alsTag = x =>
  `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
export function Calendar({
  className,
  classNames,
  components,
  lang = 'de-AT',
  vor = 'Voriger Monat',
  nach = 'Nächster Monat',
  formatters,
  labels,
  ...p
}) {
  const f = o => x => new Intl.DateTimeFormat(T.LOC(lang, o), o).format(x),
    monat = f({ month: 'long', year: 'numeric' });
  return (
    <DayPicker
      data-slot="calendar"
      weekStartsOn={1}
      fixedWeeks={false}
      className={cn('w-full', className)}
      formatters={{
        formatCaption: monat,
        formatWeekdayName: x => f({ weekday: 'short' })(x).replace('.', ''),
        ...formatters,
      }}
      labels={{
        labelPrevious: () => vor,
        labelNext: () => nach,
        labelGrid: monat,
        labelWeekday: f({ weekday: 'long' }),
        labelDayButton: f({ weekday: 'long', day: 'numeric', month: 'long' }),
        ...labels,
      }}
      classNames={{
        months: 'relative grid gap-4',
        month: 'grid gap-3',
        month_caption: 'flex h-11 items-center justify-center px-12',
        caption_label: 'text-lg inline-block font-semibold first-letter:uppercase',
        nav: 'absolute inset-x-0 top-0 z-10 flex justify-between',
        button_previous: cn(buttonVariants({ variant: 'outline', size: 'icon' })),
        button_next: cn(buttonVariants({ variant: 'outline', size: 'icon' })),
        month_grid:
          'w-full table-fixed border-separate border-spacing-x-1 border-spacing-y-1 max-sm:border-spacing-x-0.5',
        weekday: 'pb-1 text-sm font-medium text-muted-foreground',
        day: 'p-0 text-center',
        hidden: 'invisible',
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) => (orientation === 'left' ? <ChevronLeftIcon /> : <ChevronRightIcon />),
        ...components,
      }}
      {...p}
    />
  );
}
