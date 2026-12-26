import { Slot } from 'radix-ui';
import { cn } from '@/lib/utils';
// shadcn Item: Zeile mit Bild, Text und Aktion
export const ItemGroup = ({ className, ...p }) => (
  <div
    data-slot="item-group"
    className={cn('grid divide-y overflow-hidden rounded-xl border bg-card', className)}
    {...p}
  />
);
export const Item = ({ className, asChild, ...p }) => {
  const C = asChild ? Slot.Root : 'div';
  return (
    <C
      data-slot="item"
      className={cn(
        'flex min-h-15 w-full items-center gap-3.5 px-4 py-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset',
        className,
      )}
      {...p}
    />
  );
};
export const ItemMedia = ({ className, ...p }) => (
  <span
    data-slot="item-media"
    className={cn(
      'grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary [&_svg]:size-5',
      className,
    )}
    {...p}
  />
);
export const ItemContent = ({ className, ...p }) => (
  <span data-slot="item-content" className={cn('grid min-w-0 flex-1 gap-0.5', className)} {...p} />
);
export const ItemTitle = ({ className, ...p }) => (
  <span data-slot="item-title" className={cn('leading-snug font-medium', className)} {...p} />
);
export const ItemDescription = ({ className, ...p }) => (
  <span data-slot="item-description" className={cn('text-sm text-muted-foreground', className)} {...p} />
);
export const ItemActions = ({ className, ...p }) => (
  <span data-slot="item-actions" className={cn('flex shrink-0 items-center gap-1.5', className)} {...p} />
);
