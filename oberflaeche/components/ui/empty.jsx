import { cn } from '@/lib/utils';
export const Empty = ({ className, icon: I, titel, children, ...p }) => (
  <div
    data-slot="empty"
    className={cn(
      'grid justify-items-center gap-2 rounded-xl border border-dashed px-6 py-12 text-center text-balance text-muted-foreground',
      className,
    )}
    {...p}
  >
    {I && (
      <span className="mb-1 grid size-12 place-items-center rounded-lg bg-muted text-foreground">
        <I className="size-6" />
      </span>
    )}
    {titel && <p className="text-lg font-semibold text-foreground">{titel}</p>}
    {children}
  </div>
);
