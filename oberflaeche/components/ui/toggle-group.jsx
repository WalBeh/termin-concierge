import { ToggleGroup as T } from 'radix-ui';
import { cn } from '@/lib/utils';
export const ToggleGroup = ({ className, ...p }) => (
  <T.Root data-slot="toggle-group" className={cn('flex w-fit gap-1 rounded-lg bg-muted p-1', className)} {...p} />
);
export const ToggleGroupItem = ({ className, ...p }) => (
  <T.Item
    data-slot="toggle-group-item"
    className={cn(
      'h-9 rounded-md px-3 font-semibold text-secondary-foreground outline-none hover:bg-background/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=on]:bg-background data-[state=on]:shadow-xs dark:data-[state=on]:bg-input/60',
      className,
    )}
    {...p}
  />
);
