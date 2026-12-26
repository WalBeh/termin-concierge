import { RadioGroup as R } from 'radix-ui';
import { cn } from '@/lib/utils';
export const RadioGroup = ({ className, ...p }) => (
  <R.Root data-slot="radio-group" className={cn('grid gap-2', className)} {...p} />
);
const KARTE =
  'flex min-h-13 items-center gap-3 rounded-lg border bg-card px-3.5 py-2.5 text-left font-medium shadow-xs transition-colors outline-none hover:bg-accent/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/20';
// Ganze Karte als Auswahl, wie „Choice Card“ bei shadcn
export const RadioCard = ({ className, children, punkt = true, ...p }) => (
  <R.Item
    data-slot="radio-card"
    className={cn(
      KARTE,
      'data-[state=checked]:border-primary data-[state=checked]:bg-primary/8 dark:data-[state=checked]:bg-primary/15 data-[state=checked]:ring-1 data-[state=checked]:ring-primary',
      className,
    )}
    {...p}
  >
    {children}
    {punkt && (
      <span
        data-slot="radio-dot"
        className="ml-auto grid size-5 shrink-0 place-items-center rounded-full border border-input bg-background dark:border-foreground/50"
        aria-hidden="true"
      >
        <R.Indicator className="size-2.5 rounded-full bg-primary" />
      </span>
    )}
  </R.Item>
);
// Sieht gleich aus, führt beim Antippen aber gleich weiter. Als Auswahl würde schon die Pfeiltaste weiterspringen.
export const TippCard = ({ className, ...p }) => (
  <button type="button" data-slot="tipp-card" className={cn(KARTE, className)} {...p} />
);
